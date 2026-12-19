import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface ProductViewer3DProps {
  modelUrl: string;
  productName: string;
  onFallbackToPhoto: () => void;
}

function createSoftShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Visualizador 3D interativo carregado sob demanda (React.lazy).
 * Só baixa Three.js e o arquivo .glb (~470 KB com texturas WebP e camadas FDM) quando o cliente toca em "Ver em 3D",
 * mantendo a abertura da loja com 0 KB extras no PC e no Android.
 */
export function ProductViewer3D({
  modelUrl,
  productName,
  onFallbackToPhoto,
}: ProductViewer3DProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const initialCamRef = useRef<THREE.Vector3>(new THREE.Vector3(0.75, 0.35, 3.05));

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState(true);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
      wakeRef.current?.();
    }
  }, [autoRotate]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;
    let rafId = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let envRT: THREE.WebGLRenderTarget | null = null;
    let loadedRoot: THREE.Object3D | null = null;

    setLoading(true);
    setError(null);

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'default',
      });
    } catch {
      setLoading(false);
      setError('Seu navegador não conseguiu iniciar a visualização 3D.');
      return;
    }

    const isCoarse =
      typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isCoarse ? 1.5 : 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.90;
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.touchAction = 'none';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Ambiente procedural leve (0 KB de HDRI) para dourado metálico e argolas prateadas brilharem
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    envRT = pmrem.fromScene(roomEnv, 0.04, 0.1, 100, { size: isCoarse ? 128 : 256 });
    // A textura final fica em envRT. Os buffers temporários já podem ser liberados.
    pmrem.dispose();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.68;
    roomEnv.dispose();

    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 40);
    camera.position.copy(initialCamRef.current);
    renderer.setSize(width, height, false);

    // Iluminação de estúdio NEX3D com luz rasante para evidenciar as camadas 3D (frente, lateral e verso PEI)
    const hemi = new THREE.HemisphereLight(0xf6f9ff, 0x162036, 0.60);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfffaf2, 1.32);
    key.position.set(-3.2, 2.2, 2.1);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xeef5ff, 0.52);
    fill.position.set(2.9, 1.0, 2.2);
    scene.add(fill);

    const backFill = new THREE.DirectionalLight(0xf8fafc, 0.92);
    backFill.position.set(-1.8, 1.8, -3.4);
    scene.add(backFill);

    const rim = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rim.position.set(2.4, 2.2, -3.2);
    scene.add(rim);

    // Base luminosa sutil combinando com o Hero da NEX3D
    const shadowTex = createSoftShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.75, 1.75);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.16;
    scene.add(shadowPlane);

    const ringGeo = new THREE.RingGeometry(0.68, 0.705, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x00aeff,
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -1.15;
    scene.add(ring);

    const outerRingGeo = new THREE.RingGeometry(1.02, 1.032, 64);
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0x0066ff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = -1.155;
    scene.add(outerRing);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.enableZoom = true;
    controls.minDistance = 1.65;
    controls.maxDistance = 5.2;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.35;
    controls.target.set(0, 0, 0);
    controls.update();
    controlsRef.current = controls;

    // Renderiza apenas quando há movimento visível ou uma mudança na cena.
    let visible = false;
    let previous = 0;
    const wake = () => {
      if (!disposed && visible && !document.hidden && loadedRoot && !rafId) {
        rafId = requestAnimationFrame(animate);
      }
    };
    function animate(now: number) {
      rafId = 0;
      const delta = previous ? Math.min((now - previous) / 1000, 0.05) : 1 / 60;
      previous = now;
      const moved = controls.update(delta);
      renderer?.render(scene, camera);
      if (moved || controls.autoRotate) wake();
    }
    function syncVisibility() {
      cancelAnimationFrame(rafId);
      rafId = 0;
      previous = 0;
      wake();
    }
    const viewport = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncVisibility();
    });
    viewport.observe(host);
    document.addEventListener('visibilitychange', syncVisibility);
    controls.addEventListener('change', wake);
    wakeRef.current = wake;

    const loader = new GLTFLoader();
    loader.load(
      modelUrl,
      (gltf) => {
        if (disposed) return;
        loadedRoot = gltf.scene;
        const box = new THREE.Box3().setFromObject(loadedRoot);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 2.0 / maxDim;
        loadedRoot.scale.setScalar(scale);
        loadedRoot.position.sub(center.multiplyScalar(scale));

        // Ajusta distância ideal conforme a proporção (deixa respiro acima para o botão Foto/3D e abaixo para a dica)
        const aspectRatio = size.x / Math.max(size.y, 0.001);
        const dist = aspectRatio > 1.15 ? 3.5 : 4.25;
        const targetY = aspectRatio > 1.15 ? 0.04 : 0.08;
        const camPos = new THREE.Vector3(dist * 0.18, targetY + dist * 0.08, dist);
        initialCamRef.current.copy(camPos);
        camera.position.copy(camPos);

        const bottomY = -(size.y * scale) * 0.5 - 0.12;
        shadowPlane.position.y = bottomY;
        ring.position.y = bottomY + 0.005;
        outerRing.position.y = bottomY + 0.002;

        controls.target.set(0, targetY, 0);
        controls.update();
        scene.add(loadedRoot);
        wake();
        setLoading(false);
      },
      undefined,
      () => {
        if (disposed) return;
        setLoading(false);
        setError('Não foi possível carregar o modelo 3D agora.');
      }
    );

    let lastWidth = width, lastHeight = height;
    const ro = new ResizeObserver(() => {
      if (!host || !renderer) return;
      const w = Math.max(host.clientWidth, 1);
      const h = Math.max(host.clientHeight, 1);
      if (w === lastWidth && h === lastHeight) return;
      lastWidth = w;
      lastHeight = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      wake();
    });
    ro.observe(host);


    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      wakeRef.current = null;
      viewport.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
      controls.removeEventListener('change', wake);
      controls.dispose();
      controlsRef.current = null;
      if (loadedRoot) {
        loadedRoot.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry?.dispose();
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            mats.forEach((m) => {
              if (!m) return;
              const std = m as THREE.MeshStandardMaterial;
              std.map?.dispose();
              std.normalMap?.dispose();
              std.roughnessMap?.dispose();
              std.metalnessMap?.dispose();
              std.aoMap?.dispose();
              m.dispose();
            });
          }
        });
      }
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTex.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      outerRingGeo.dispose();
      outerRingMat.dispose();
      envRT?.dispose();
      if (renderer) {
        renderer.dispose();
        renderer.domElement.remove();
      }
    };
  }, [modelUrl]);

  function handleReset() {
    const controls = controlsRef.current;
    if (!controls) return;
    controls.object.position.copy(initialCamRef.current);
    controls.target.set(0, 0.06, 0);
    controls.update();
  }

  return (
    <div
      className="viewer3d"
      role="region"
      aria-label={`Visualização 3D interativa de ${productName}`}
    >
      <div ref={hostRef} className="viewer3d__canvas" />

      {loading && (
        <div className="viewer3d__overlay">
          <Loader2 size={26} className="spin" color="#00AEFF" />
          <span>Carregando modelo 3D...</span>
        </div>
      )}

      {error && (
        <div className="viewer3d__overlay">
          <span style={{ textAlign: 'center', maxWidth: '28ch' }}>{error}</span>
          <button type="button" className="btn btn--outline btn--sm" onClick={onFallbackToPhoto}>
            Voltar para a foto
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="viewer3d__hint">Arraste para girar 360°</div>
          <div className="viewer3d__controls">
            <button
              type="button"
              className="viewer3d__ctrl-btn"
              onClick={() => setAutoRotate((v) => !v)}
              aria-label={autoRotate ? 'Pausar rotação' : 'Girar automaticamente'}
              title={autoRotate ? 'Pausar rotação' : 'Girar automaticamente'}
            >
              {autoRotate ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button
              type="button"
              className="viewer3d__ctrl-btn"
              onClick={handleReset}
              aria-label="Centralizar visão 3D"
              title="Centralizar visão 3D"
            >
              <RotateCcw size={14} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}

export default ProductViewer3D;
