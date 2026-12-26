import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { BUNNY_HEIGHT, createBunny, type Bunny } from './bunny';
import { createCoinFaceTexture, createCoinGeometry } from './coinTexture';

interface BillTearCanvasProps {
  /** Normalized scroll progress from 0 (intact bill) to 1 (fully torn & separated). */
  progressRef: React.MutableRefObject<number>;
  isDark?: boolean;
  /** Hero text and buttons. On phones the bill starts in the space below them. */
  heroCopyRef: React.RefObject<HTMLDivElement | null>;
  /** Cards the bunny sits on, in the order it visits them. */
  tearCardRef: React.RefObject<HTMLDivElement | null>;
  shareCardRef: React.RefObject<HTMLDivElement | null>;
  signUpCardRef: React.RefObject<HTMLDivElement | null>;
}

/** Where the bunny is during each part of the scroll. */
type Perch = 'bill' | 'tearCard' | 'gap' | 'signUpCard';

/** Seconds for one hop. */
const HOP_SECONDS = 0.42;

/** Deterministic jagged horizontal X offset for the vertical tear seam. */
function getTearX(v: number): number {
  const wave1 = Math.sin(v * Math.PI * 13) * 0.036;
  const wave2 = Math.sin(v * Math.PI * 29 + 1.1) * 0.017;
  const wave3 = Math.cos(v * Math.PI * 53 + 0.5) * 0.008;
  return wave1 + wave2 + wave3;
}

/** Generates a tactile, high-contrast BucksBunny receipt texture. */
function createReceiptTexture(): THREE.CanvasTexture {
  const width = 1024;
  const height = 1480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  // Warm cotton receipt paper
  ctx.fillStyle = '#FCFBF7';
  ctx.fillRect(0, 0, width, height);

  // Delicate paper fiber grain
  for (let i = 0; i < 9000; i++) {
    const x = (i * 733) % width;
    const y = (i * 1291) % height;
    const alpha = i % 2 === 0 ? 0.022 : 0.015;
    ctx.fillStyle = i % 3 === 0 ? `rgba(20, 28, 23, ${alpha})` : `rgba(170, 162, 144, ${alpha})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Subtle top emerald band
  ctx.fillStyle = '#1B6E4A';
  ctx.fillRect(68, 64, width - 136, 12);

  // Fine inner frame
  ctx.strokeStyle = 'rgba(20, 28, 23, 0.07)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, width - 72, height - 72);

  // Header brand
  ctx.fillStyle = '#141C17';
  ctx.font = '700 62px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('BucksBunny', width / 2, 166);

  ctx.fillStyle = '#556159';
  ctx.font = '600 22px "JetBrains Mono", monospace';
  ctx.fillText('SAMPLE RECEIPT  ·  SPLIT BILL', width / 2, 214);

  // Soft vertical perforation dots (only a hint before tearing)
  ctx.save();
  ctx.strokeStyle = 'rgba(27, 110, 74, 0.24)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 13]);
  ctx.beginPath();
  for (let i = 0; i <= 140; i++) {
    const v = i / 140;
    const x = width / 2 + getTearX(v) * (width / 2);
    const y = height - v * height;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();

  const drawDivider = (y: number) => {
    ctx.save();
    ctx.strokeStyle = '#C9D2CC';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(76, y);
    ctx.lineTo(width - 76, y);
    ctx.stroke();
    ctx.restore();
  };

  drawDivider(262);

  ctx.fillStyle = '#6A776F';
  ctx.font = '600 23px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('TABLE 04', 84, 318);
  ctx.textAlign = 'right';
  ctx.fillText('FRIDAY DINNER', width - 84, 318);

  drawDivider(358);

  const items = [
    { name: 'Margherita Pizza', price: '₹640.00' },
    { name: 'Cold Brew x2', price: '₹360.00' },
    { name: 'Garlic Bread', price: '₹200.00' },
    { name: 'Sparkling Water', price: '₹120.00' },
    { name: 'Taxes & Fee', price: '₹80.00' },
  ];

  let rowY = 442;
  items.forEach((item) => {
    ctx.fillStyle = '#18231E';
    ctx.font = '600 32px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(item.name, 84, rowY);

    ctx.font = '600 30px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(item.price, width - 84, rowY);
    rowY += 86;
  });

  drawDivider(878);

  ctx.fillStyle = '#141C17';
  ctx.font = '700 40px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('TOTAL', 84, 956);
  ctx.font = '700 44px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText('₹1,400.00', width - 84, 956);

  // Left split box (Your Share)
  ctx.fillStyle = '#E8F5EC';
  ctx.fillRect(76, 1020, 412, 156);
  ctx.strokeStyle = '#9ED0B0';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(76, 1020, 412, 156);

  ctx.fillStyle = '#145639';
  ctx.textAlign = 'left';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('YOUR SHARE', 106, 1072);
  ctx.font = '700 46px "JetBrains Mono", monospace';
  ctx.fillText('₹700.00', 106, 1138);

  // Right split box (Friend Owes)
  ctx.fillStyle = '#FDF0F0';
  ctx.fillRect(width - 488, 1020, 412, 156);
  ctx.strokeStyle = '#E9B6B6';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(width - 488, 1020, 412, 156);

  ctx.fillStyle = '#A63232';
  ctx.textAlign = 'right';
  ctx.font = '700 21px "JetBrains Mono", monospace';
  ctx.fillText('FRIEND OWES', width - 106, 1072);
  ctx.font = '700 46px "JetBrains Mono", monospace';
  ctx.fillText('₹700.00', width - 106, 1138);

  // Crisp barcode
  const barY = 1236;
  const barH = 96;
  ctx.fillStyle = '#18231E';
  let bx = 132;
  for (let i = 0; i < 64; i++) {
    const bw = (i * 17) % 4 === 0 ? 9 : i % 3 === 0 ? 6 : 3;
    const gap = (i * 13) % 3 === 0 ? 7 : 5;
    if (bx + bw > width - 132) break;
    ctx.fillRect(bx, barY, bw, barH);
    bx += bw + gap;
  }

  ctx.fillStyle = '#7A867E';
  ctx.font = '600 21px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PAID ONCE  ·  SETTLED FAIRLY', width / 2, 1386);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

/** Builds a subdivided half-bill mesh sharing the exact jagged center tear seam. */
function buildHalfGeometry(
  side: 'left' | 'right',
  billWidth: number,
  billHeight: number,
  segX: number,
  segY: number
): THREE.BufferGeometry {
  const halfW = billWidth / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * billHeight;
    const seamX = getTearX(v) * halfW;

    for (let ix = 0; ix <= segX; ix++) {
      const uLocal = ix / segX;
      const x =
        side === 'left'
          ? THREE.MathUtils.lerp(-halfW, seamX, uLocal)
          : THREE.MathUtils.lerp(seamX, halfW, uLocal);

      const uTex = (x + halfW) / billWidth;
      positions.push(x, y, 0);
      uvs.push(uTex, v);
    }
  }

  const row = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * row + ix;
      const b = a + 1;
      const c = a + row;
      const d = c + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

export const BillTearCanvas: React.FC<BillTearCanvasProps> = ({
  progressRef,
  isDark = false,
  heroCopyRef,
  tearCardRef,
  shareCardRef,
  signUpCardRef,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = isDark ? 1.02 : 1.06;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 100);
    const updateCameraDistance = (w: number, h: number) => {
      const aspect = w / Math.max(h, 1);
      camera.position.set(0, 0, aspect < 0.72 ? 11.4 : aspect < 1.05 ? 9.4 : 7.8);
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    };
    updateCameraDistance(width, height);

    const ambient = new THREE.HemisphereLight(0xfbfcf9, isDark ? 0x1a2820 : 0xd5e0d8, isDark ? 1.15 : 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfffdf8, isDark ? 1.45 : 1.6);
    keyLight.position.set(3.8, 5.2, 6.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x34c782, isDark ? 0.55 : 0.25);
    rimLight.position.set(-4.5, 1.8, -2.5);
    scene.add(rimLight);

    const billWidth = 2.95;
    const billHeight = 4.25;
    const segX = 16;
    const segY = 44;

    const receiptTexture = createReceiptTexture();
    const paperMat = new THREE.MeshStandardMaterial({
      map: receiptTexture,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });

    const billGroup = new THREE.Group();
    scene.add(billGroup);

    const leftGeo = buildHalfGeometry('left', billWidth, billHeight, segX, segY);
    const rightGeo = buildHalfGeometry('right', billWidth, billHeight, segX, segY);
    const leftBasePos = (leftGeo.attributes.position.array as Float32Array).slice();
    const rightBasePos = (rightGeo.attributes.position.array as Float32Array).slice();

    const leftMesh = new THREE.Mesh(leftGeo, paperMat);
    const rightMesh = new THREE.Mesh(rightGeo, paperMat);
    billGroup.add(leftMesh, rightMesh);

    // Subtle paper edge thickness strip behind the intact receipt so it pops on dark & light backgrounds
    const backingGeo = new THREE.BoxGeometry(billWidth + 0.04, billHeight + 0.04, 0.04);
    const backingMat = new THREE.MeshStandardMaterial({
      color: 0xd9d7ce,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 1,
    });
    const backingMesh = new THREE.Mesh(backingGeo, backingMat);
    backingMesh.position.z = -0.028;
    billGroup.add(backingMesh);

    // Engraved dual-sided BucksBunny Coin (₹ on one side, $ on the other)
    const coinRupeeTex = createCoinFaceTexture('₹');
    const coinDollarTex = createCoinFaceTexture('$');
    const coinGeo = createCoinGeometry(0.42, 0.08, 48);
    coinGeo.rotateX(Math.PI / 2);
    const coinEdgeMat = new THREE.MeshStandardMaterial({
      color: 0x165c3e,
      roughness: 0.28,
      metalness: 0.62,
    });
    const coinRupeeMat = new THREE.MeshStandardMaterial({
      map: coinRupeeTex,
      roughness: 0.3,
      metalness: 0.42,
    });
    const coinDollarMat = new THREE.MeshStandardMaterial({
      map: coinDollarTex,
      roughness: 0.3,
      metalness: 0.42,
    });
    const coinMesh = new THREE.Mesh(coinGeo, [coinEdgeMat, coinRupeeMat, coinDollarMat]);
    scene.add(coinMesh);

    // The bunny hops between perches as the reader scrolls
    let bunny: Bunny | null = null;
    let unmounted = false;
    const bunnyDepth = 0.95;
    const bunnyRoot = new THREE.Group();
    scene.add(bunnyRoot);

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = shadowCanvas.height = 128;
    const shadowCtx = shadowCanvas.getContext('2d');
    if (shadowCtx) {
      const fade = shadowCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
      fade.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
      fade.addColorStop(1, 'rgba(0, 0, 0, 0)');
      shadowCtx.fillStyle = fade;
      shadowCtx.fillRect(0, 0, 128, 128);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const shadowGeo = new THREE.PlaneGeometry(2.3, 2.3);
    shadowGeo.rotateX(-Math.PI / 2 + 0.22);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false });
    const bunnyShadow = new THREE.Mesh(shadowGeo, shadowMat);
    bunnyRoot.add(bunnyShadow);
    bunnyRoot.visible = false;

    createBunny()
      .then((loaded) => {
        if (unmounted) {
          loaded.dispose();
          return;
        }
        bunny = loaded;
        bunnyRoot.add(loaded.group);
        bunnyRoot.visible = true;
      })
      .catch((error: unknown) => console.error('Bunny could not be shown:', error));

    const perchAt = (p: number): Perch =>
      p < 0.2 ? 'bill' : p < 0.52 ? 'tearCard' : p < 0.79 ? 'gap' : 'signUpCard';

    /** Top edge and width of a card in canvas pixels, ignoring its entrance transform. */
    const measureCard = (card: HTMLDivElement | null) => {
      if (!card) return null;
      let top = 0;
      let left = 0;
      let node: HTMLElement | null = card;
      while (node && !node.contains(container)) {
        top += node.offsetTop;
        left += node.offsetLeft;
        node = node.offsetParent as HTMLElement | null;
      }
      return { top, left, width: card.offsetWidth, height: card.offsetHeight };
    };

    /** World-space top and bottom of the free space under the hero copy, at a given depth. */
    const spaceBelowCopy = (depth: number) => {
      const h = Math.max(container.clientHeight, 1);
      const copy = measureCard(heroCopyRef.current);
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - depth);
      const toY = (px: number) => (0.5 - px / h) * 2 * halfH;
      // The scroll hint takes the last 56 pixels
      const bottom = toY(h - 58);
      const top = copy ? toY(copy.top + copy.height + 18) : 0;
      return { top, bottom, height: Math.max(top - bottom, 0.4) };
    };

    const getPerch = (perch: Perch) => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - bunnyDepth);
      const halfW = halfH * camera.aspect;
      const toX = (px: number) => (px / w - 0.5) * 2 * halfW;
      const toY = (px: number) => (0.5 - px / h) * 2 * halfH;
      const isPhone = camera.aspect < 0.72;
      const isWide = camera.aspect >= 1.05;

      const onCard = (card: HTMLDivElement | null, at: number, size: number, turn: number) => {
        const box = measureCard(card);
        if (!box) return null;
        // Shrink rather than run out of the top of the screen
        const scale = Math.min(size, (toY(8) - toY(box.top)) / BUNNY_HEIGHT);
        if (scale < 0.14) {
          // No room above the card (a phone on its side), so sit next to it
          return { x: toX(box.left) - 0.5, y: -halfH + 0.2, scale: size, turn: 0.4 };
        }
        return { x: toX(box.left + box.width * at), y: toY(box.top + 5), scale, turn };
      };

      const below = spaceBelowCopy(bunnyDepth);
      const start = isWide
        ? { x: Math.min(2.72, halfW - 0.5), y: -halfH + 0.16, scale: 0.38, turn: -0.6 }
        : isPhone
        ? { x: 0.42 - halfW, y: below.bottom + 0.05, scale: Math.min(0.34, below.height / BUNNY_HEIGHT), turn: 0.45 }
        : { x: -1.5, y: -2.05, scale: 0.36, turn: 0.45 };

      if (perch === 'tearCard') return onCard(tearCardRef.current, 0.5, 0.27, 0.2) ?? start;
      if (perch === 'gap') {
        // Stacked cards leave no gap on phones, so the bunny sits on top of them
        return isWide
          ? { x: 0, y: -halfH + 0.3, scale: 0.4, turn: 0 }
          : onCard(shareCardRef.current, isPhone ? 0.5 : 0.86, 0.34, 0) ?? start;
      }
      if (perch === 'signUpCard') return onCard(signUpCardRef.current, 0.5, isPhone ? 0.42 : 0.38, -0.12) ?? start;
      return start;
    };

    let perch = perchAt(progressRef.current);
    let hopFrom = getPerch(perch);
    let hopProgress = 1;
    let hopCount = 1;
    const pose = { ...hopFrom };

    const updateBunny = (t: number, delta: number) => {
      if (!bunny) return;
      const next = perchAt(progressRef.current);
      const target = getPerch(next);
      if (next !== perch) {
        perch = next;
        hopFrom = { ...pose };
        hopProgress = prefersReducedMotion ? 1 : 0;
        const distance = Math.hypot(target.x - pose.x, target.y - pose.y);
        hopCount = THREE.MathUtils.clamp(Math.round(distance / 1.1), 1, 3);
      }
      hopProgress = Math.min(1, hopProgress + delta / (HOP_SECONDS * hopCount));

      const eased = hopProgress * hopProgress * (3 - 2 * hopProgress);
      const beat = (hopProgress * hopCount) % 1;
      const airborne = hopProgress < 1 ? Math.sin(beat * Math.PI) : 0;
      pose.x = THREE.MathUtils.lerp(hopFrom.x, target.x, eased);
      pose.y = THREE.MathUtils.lerp(hopFrom.y, target.y, eased);
      pose.scale = THREE.MathUtils.lerp(hopFrom.scale, target.scale, eased);
      pose.turn = THREE.MathUtils.lerp(hopFrom.turn, target.turn, eased);

      // Face the direction of travel, then settle
      const heading = Math.sign(target.x - hopFrom.x) * Math.sin(hopProgress * Math.PI) * 0.75;
      bunnyRoot.position.set(pose.x, pose.y, bunnyDepth);
      bunnyRoot.scale.setScalar(pose.scale);
      bunny.group.position.y = airborne * 1.15;
      bunny.group.rotation.y = pose.turn + heading;
      const stretch = airborne * 0.08 - (hopProgress < 1 ? Math.pow(Math.cos(beat * Math.PI), 8) * 0.1 : 0);
      bunny.group.scale.set(1 - stretch / 2, 1 + stretch, 1 - stretch / 2);
      bunny.setEarBend(hopProgress < 1 ? Math.cos(beat * Math.PI) * 0.34 : 0);
      shadowMat.opacity = 1 - airborne * 0.65;

      const blink = t % 4.6;
      bunny.setBlink(!prefersReducedMotion && blink < 0.16 ? Math.sin((blink / 0.16) * Math.PI) : 0);
    };

    const applyTearDeformation = (p: number) => {
      // Smoothly move the receipt from right column (scroll=0) to center stage as tearing begins
      const isDesktop = camera.aspect >= 1.05;
      const centerProgress = THREE.MathUtils.clamp(p / 0.22, 0, 1);
      const centerEase = centerProgress * centerProgress * (3 - 2 * centerProgress);

      const startX = isDesktop ? 1.55 : 0;
      // On phones the receipt starts below the buttons so it never sits behind the copy
      const isPhone = camera.aspect < 0.72;
      const below = spaceBelowCopy(0);
      const startY = isDesktop ? 0.02 : isPhone ? (below.top + below.bottom) / 2 : -0.62;
      const startScale = isDesktop ? 0.9 : isPhone ? Math.min(0.5, below.height / billHeight) : 0.7;
      const startRotY = isDesktop ? -0.22 : 0;
      const startRotZ = isDesktop ? -0.04 : 0;

      billGroup.position.x = THREE.MathUtils.lerp(startX, 0, centerEase);
      billGroup.position.y = THREE.MathUtils.lerp(startY, 0, centerEase);
      billGroup.scale.setScalar(THREE.MathUtils.lerp(startScale, 0.92, centerEase));

      // Keep receipt 100% INTACT (zero crack) until p > 0.14
      const tearPhase = THREE.MathUtils.clamp((p - 0.16) / 0.46, 0, 1);
      const separatePhase = THREE.MathUtils.clamp((p - 0.38) / 0.5, 0, 1);
      const smoothTear = tearPhase * tearPhase * (3 - 2 * tearPhase);
      const smoothSep = separatePhase * separatePhase * (3 - 2 * separatePhase);

      // Hide solid paper backing as soon as tear starts so clean gap opens between halves
      backingMesh.visible = smoothTear < 0.03;

      const updateSide = (
        geo: THREE.BufferGeometry,
        base: Float32Array,
        dir: -1 | 1
      ) => {
        const pos = geo.attributes.position as THREE.BufferAttribute;
        const arr = pos.array as Float32Array;
        const count = pos.count;

        for (let i = 0; i < count; i++) {
          const i3 = i * 3;
          const bx = base[i3];
          const by = base[i3 + 1];
          const v = by / billHeight + 0.5;

          const localRip = THREE.MathUtils.clamp(smoothTear * 1.45 - (1 - v) * 0.85, 0, 1);
          const localRipEase = localRip * localRip * (3 - 2 * localRip);
          const edgeFactor = THREE.MathUtils.clamp(1 - Math.abs(bx) / (billWidth * 0.52), 0, 1);

          const dx = dir * localRipEase * (0.24 + 0.18 * v);
          const dz =
            Math.sin(v * Math.PI) * 0.09 * (1 - smoothSep * 0.5) +
            dir * edgeFactor * localRipEase * 0.22 * Math.sin(v * Math.PI * 0.9);
          const dy = -localRipEase * 0.035 * (1 - v);

          arr[i3] = bx + dx;
          arr[i3 + 1] = by + dy;
          arr[i3 + 2] = dz;
        }
        pos.needsUpdate = true;
        geo.computeVertexNormals();
      };

      updateSide(leftGeo, leftBasePos, -1);
      updateSide(rightGeo, rightBasePos, 1);

      const spreadX = smoothSep * (camera.aspect < 0.72 ? 1.15 : isDesktop ? 1.95 : 1.45);
      leftMesh.position.x = -spreadX;
      leftMesh.position.y = smoothSep * 0.1;
      leftMesh.position.z = -smoothSep * 0.2;
      leftMesh.rotation.z = smoothTear * 0.06 + smoothSep * 0.12;
      leftMesh.rotation.y = smoothTear * 0.12 + smoothSep * 0.2;

      rightMesh.position.x = spreadX;
      rightMesh.position.y = -smoothSep * 0.12;
      rightMesh.position.z = smoothSep * 0.24;
      rightMesh.rotation.z = -(smoothTear * 0.07 + smoothSep * 0.13);
      rightMesh.rotation.y = -(smoothTear * 0.14 + smoothSep * 0.22);

      // Gentle push back near Beat 4 so the CTA card owns center stage cleanly
      const fadeBack = THREE.MathUtils.clamp((p - 0.74) / 0.26, 0, 1);
      billGroup.position.z = -smoothSep * 0.4 - fadeBack * 1.1;
      billGroup.rotation.y = THREE.MathUtils.lerp(startRotY, 0, centerEase);
      billGroup.rotation.z = THREE.MathUtils.lerp(startRotZ, 0, centerEase);
    };

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      renderer.setSize(w, h);
      updateCameraDistance(w, h);
    };
    window.addEventListener('resize', handleResize);

    let rafId = 0;
    let currentP = progressRef.current;
    let lastTime = performance.now();
    const startTime = lastTime;
    let onScreen = true;

    const animate = (now: number) => {
      rafId = onScreen ? window.requestAnimationFrame(animate) : 0;
      const t = (now - startTime) / 1000;
      const delta = Math.min(Math.max(now - lastTime, 0) / 1000, 0.05);
      lastTime = now;
      const targetP = THREE.MathUtils.clamp(progressRef.current, 0, 1);
      currentP = prefersReducedMotion ? targetP : THREE.MathUtils.lerp(currentP, targetP, 0.12);

      applyTearDeformation(currentP);

      const isDesktop = camera.aspect >= 1.05;
      const bob = prefersReducedMotion ? 0 : Math.sin(t * 1.1) * 0.05;
      billGroup.position.y += bob;
      billGroup.rotation.x = THREE.MathUtils.lerp(0.05, -0.03, currentP) + (prefersReducedMotion ? 0 : Math.cos(t * 0.75) * 0.014);

      // Keep the whole coin inside narrow windows
      const coinEdge = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - 0.85) * camera.aspect;
      const coinBaseX = isDesktop ? Math.min(3.58, coinEdge - 0.6 - currentP * 0.55) : Math.min(1.38, coinEdge - 0.52 - currentP * 0.28);
      const coinRise = THREE.MathUtils.clamp(currentP / 0.22, 0, 1);
      const coinBaseY = isDesktop ? 1.55 : camera.aspect < 0.72 ? THREE.MathUtils.lerp(spaceBelowCopy(0.85).bottom + 1, 0.96, coinRise) : 0.96;
      coinMesh.position.x = coinBaseX + currentP * (isDesktop ? 0.55 : 0.28);
      coinMesh.position.y = coinBaseY + Math.sin(t * 1.25 + 0.6) * 0.07 - currentP * 0.45;
      // Keep well in front of the receipt plane so it never clips or overlaps
      coinMesh.position.z = 0.85;
      // Smooth continuous spin so both ₹ and $ sides show naturally
      coinMesh.rotation.y = (prefersReducedMotion ? 0 : t * 0.78) + currentP * Math.PI * 2;
      coinMesh.rotation.x = 0.14 + Math.cos(t * 0.8) * 0.06;

      updateBunny(t, delta);

      renderer.render(scene, camera);
    };

    rafId = window.requestAnimationFrame(animate);

    // Stop rendering once the reader has scrolled past the bill
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      if (onScreen && !rafId) rafId = window.requestAnimationFrame(animate);
    });
    visibility.observe(container);

    return () => {
      unmounted = true;
      window.cancelAnimationFrame(rafId);
      visibility.disconnect();
      bunny?.dispose();
      shadowTex.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      window.removeEventListener('resize', handleResize);
      leftGeo.dispose();
      rightGeo.dispose();
      backingGeo.dispose();
      backingMat.dispose();
      paperMat.dispose();
      receiptTexture.dispose();
      coinGeo.dispose();
      coinEdgeMat.dispose();
      coinRupeeMat.dispose();
      coinDollarMat.dispose();
      coinRupeeTex.dispose();
      coinDollarTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [progressRef, isDark, heroCopyRef, tearCardRef, shareCardRef, signUpCardRef]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="w-full h-full pointer-events-none select-none"
    />
  );
};
