import { useEffect, useRef, type ReactNode, type MouseEvent } from 'react';
import { ligarToqueDeVidro } from '../utils/toqueDeVidro';
import { prefersCalm } from '../utils/motion';

/**
 * Botão em chamas de desenho animado, calculadas na placa de vídeo (um shader pequeno, sem
 * biblioteca): línguas gordinhas em cores chapadas, gotas que se soltam da ponta e, dentro do
 * botão, o fogo derretendo de cima para baixo.
 * Esquenta com o cursor por perto e solta uma labareda ao apertar.
 * Fora da tela, com a aba escondida ou enquanto o dedo rola a página, nada roda.
 */

/** quanto a tela do fogo passa do botão, em px */
const SOBRA = { lado: 26, cima: 66, baixo: 20 };

const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

const FRAG = `
precision highp float;
uniform vec2 tela;    // px do CSS
uniform float escala; // px do aparelho por px do CSS
uniform vec4 caixa;   // esquerda, base, largura, altura do botao
uniform float raio, t, calor, golpe;
uniform vec2 dedo;

float h1(float n){return fract(sin(n*91.3458)*47453.5453);}
float junta(float a,float b,float k){float h=clamp(.5+.5*(a-b)/k,0.,1.);return mix(b,a,h)+k*h*(1.-h);}
float borda(vec2 p){vec2 c=caixa.xy+caixa.zw*.5,q=abs(p-c)-caixa.zw*.5+raio;return length(max(q,0.))+min(max(q.x,q.y),0.)-raio;}

// Campo das chamas (> 0 dentro). 'cheio' encolhe a chama inteira: cada cor e a mesma chama menor.
float chamas(vec2 p,float topo,float cheio){
  // a base acompanha os cantos arredondados do botao
  float canto=clamp(raio-min(p.x-caixa.x,caixa.x+caixa.z-p.x),0.,raio);
  float y=p.y-topo+raio-sqrt(max(0.,raio*raio-canto*canto));
  float f=(6.+1.4*sin(p.x*.085+t*3.1)+1.*sin(p.x*.047-t*2.3))*cheio-y;
  float n=max(5.,floor(caixa.z/33.)),passo=(caixa.z-26.)/(n-1.),i0=floor((p.x-caixa.x-13.)/passo+.5);
  for(int j=-2;j<=2;j++){
    float i=i0+float(j);
    if(i<0.||i>n-1.)continue;
    float r=h1(i+1.),r2=h1(i+31.),fase=r*6.283;
    float cx=caixa.x+13.+i*passo+(r2-.5)*7.;
    float perto=exp(-abs(cx-dedo.x)/62.);
    float folego=.5+.5*sin(t*(2.3+1.5*r)+fase);
    float alto=(mod(i,2.)<.5?25.:14.)+6.*r+6.*folego;
    alto*=1.+.2*calor+.5*perto*calor+.75*golpe*perto;
    alto*=cheio;
    float larg=(10.5+3.*r2+1.5*(1.-folego))*mix(1.,cheio,.8);
    float s=clamp(y/alto,0.,1.),pende=(r2<.5?-1.:1.)*(mod(i,2.)<.5?5.+2.*r:2.5);
    // a ponta enrola e fica para tras, como cauda
    float ginga=mod(i,2.)<.5?6.:3.6,onda=t*3.2+fase-s*2.8;
    float curva=(sin(onda)*ginga+pende*(1.9*s-.9))*s;
    float inclina=(sin(onda)*ginga-2.8*s*cos(onda)*ginga+pende*(3.8*s-.9))/alto;
    float corpo=larg*pow(1.-s,.95)*(1.+.75*sin(s*3.1416));
    float lingua=(corpo-abs(p.x-cx-curva))*.9/sqrt(1.+inclina*inclina);
    if(y>alto)lingua=-length(vec2(p.x-cx-curva,y-alto));
    f=junta(f,lingua,8.);
    // gota que se solta da ponta, sobe e some
    if(mod(i,2.)<.5){
      float e=min(1.,fract(t*(.3+.12*r2)+r)*1.8),vivo=smoothstep(.0,.16,e)*(1.-smoothstep(.55,1.,e));
      vec2 c=vec2(cx+sin(t*3.2+fase-2.8)*6.+pende+sin(e*6.+fase)*3.,topo+alto/cheio*.88+e*15.);
      vec2 q=p-c;q.y*=q.y>0.?.62:1.;
      f=junta(f,(4.4+1.6*golpe)*vivo*(1.2*cheio-.2)-length(q),3.);
    }
  }
  // so existe da beirada de cima para cima
  // e nunca passa dos lados do botao
  float lado=min(p.x-caixa.x,caixa.x+caixa.z-p.x);
  return min(min(f,y+5.),lado-3.2+max(0.,p.y-topo-8.)*.6);
}
float faz(float d){return clamp(d*escala*.9+.5,0.,1.);}

void main(){
  vec2 p=gl_FragCoord.xy/escala;
  float d=borda(p),topo=caixa.y+caixa.w-3.;
  vec3 cor=vec3(0.);float alfa=0.;

  // claridade macia em volta
  float luz=exp(-max(d,0.)/12.)*(.2+.1*calor+.3*golpe);
  cor=vec3(1.,.36,.05)*luz;alfa=luz*.8;

  // chama em cores chapadas: contorno, laranja, ambar, amarelo, miolo
  float f0=chamas(p,topo,1.),f1=chamas(p,topo,.74),f2=chamas(p,topo,.5),f3=chamas(p,topo,.27);
  float a=faz(f0+2.4);cor=mix(cor,vec3(.70,.09,.02),a);alfa=mix(alfa,1.,a);
  cor=mix(cor,vec3(1.,.36,.05),faz(f0));
  cor=mix(cor,vec3(1.,.60,.09),faz(f1));
  cor=mix(cor,vec3(1.,.83,.22),faz(f2));
  cor=mix(cor,vec3(1.,.97,.74),faz(f3));

  // botao: laranja chapado com ondas que derretem de cima e uma sombra embaixo
  float dentro=faz(-d);
  if(d<1.){
    float x=p.x*.045,alt=(p.y-caixa.y)/caixa.w;
    vec3 b=vec3(.84,.235,.02);
    float baixo=.2+.045*sin(x*1.7-t*1.1)+.03*sin(x*3.3+t*1.7);
    b=mix(b,vec3(.72,.15,.015),faz((baixo-alt)*caixa.w));
    float pingo=.80-.075*sin(x*1.45+t*.9)-.05*sin(x*2.9-t*1.35)-.035*calor;
    b=mix(b,vec3(1.,.47,.07),faz((alt-pingo)*caixa.w));
    b=mix(b,vec3(1.,.74,.2),faz((alt-pingo-.115)*caixa.w));
    // bolhas da brasa subindo devagar
    for(int i=0;i<6;i++){
      float s=float(i),e=fract(t*(.09+.07*h1(s+3.))+h1(s+8.)),r=(2.2+2.6*h1(s+5.))*sin(3.1416*e);
      vec2 c=vec2(caixa.x+caixa.z*(.06+.88*h1(s*3.7+floor(t*(.09+.07*h1(s+3.))+h1(s+8.)))),caixa.y+4.+e*caixa.w*.66);
      b=mix(b,vec3(.96,.36,.05),faz(r-length(p-c)));
    }
    // onde aperta, uma onda chapada mais clara se abre
    float on=length(p-dedo)-(1.-golpe)*90.-8.;
    b=mix(b,vec3(1.,.62,.16),faz(-abs(on)+9.*golpe)*golpe*.8);
    b=mix(b,vec3(.70,.09,.02),faz(d+2.));
    cor=mix(cor,b,dentro);alfa=mix(alfa,1.,dentro);
    // a barra da chama passa por cima da beirada
    float cima=faz(p.y-topo+4.)*faz(f0-1.);
    cor=mix(cor,vec3(1.,.74,.2),cima*dentro);
  }

  // faiscas redondas, que encolhem
  for(int i=0;i<7;i++){
    float s=float(i),vel=.34+.26*h1(s+3.),fase=t*vel+h1(s+9.),id=floor(fase),e=fract(fase);
    vec2 c=vec2(caixa.x+caixa.z*(.05+.9*h1(s*1.7+id*2.3))+sin(e*7.+s)*6.*e,topo+12.+e*(34.+10.*golpe));
    float r=(2.7*(1.-e)+.2)*smoothstep(0.,.15,e)*(.6+.5*h1(s+id));
    float k=faz(r-length(p-c))*step(.25,r);
    cor=mix(cor,vec3(1.,.83,.3),k);alfa=mix(alfa,1.,k);
  }
  vec2 z=min(p,tela-p);float fim=smoothstep(0.,8.,min(z.x,z.y));
  gl_FragColor=vec4(cor*fim,alfa*fim);
}`;

/** Compila o fogo sem travar a página: só pergunta se ficou pronto quando a placa avisa. */
async function preparar(canvas: HTMLCanvasElement, vivo: () => boolean) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const parte = (tipo: number, codigo: string) => {
    const s = gl.createShader(tipo)!;
    gl.shaderSource(s, codigo);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, parte(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, parte(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  const paralelo = gl.getExtension('KHR_parallel_shader_compile');
  while (paralelo && vivo() && !gl.getProgramParameter(prog, paralelo.COMPLETION_STATUS_KHR)) {
    await new Promise((r) => window.setTimeout(r, 16));
  }
  if (!vivo() || !gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  return { gl, prog };
}

function acender({ gl, prog }: { gl: WebGLRenderingContext; prog: WebGLProgram }, canvas: HTMLCanvasElement, botao: HTMLElement): () => void {
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = (nome: string) => gl.getUniformLocation(prog, nome);
  const U = { tela: u('tela'), escala: u('escala'), caixa: u('caixa'), raio: u('raio'), t: u('t'), calor: u('calor'), golpe: u('golpe'), dedo: u('dedo') };

  const toque = window.matchMedia('(pointer: coarse)').matches;
  const intervalo = toque ? 30 : 15;
  const estado = { calor: 0, alvo: 0, golpe: 0, x: 0, y: 0 };
  let largura = 0;
  let altura = 0;
  let raf = 0;
  let parada = 0;
  let antes = 0;
  let tempo = 3;
  let visivel = false;
  let rolando = false;
  let perdido = false;

  const medir = () => {
    const w = botao.offsetWidth;
    const h = botao.offsetHeight;
    if (!w || !h) return;
    largura = w + SOBRA.lado * 2;
    altura = h + SOBRA.cima + SOBRA.baixo;
    const escala = Math.min(window.devicePixelRatio || 1, toque ? 1.5 : 1.75);
    canvas.width = Math.round(largura * escala);
    canvas.height = Math.round(altura * escala);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.tela, largura, altura);
    gl.uniform1f(U.escala, escala);
    gl.uniform4f(U.caixa, SOBRA.lado, SOBRA.baixo, w, h);
    gl.uniform1f(U.raio, parseFloat(getComputedStyle(botao).borderTopLeftRadius) || 18);
    if (!estado.x) estado.x = largura / 2;
    pintar();
  };
  const pintar = () => {
    if (!largura || perdido) return;
    gl.uniform1f(U.t, tempo);
    gl.uniform1f(U.calor, estado.calor);
    gl.uniform1f(U.golpe, estado.golpe);
    gl.uniform2f(U.dedo, estado.x, estado.y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    canvas.dataset.aceso = '';
  };
  const quadro = (agora: number) => {
    raf = requestAnimationFrame(quadro);
    if (antes && agora - antes < intervalo) return;
    const dt = Math.min(0.05, antes ? (agora - antes) / 1000 : 0.016);
    antes = agora;
    tempo = (tempo + dt) % 600;
    estado.calor += (estado.alvo - estado.calor) * Math.min(1, dt * 6);
    estado.golpe *= Math.exp(-dt * 3.4);
    pintar();
  };
  const sync = () => {
    botao.toggleAttribute('data-dorme', !visivel || document.hidden);
    cancelAnimationFrame(raf);
    raf = 0;
    antes = 0;
    if (visivel && !document.hidden && !rolando && !perdido && !prefersCalm()) raf = requestAnimationFrame(quadro);
  };

  const io = new IntersectionObserver(([entrada]) => {
    visivel = entrada.isIntersecting;
    sync();
  });
  const ro = new ResizeObserver(medir);
  const onScroll = () => {
    if (!rolando) {
      rolando = true;
      sync();
    }
    window.clearTimeout(parada);
    parada = window.setTimeout(() => {
      rolando = false;
      sync();
    }, 140);
  };
  const onde = (e: PointerEvent) => {
    const box = botao.getBoundingClientRect();
    estado.x = SOBRA.lado + ((e.clientX - box.left) / box.width) * (largura - SOBRA.lado * 2);
    estado.y = SOBRA.baixo + (1 - (e.clientY - box.top) / box.height) * (altura - SOBRA.cima - SOBRA.baixo);
  };
  const onEnter = (e: PointerEvent) => {
    onde(e);
    if (e.pointerType === 'mouse') estado.alvo = 1;
  };
  const onLeave = () => (estado.alvo = 0);
  const onDown = (e: PointerEvent) => {
    onde(e);
    estado.golpe = 1;
  };
  const onPerda = (e: Event) => {
    e.preventDefault();
    perdido = true;
    delete canvas.dataset.aceso; // volta o fundo em CSS
    sync();
  };

  io.observe(botao);
  ro.observe(botao);
  if (toque) window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('visibilitychange', sync);
  botao.addEventListener('pointerenter', onEnter);
  botao.addEventListener('pointermove', onde, { passive: true });
  botao.addEventListener('pointerleave', onLeave);
  botao.addEventListener('pointerdown', onDown);
  canvas.addEventListener('webglcontextlost', onPerda);
  return () => {
    io.disconnect();
    ro.disconnect();
    cancelAnimationFrame(raf);
    window.clearTimeout(parada);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('visibilitychange', sync);
    botao.removeEventListener('pointerenter', onEnter);
    botao.removeEventListener('pointermove', onde);
    botao.removeEventListener('pointerleave', onLeave);
    botao.removeEventListener('pointerdown', onDown);
    canvas.removeEventListener('webglcontextlost', onPerda);
  };
}

/** Foguinho com carinha, no lugar do ícone. Ele pisca (hero.css). */
export function Foguinho() {
  return (
    <svg className="foguinho" viewBox="0 0 32 36" aria-hidden="true">
      <path d="M17 1.5c1.4 4.6 5 6.6 7.4 10.4 1-1 1.5-2.2 1.6-3.700C29 11.7 31 16 31 20.7 31 29 24.6 34.5 16 34.500S1 29 1 21C1 13.8 6 11.7 8.6 6.800c1.7 1.2 2.5 2.9 2.7 4.700C14.6 9 16.9 5.5 17 1.500Z" fill="#ff6a14" stroke="#a81f00" strokeWidth="2" strokeLinejoin="round" />
      <path d="M16.3 14.500c1.3 3 6.7 5 6.7 10.4 0 4.3-3 7-7 7s-7-2.7-7-6.900c0-4.7 5.5-5.9 7.3-10.500Z" fill="#ffd23a" />
      <g className="foguinho__olhos" fill="#4a1000">
        <ellipse cx="12.6" cy="23.6" rx="1.7" ry="2.3" />
        <ellipse cx="19.4" cy="23.6" rx="1.7" ry="2.3" />
      </g>
      <path d="M13.7 27.400c1.3 1.5 3.3 1.5 4.6 0" fill="none" stroke="#4a1000" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

interface BotaoDeFogoProps {
  href: string;
  className: string;
  onClick: (e: MouseEvent<HTMLAnchorElement>) => void;
  children: ReactNode;
}

export function BotaoDeFogo({ href, className, onClick, children }: BotaoDeFogoProps) {
  const caixa = useRef<HTMLSpanElement>(null);
  const botao = useRef<HTMLAnchorElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = botao.current;
    const canvas = tela.current;
    if (!caixa.current || !el || !canvas) return;
    const soltar = ligarToqueDeVidro(caixa.current);
    let vivo = true;
    let apagar: (() => void) | undefined;
    preparar(canvas, () => vivo).then((fogo) => {
      if (fogo && vivo) apagar = acender(fogo, canvas, el);
    });
    return () => {
      vivo = false;
      soltar();
      apagar?.();
    };
  }, []);

  return (
    <span className="fogo" ref={caixa}>
      <a ref={botao} href={href} className={className} onClick={onClick}>
        <canvas ref={tela} className="fogo__chamas" aria-hidden="true" />
        <span className="toque-vidro" aria-hidden="true" />
        {children}
      </a>
    </span>
  );
}
