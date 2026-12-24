import { useCallback, useEffect, useRef } from 'react';
import { loadGsap } from '../utils/motion';
import '../styles/recepcao.css';

/**
 * Tela de boas-vindas depois de criar a conta ou entrar nela.
 * As faixas cobrem a tela como camadas de impressão, o nome é impresso de baixo para cima
 * e os bichinhos aparecem. Some sozinha, no Esc ou com um toque em qualquer lugar.
 */
export interface Recepcao {
  nome: string;
  /** está no meio de uma compra: passa mais rápido */
  rapida: boolean;
}

const FAIXAS = 9;
/** cores dos filamentos: passam na frente do azul, como ondas */
const ONDAS = ['#ffc21f', '#ff6a1f', '#ff4a78', '#12b5e5'];
const ESPIANDO = ['foca', 'guaxinim', 'gatinho'];

/** Baixa a animação e as fotos enquanto a pessoa ainda digita, para a tela abrir na hora. */
export function prepararBoasVindas() {
  loadGsap();
  [...ESPIANDO, 'cachorrinho'].forEach((b) => {
    new Image().src = `/images/bichos/${b}.webp`;
  });
}

export function BoasVindas({ nome, rapida, onClose }: Recepcao & { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const saindo = useRef(false);
  const primeiro = (nome.trim().split(/\s+/)[0] || '').slice(0, 18);

  const sair = useCallback(async () => {
    const el = ref.current;
    if (saindo.current || !el) return;
    saindo.current = true;
    const gsap = await loadGsap();
    if (!gsap) return onClose();
    gsap.killTweensOf(el.querySelectorAll('*'));
    gsap
      .timeline({ onComplete: onClose })
      .to(el.querySelector('.recepcao__conteudo'), { opacity: 0, y: -26, duration: 0.24, ease: 'power2.in' })
      .to(el.querySelectorAll('.recepcao__bicho'), { yPercent: 105, duration: 0.3, stagger: 0.03, ease: 'power2.in' }, 0)
      .to(el.querySelector('.recepcao__pendurado'), { yPercent: -110, duration: 0.3, ease: 'power2.in' }, 0)
      .to(el.querySelectorAll('.recepcao__faixa'), {
        scaleX: 0,
        transformOrigin: (i: number) => (i % 2 ? '0% 50%' : '100% 50%'),
        duration: 0.42,
        stagger: 0.03,
        ease: 'power3.inOut',
      }, 0.16)
      .to([...el.querySelectorAll('.recepcao__onda')].reverse(), { yPercent: -101, duration: 0.5, stagger: 0.07, ease: 'power3.inOut' }, 0.3);
  }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const antes = document.activeElement as HTMLElement | null;
    let vivo = true;
    loadGsap().then((gsap) => {
      if (!vivo) return;
      el.dataset.pronta = '';
      el.focus({ preventScroll: true });
      if (!gsap || saindo.current) return;
      const q = (s: string) => el.querySelectorAll(s);
      gsap
        .timeline()
        .fromTo(q('.recepcao__onda'), { yPercent: 101 }, { yPercent: 0, duration: 0.55, stagger: 0.09, ease: 'power3.inOut' }, 0)
        .fromTo(q('.recepcao__faixa'), { scaleX: 0 }, { scaleX: 1, duration: 0.5, stagger: { each: 0.03, from: 'end' }, ease: 'power3.inOut' }, 0.42)
        .fromTo(q('.recepcao__ola span'), { yPercent: 130, rotation: 7, opacity: 0 }, { yPercent: 0, rotation: 0, opacity: 1, duration: 0.6, stagger: 0.09, ease: 'back.out(1.6)' }, 0.85)
        .fromTo(q('.recepcao__impresso'), { clipPath: 'inset(100% -5% 0% -5%)' }, { clipPath: 'inset(-12% -5% 0% -5%)', duration: 0.95, ease: 'steps(16)' }, 1.05)
        .fromTo(q('.recepcao__bico'), { top: '100%' }, { top: '0%', duration: 0.95, ease: 'steps(16)' }, 1.05)
        .set(q('.recepcao__bico'), { opacity: 1 }, 1.05)
        .fromTo(q('.recepcao__bico i'), { left: '0%' }, { left: '100%', duration: 0.119, repeat: 7, yoyo: true, ease: 'none' }, 1.05)
        .to(q('.recepcao__bico'), { opacity: 0, duration: 0.2 }, 2)
        .fromTo(q('.recepcao__bicho'), { yPercent: 105, rotation: -8 }, { yPercent: 0, rotation: 0, duration: 0.85, stagger: 0.1, ease: 'back.out(1.5)' }, 1.2)
        .fromTo(q('.recepcao__pendurado'), { yPercent: -110, rotation: 16 }, { yPercent: 0, duration: 0.6, ease: 'power3.out' }, 1.1)
        .to(q('.recepcao__pendurado'), { rotation: 0, duration: 2.6, ease: 'elastic.out(1.1, 0.22)' }, 1.2)
        .to(q('.recepcao__bicho'), { rotation: 5, duration: 0.42, repeat: 5, yoyo: true, stagger: 0.12, ease: 'sine.inOut' }, 2.2);
    });
    const timer = window.setTimeout(sair, rapida ? 3200 : 5200);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') sair();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      vivo = false;
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      if (antes?.isConnected) antes.focus({ preventScroll: true });
    };
  }, [rapida, sair]);

  return (
    <div className="recepcao" data-glass-skip="" ref={ref} role="dialog" aria-modal="true" tabIndex={-1} aria-label={`Seja bem-vindo(a), ${primeiro}`} onClick={sair}>
      {ONDAS.map((cor) => (
        <span key={cor} className="recepcao__onda" style={{ background: cor }} aria-hidden="true" />
      ))}
      <div className="recepcao__faixas" aria-hidden="true">
        {Array.from({ length: FAIXAS }, (_, i) => (
          <span key={i} className="recepcao__faixa" style={{ transformOrigin: i % 2 ? '100% 50%' : '0% 50%' }} />
        ))}
      </div>

      <img className="recepcao__pendurado" src="/images/bichos/cachorrinho.webp" alt="" draggable={false} />

      <div className="recepcao__conteudo">
        <p className="recepcao__ola">
          <span>Seja</span> <span>bem-vindo(a),</span>
        </p>
        <p className="recepcao__nome" style={{ '--letras': Math.max(4, primeiro.length) } as React.CSSProperties}>
          <span className="recepcao__impresso">{primeiro}</span>
          <span className="recepcao__bico" aria-hidden="true">
            <i />
          </span>
        </p>
      </div>

      <div className="recepcao__turma" aria-hidden="true">
        {ESPIANDO.map((b) => (
          <img key={b} className={`recepcao__bicho recepcao__bicho--${b}`} src={`/images/bichos/${b}.webp`} alt="" draggable={false} />
        ))}
      </div>
    </div>
  );
}
