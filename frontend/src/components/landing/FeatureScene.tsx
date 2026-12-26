import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildFeatureModel, type FeatureModel, type FeatureSceneKind } from './featureModels';

interface FeatureSceneProps {
  kind: FeatureSceneKind;
  isDark?: boolean;
}

const OPEN_SECONDS = 1.5;
const HOVER_SECONDS = 0.45;

/**
 * All feature scenes share one WebGL renderer and copy the result into their own 2D canvas,
 * because browsers limit how many WebGL contexts a page may hold.
 */
let shared: { renderer: THREE.WebGLRenderer; users: number } | null = null;

function acquireRenderer(): THREE.WebGLRenderer | null {
  if (!shared) {
    try {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      shared = { renderer, users: 0 };
    } catch {
      // No WebGL on this device. The card still shows its text.
      return null;
    }
  }
  shared.users++;
  return shared.renderer;
}

function releaseRenderer(): void {
  if (!shared || --shared.users > 0) return;
  shared.renderer.dispose();
  shared.renderer.forceContextLoss();
  shared = null;
}

export const FeatureScene: React.FC<FeatureSceneProps> = ({ kind, isDark = false }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const renderer = acquireRenderer();
    if (!renderer) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The final banner is dark in both themes
    const onDark = isDark || kind === 'bunny';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
    scene.add(new THREE.HemisphereLight(0xfdfefb, onDark ? 0x24382e : 0xc9d8ce, onDark ? 1.5 : 1.9));
    const key = new THREE.DirectionalLight(0xfffaf0, 2.3);
    key.position.set(3.5, 7, 4.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.02;
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 18 });
    scene.add(key);

    const floorGeometry = new THREE.PlaneGeometry(30, 30);
    const floorMaterial = new THREE.ShadowMaterial({ color: 0x0c1a13, opacity: onDark ? 0.5 : 0.17 });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    let model: FeatureModel | null = null;
    let disposed = false;
    let inView = false;
    let open = reducedMotion ? 1 : 0;
    let hover = 0;
    let hoverTarget = 0;
    let frame = 0;
    let last = 0;

    const draw = () => {
      if (!model || !canvas.width || !canvas.height) return;
      model.update(open, hover * hover * (3 - 2 * hover));

      const aspect = canvas.width / canvas.height;
      const target = new THREE.Vector3(...model.target);
      const offset = new THREE.Vector3(...model.camera).sub(target);
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // Step back on narrow cards until the whole model fits
      const distance = Math.max(offset.length(), model.halfWidth / (tan * aspect));
      camera.position.copy(target).addScaledVector(offset.normalize(), distance);
      camera.lookAt(target);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();

      const size = renderer.getSize(new THREE.Vector2());
      if (size.x < canvas.width || size.y < canvas.height) {
        renderer.setSize(Math.max(size.x, canvas.width), Math.max(size.y, canvas.height), false);
      }
      renderer.setViewport(0, 0, canvas.width, canvas.height);
      renderer.setScissor(0, 0, canvas.width, canvas.height);
      renderer.setScissorTest(true);
      renderer.render(scene, camera);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        renderer.domElement,
        0, renderer.domElement.height - canvas.height, canvas.width, canvas.height,
        0, 0, canvas.width, canvas.height
      );
    };

    const tick = (now: number) => {
      frame = 0;
      const delta = Math.min((now - last) / 1000, 0.05);
      last = now;
      open = Math.min(1, open + delta / OPEN_SECONDS);
      const step = delta / HOVER_SECONDS;
      hover += THREE.MathUtils.clamp(hoverTarget - hover, -step, step);
      draw();
      // Stop once everything has settled, so an idle page costs nothing
      if (inView && (open < 1 || hover !== hoverTarget)) frame = requestAnimationFrame(tick);
    };
    const start = () => {
      if (frame || !inView || !model) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };

    const resize = new ResizeObserver(() => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.round(canvas.clientWidth * ratio);
      const height = Math.round(canvas.clientHeight * ratio);
      if (width === canvas.width && height === canvas.height) return;
      canvas.width = width;
      canvas.height = height;
      draw();
    });
    resize.observe(canvas);

    const visibility = new IntersectionObserver(
      ([entry]) => {
        inView = entry.isIntersecting;
        start();
      },
      { threshold: 0.35 }
    );
    visibility.observe(canvas);

    const card = canvas.closest('[data-scene-card]');
    const setHover = (value: number) => () => {
      hoverTarget = value;
      start();
    };
    const enter = setHover(1);
    const leave = setHover(0);
    const canHover = window.matchMedia('(hover: hover)').matches && !reducedMotion;
    if (canHover) {
      card?.addEventListener('pointerenter', enter);
      card?.addEventListener('pointerleave', leave);
    }

    // Coin faces and labels are drawn with web fonts, so wait for them
    Promise.all([
      document.fonts.load('700 72px "Fraunces"', '₹Milk'),
      document.fonts.ready,
    ])
      .then(() => buildFeatureModel(kind))
      .then((built) => {
        if (disposed) {
          built.dispose();
          return;
        }
        model = built;
        scene.add(built.root);
        draw();
        start();
      })
      .catch((error: unknown) => console.error('Landing scene could not be shown:', error));

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      card?.removeEventListener('pointerenter', enter);
      card?.removeEventListener('pointerleave', leave);
      model?.dispose();
      floorGeometry.dispose();
      floorMaterial.dispose();
      key.dispose();
      releaseRenderer();
    };
  }, [kind, isDark]);

  return <canvas ref={canvasRef} aria-hidden="true" className="block w-full h-full" />;
};
