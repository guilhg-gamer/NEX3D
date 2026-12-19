import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { KeyRound, Shield, UserPlus } from 'lucide-react';
import type { PageProps } from '../StaffApp';
import { staffApi, type AuditRow, type RoleId, type StaffUser } from '../staffApi';
import { Empty, ErrorNote, Loading, Modal, fmtDateTime } from '../ui';

const ROLES: { id: RoleId; label: string; can: string }[] = [
  { id: 'dono', label: 'Dono(a)', can: 'Tudo: pedidos, clientes, suporte, financeiro e equipe' },
  { id: 'gerente', label: 'Gerente', can: 'Pedidos, clientes, suporte e financeiro' },
  { id: 'atendimento', label: 'Atendimento', can: 'Pedidos, clientes e suporte (sem financeiro)' },
  { id: 'producao', label: 'Produção', can: 'Só a fila de pedidos (sem suporte)' },
];
const ACTIONS: Record<string, string> = {
  primeiro_acesso: 'Criou o login do dono',
  login: 'Entrou',
  login_falhou: 'Tentativa de login falhou',
  trocou_senha: 'Trocou a própria senha',
  pedido_etapa: 'Mudou etapa de pedido',
  caixa_lancamento: 'Lançamento no caixa',
  caixa_excluiu: 'Excluiu lançamento do caixa',
  configuracoes: 'Alterou configurações',
  equipe_criou: 'Criou login',
  equipe_alterou: 'Alterou login',
  suporte_resposta: 'Respondeu chamado do suporte',
  suporte_alterou: 'Alterou chamado do suporte',
};

/** Senha temporária forte gerada no navegador (o dono repassa à pessoa, que troca no 1º acesso). */
function tempPassword() {
  const abc = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const s = Array.from(bytes, (b) => abc[b % abc.length]).join('');
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8)}k7`; // garante letra e número
}

export function EquipePage({ me, onAuthLost }: PageProps) {
  const [team, setTeam] = useState<StaffUser[] | null>(null);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [reset, setReset] = useState<StaffUser | null>(null);
  const [shown, setShown] = useState<{ login: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      setError('');
      const [t, a] = await Promise.all([staffApi.team(), staffApi.audit()]);
      setTeam(t.team);
      setAudit(a.audit);
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Erro ao carregar a equipe.');
    }
  }, [onAuthLost]);
  useEffect(() => {
    void load();
  }, [load]);

  const update = async (u: StaffUser, p: { role?: RoleId; active?: boolean }) => {
    try {
      await staffApi.updateMember(u.id, p);
      void load();
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível alterar.');
    }
  };

  return (
    <div className="sx-page">
      <div className="sx-filters">
        <p className="sx-muted sx-grow">Só quem tem login criado aqui entra na área do colaborador. Cada pessoa recebe uma senha temporária e cria a própria no primeiro acesso.</p>
        <button type="button" className="sx-btn sx-btn--primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Novo login</button>
      </div>
      {error && <ErrorNote message={error} onRetry={load} />}
      {!team && !error && <Loading />}
      {team && (
        <section className="sx-card">
          <div className="sx-table-wrap">
            <table className="sx-table">
              <thead><tr><th>Pessoa</th><th>Login</th><th>Papel</th><th>Situação</th><th>Último acesso</th><th aria-label="Ações" /></tr></thead>
              <tbody>
                {team.map((u) => {
                  const self = u.id === me.id;
                  return (
                    <tr key={u.id} className={u.active ? '' : 'is-off'}>
                      <td><strong>{u.name}</strong>{self && <small className="sx-muted"> · você</small>}</td>
                      <td className="sx-mono">{u.login}</td>
                      <td>
                        <select value={u.role} disabled={self} onChange={(e) => void update(u, { role: e.target.value as RoleId })} aria-label={`Papel de ${u.name}`}>
                          {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                        </select>
                      </td>
                      <td>
                        {u.active ? (u.mustChangePassword ? <span className="sx-badge sx-tone-warm">Aguardando 1º acesso</span> : <span className="sx-badge sx-tone-ok">Ativo</span>) : <span className="sx-badge sx-tone-muted">Desativado</span>}
                      </td>
                      <td>{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : 'Nunca'}</td>
                      <td className="sx-actions-cell">
                        <button type="button" className="sx-btn sx-btn--ghost sx-btn--sm" onClick={() => setReset(u)} disabled={self} title={self ? 'Troque a sua senha saindo e entrando de novo' : undefined}><KeyRound size={14} /> Nova senha</button>
                        {!self && (
                          <button type="button" className={`sx-btn sx-btn--sm ${u.active ? 'sx-btn--danger' : 'sx-btn--ghost'}`} onClick={() => void update(u, { active: !u.active })}>
                            {u.active ? 'Desativar' : 'Reativar'}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="sx-grid-2">
        <section className="sx-card">
          <header className="sx-card-head"><div><h3><Shield size={16} /> O que cada papel pode ver</h3></div></header>
          <ul className="sx-roles">
            {ROLES.map((r) => <li key={r.id}><strong>{r.label}</strong><span>{r.can}</span></li>)}
          </ul>
        </section>
        <section className="sx-card">
          <header className="sx-card-head"><div><h3>Registro de atividade</h3><p>Últimas ações na área do colaborador</p></div></header>
          {audit.length === 0 ? <Empty title="Nada registrado ainda" /> : (
            <ul className="sx-audit">
              {audit.map((a) => (
                <li key={a.id}>
                  <strong>{a.staffName || '—'}</strong> {ACTIONS[a.action] || a.action}
                  {a.detail && <span className="sx-muted"> · {a.detail}</span>}
                  <small>{fmtDateTime(a.createdAt)}</small>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {adding && <AddModal onClose={() => setAdding(false)} onSaved={(login, password) => { setAdding(false); setShown({ login, password }); void load(); }} onAuthLost={onAuthLost} />}
      {reset && (
        <ResetModal
          user={reset}
          onClose={() => setReset(null)}
          onSaved={(password) => { setShown({ login: reset.login, password }); setReset(null); void load(); }}
          onAuthLost={onAuthLost}
        />
      )}
      {shown && (
        <Modal title="Senha temporária" onClose={() => setShown(null)}>
          <p>Repasse para a pessoa por um canal seguro. Ela vai criar a própria senha no primeiro acesso em <strong>{window.location.origin}/colaborador</strong>.</p>
          <dl className="sx-dl sx-dl--box">
            <dt>Login</dt><dd className="sx-mono">{shown.login}</dd>
            <dt>Senha temporária</dt><dd className="sx-mono">{shown.password}</dd>
          </dl>
          <p className="sx-muted">Esta senha não aparece de novo depois que você fechar.</p>
          <div className="sx-modal-foot">
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => void navigator.clipboard?.writeText(`Login: ${shown.login}\nSenha temporária: ${shown.password}\n${window.location.origin}/colaborador`)}>Copiar</button>
            <button type="button" className="sx-btn sx-btn--primary" onClick={() => setShown(null)}>Pronto</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function AddModal({ onClose, onSaved, onAuthLost }: { onClose: () => void; onSaved: (login: string, password: string) => void; onAuthLost: PageProps['onAuthLost'] }) {
  const [f, setF] = useState({ name: '', login: '', role: 'atendimento' as RoleId });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const password = tempPassword();
    setBusy(true);
    try {
      await staffApi.addMember({ name: f.name.trim(), login: f.login.trim().toLowerCase(), role: f.role, password });
      onSaved(f.login.trim().toLowerCase(), password);
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível criar.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Novo login de colaborador" onClose={onClose}>
      <form className="sx-form" onSubmit={submit}>
        <label className="sx-field"><span>Nome</span><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required autoFocus /></label>
        <label className="sx-field"><span>Login</span>
          <input value={f.login} onChange={(e) => setF({ ...f, login: e.target.value })} autoCapitalize="none" spellCheck={false} required placeholder="ex.: maria.producao" />
          <small>Letras, números, ponto, hífen ou e-mail.</small>
        </label>
        <fieldset className="sx-radio-group">
          <legend>Papel</legend>
          {ROLES.map((r) => (
            <label key={r.id} className={f.role === r.id ? 'is-on' : ''}>
              <input type="radio" name="role" value={r.id} checked={f.role === r.id} onChange={() => setF({ ...f, role: r.id })} />
              <strong>{r.label}</strong>
              <span>{r.can}</span>
            </label>
          ))}
        </fieldset>
        {error && <p className="sx-form-error" role="alert">{error}</p>}
        <div className="sx-modal-foot">
          <button type="button" className="sx-btn sx-btn--ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="sx-btn sx-btn--primary" disabled={busy}>{busy ? 'Criando…' : 'Criar e gerar senha'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ResetModal({ user, onClose, onSaved, onAuthLost }: { user: StaffUser; onClose: () => void; onSaved: (password: string) => void; onAuthLost: PageProps['onAuthLost'] }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    const password = tempPassword();
    setBusy(true);
    try {
      await staffApi.updateMember(user.id, { password });
      onSaved(password);
    } catch (err) {
      if (!onAuthLost(err)) setError(err instanceof Error ? err.message : 'Não foi possível redefinir.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={`Nova senha para ${user.name}`} onClose={onClose}>
      <p>Uma senha temporária nova será gerada. A senha atual de {user.name.split(' ')[0]} para de funcionar na hora, e as sessões abertas são encerradas.</p>
      {error && <p className="sx-form-error" role="alert">{error}</p>}
      <div className="sx-modal-foot">
        <button type="button" className="sx-btn sx-btn--ghost" onClick={onClose}>Cancelar</button>
        <button type="button" className="sx-btn sx-btn--primary" disabled={busy} onClick={() => void go()}>Gerar senha temporária</button>
      </div>
    </Modal>
  );
}
