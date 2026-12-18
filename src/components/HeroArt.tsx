import { useEffect, useRef } from 'react';
import { mountHeroArt } from '../visual/heroArt';

/**
 * Arte da abertura: escultura de luz que se imprime camada por camada.
 * Puramente decorativa (aria-hidden); o motor fica em src/visual/heroArt.ts.
 */
export function HeroArt() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const art = mountHeroArt(canvas);
    return () => art.destroy();
  }, []);

  return <canvas ref={canvasRef} className="hero-art" aria-hidden="true" />;
}
