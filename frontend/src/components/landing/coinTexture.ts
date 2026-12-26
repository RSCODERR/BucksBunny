import * as THREE from 'three';

const TONES = {
  green: {
    light: '#2B9466',
    base: '#1B6E4A',
    dark: '#10442D',
    ring: '#CDEED6',
    innerRing: 'rgba(205, 238, 214, 0.35)',
    symbol: '#F2FBF5',
  },
  cream: {
    light: '#FBF6E9',
    base: '#EBE3CF',
    dark: '#D3C9B0',
    ring: '#A89C7F',
    innerRing: 'rgba(168, 156, 127, 0.4)',
    symbol: '#6B6046',
  },
};

/**
 * A coin lying flat, with both faces mapped so the symbol reads upright.
 * Three.js turns the texture on a cylinder's caps by 90 degrees, so the caps are mapped again here.
 */
export function createCoinGeometry(radius: number, thickness: number, segments = 56): THREE.CylinderGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, thickness, segments);
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < uv.count; i++) {
    const facing = normal.getY(i);
    if (Math.abs(facing) < 0.5) continue;
    uv.setXY(
      i,
      0.5 + (Math.sign(facing) * position.getX(i)) / (2 * radius),
      0.5 - position.getZ(i) / (2 * radius)
    );
  }
  return geometry;
}

/** Generates an engraved BucksBunny coin face texture (₹ or $). */
export function createCoinFaceTexture(
  symbol: '₹' | '$',
  tone: keyof typeof TONES = 'green'
): THREE.CanvasTexture {
  const colors = TONES[tone];
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);

  const grad = ctx.createRadialGradient(size * 0.38, size * 0.34, 24, size / 2, size / 2, size * 0.5);
  grad.addColorStop(0, colors.light);
  grad.addColorStop(0.7, colors.base);
  grad.addColorStop(1, colors.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = colors.ring;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.39, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = colors.innerRing;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.33, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = colors.symbol;
  ctx.font = '700 220px "Fraunces", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(symbol, size / 2, size / 2 + 12);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
