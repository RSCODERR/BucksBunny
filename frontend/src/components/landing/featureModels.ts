import * as THREE from 'three';
import { createBunny } from './bunny';
import { createCoinFaceTexture, createCoinGeometry } from './coinTexture';

export type FeatureSceneKind = 'split' | 'share' | 'budget' | 'quick' | 'bunny';

export interface FeatureModel {
  root: THREE.Group;
  /** Camera position. The camera always looks at `target`. */
  camera: [number, number, number];
  target: [number, number, number];
  /** Half the width that must stay visible, so narrow cards never crop the model. */
  halfWidth: number;
  /** `open` runs from 0 (first seen) to 1 (settled). `hover` runs from 0 to 1. */
  update: (open: number, hover: number) => void;
  dispose: () => void;
}

const { clamp, lerp } = THREE.MathUtils;

/** Progress of one item in a staggered sequence, eased at both ends. */
const stagger = (open: number, index: number, count: number, overlap = 0.55): number => {
  const span = 1 / (1 + (count - 1) * (1 - overlap));
  const t = clamp((open - index * span * (1 - overlap)) / span, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Tracks everything that needs freeing when a scene unmounts. */
function createKit() {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };
  return {
    track,
    material: (color: number, roughness = 0.6, metalness = 0) =>
      track(new THREE.MeshStandardMaterial({ color, roughness, metalness })),
    mesh: (
      parent: THREE.Object3D,
      geometry: THREE.BufferGeometry,
      material: THREE.Material | THREE.Material[],
      position: [number, number, number] = [0, 0, 0]
    ) => {
      const mesh = new THREE.Mesh(track(geometry), material);
      mesh.position.set(...position);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    },
    dispose: () => disposables.forEach((item) => item.dispose()),
  };
}

type Kit = ReturnType<typeof createKit>;

function coinMaterials(kit: Kit, tone: 'green' | 'cream') {
  const face = kit.track(createCoinFaceTexture('₹', tone));
  const side = kit.material(tone === 'green' ? 0x165c3e : 0xcfc7b2, 0.36, 0.3);
  const top = kit.track(new THREE.MeshStandardMaterial({ map: face, roughness: 0.36, metalness: 0.2 }));
  return [side, top, top];
}

/** A pizza divided into two equal halves. */
function buildSplit(kit: Kit): FeatureModel {
  const root = new THREE.Group();
  const crust = kit.material(0xd79a55, 0.85);
  const cheese = kit.material(0xf3cf7a, 0.7);
  const sauce = kit.material(0xb8432f, 0.75);
  const mozzarella = kit.material(0xfff6e2, 0.6);
  const basil = kit.material(0x2f8a57, 0.6);
  const plate = kit.material(0xffffff, 0.45);

  const slices = 8;
  const angle = (Math.PI * 2) / slices;
  const radius = 1.3;

  const wedge = (r: number, depth: number, y: number, material: THREE.Material, parent: THREE.Group) => {
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    // An arc does not connect to the starting point by itself
    shape.lineTo(r * Math.cos(angle / 2), -r * Math.sin(angle / 2));
    shape.absarc(0, 0, r, -angle / 2, angle / 2, false);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 10 });
    geometry.rotateX(-Math.PI / 2);
    kit.mesh(parent, geometry, material, [0, y, 0]);
  };

  const plates = [-1, 1].map((side) => {
    const profile = [
      [0, 0], [0.95, 0], [1.5, 0.09], [1.52, 0.12], [1.48, 0.13], [0.95, 0.05], [0, 0.05],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const mesh = kit.mesh(root, new THREE.LatheGeometry(profile, 64), plate);
    mesh.position.x = side * 1.62;
    return mesh;
  });

  const pieces = Array.from({ length: slices }, (_, i) => {
    const direction = i * angle + angle / 2;
    const piece = new THREE.Group();
    piece.rotation.y = direction;
    wedge(radius, 0.09, 0, crust, piece);
    wedge(radius * 0.93, 0.03, 0.09, sauce, piece);
    wedge(radius * 0.88, 0.03, 0.115, cheese, piece);

    const rim = new THREE.TorusGeometry(radius * 0.96, 0.095, 12, 12, angle);
    rim.rotateX(-Math.PI / 2);
    rim.rotateY(-angle / 2);
    kit.mesh(piece, rim, crust, [0, 0.1, 0]);

    const blob = new THREE.SphereGeometry(0.15, 20, 12);
    blob.scale(1, 0.32, 0.86);
    kit.mesh(piece, blob, mozzarella, [i % 2 ? 0.66 : 0.88, 0.14, i % 2 ? 0.07 : -0.1]);

    const leaf = new THREE.SphereGeometry(0.12, 16, 10);
    leaf.scale(1.25, 0.18, 0.6);
    const leafMesh = kit.mesh(piece, leaf, basil, [i % 2 ? 0.98 : 0.6, 0.175, i % 2 ? -0.14 : 0.1]);
    leafMesh.rotation.y = i * 1.7;

    root.add(piece);
    // Rotation about y turns +x towards -z, so cos decides which half a slice is in
    return { piece, direction, side: Math.cos(direction) > 0 ? 1 : -1 };
  });

  return {
    root,
    camera: [0, 5.6, 5.4],
    target: [0, 0, 0.1],
    halfWidth: 3.25,
    update: (open, hover) => {
      const apart = stagger(open, 1, 3);
      plates.forEach((mesh, i) => {
        mesh.scale.setScalar(lerp(0.6, 1, stagger(open, 0, 3)));
        mesh.position.x = (i ? 1 : -1) * lerp(0.7, 1.62, apart);
      });
      const fan = 0.03 + stagger(open, 2, 3) * 0.045 + hover * 0.07;
      pieces.forEach(({ piece, direction, side }) => {
        piece.position.set(
          side * apart * 1.38 + Math.cos(direction) * fan,
          0.06 + Math.sin(apart * Math.PI) * 0.45,
          -Math.sin(direction) * fan
        );
      });
    },
    dispose: kit.dispose,
  };
}

/** Fourteen ₹100 coins: seven are your share, seven belong to a friend. */
function buildShare(kit: Kit): FeatureModel {
  const root = new THREE.Group();
  const green = coinMaterials(kit, 'green');
  const cream = coinMaterials(kit, 'cream');
  const thickness = 0.2;

  const coins = Array.from({ length: 14 }, (_, i) => {
    const mine = i < 7;
    const mesh = kit.mesh(
      root,
      createCoinGeometry(0.78, thickness * 0.92),
      mine ? green : cream
    );
    // Small offsets so the stacks look placed by hand
    const jitterX = Math.sin(i * 12.9) * 0.035;
    const jitterZ = Math.cos(i * 7.3) * 0.035;
    mesh.rotation.y = Math.sin(i * 3.1) * 0.25;
    return { mesh, mine, level: i % 7, index: i, jitterX, jitterZ };
  });

  return {
    root,
    camera: [0.6, 3.3, 6.4],
    target: [0, 0.95, 0],
    halfWidth: 2.3,
    update: (open, hover) => {
      coins.forEach(({ mesh, mine, level, index, jitterX, jitterZ }) => {
        const stackedY = (index + 0.5) * thickness;
        const splitY = (level + 0.5) * thickness;
        // The top coin leaves first
        const move = mine ? stagger(open, 0, 2, 0.2) : stagger(open, 6 - level, 7, 0.7);
        const lift = mine ? 0 : Math.sin(move * Math.PI) * 0.5;
        mesh.position.set(
          jitterX + (mine ? -1 : 1) * move * 1.08,
          lerp(stackedY, splitY, move) + lift + hover * level * (mine ? 0.06 : 0),
          jitterZ
        );
      });
    },
    dispose: kit.dispose,
  };
}

/** A monthly limit divided into category allocations. */
function buildBudget(kit: Kit): FeatureModel {
  const root = new THREE.Group();
  const categories = [
    { share: 0.3, height: 0.95, color: 0x1b6e4a },
    { share: 0.2, height: 0.72, color: 0x3aa06f },
    { share: 0.17, height: 0.56, color: 0xe0a04a },
    { share: 0.13, height: 0.42, color: 0x9fd4b4 },
    { share: 0.11, height: 0.31, color: 0x274b3a },
    { share: 0.09, height: 0.21, color: 0xd9d3c2 },
  ];

  let start = Math.PI * 0.62;
  const segments = categories.map(({ share, height, color }) => {
    const sweep = share * Math.PI * 2;
    const gap = 0.035;
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 1.55, start + gap / 2, start + sweep - gap / 2, false);
    shape.absarc(0, 0, 0.78, start + sweep - gap, start + gap, true);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 1,
      bevelEnabled: false,
      curveSegments: 40,
    });
    geometry.rotateX(-Math.PI / 2);
    const mesh = kit.mesh(root, geometry, kit.material(color, 0.55));
    const middle = start + sweep / 2;
    start += sweep;
    return { mesh, height, middle };
  });

  return {
    root,
    camera: [0, 5.2, 5.9],
    target: [0, 0.3, 0],
    halfWidth: 2.2,
    update: (open, hover) => {
      root.rotation.y = lerp(-0.7, 0, stagger(open, 0, 1)) + hover * 0.3;
      segments.forEach(({ mesh, height, middle }, i) => {
        mesh.scale.y = lerp(0.1, height, stagger(open, i, segments.length));
        const out = hover * (i === 0 ? 0.16 : 0.03);
        mesh.position.set(Math.cos(middle) * out, 0, -Math.sin(middle) * out);
      });
    },
    dispose: kit.dispose,
  };
}

/** Draws a flat label onto a canvas texture. */
function labelTexture(
  kit: Kit,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = kit.track(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Milk, coffee and a metro card: the examples named in the Quick Add copy. */
function buildQuick(kit: Kit): FeatureModel {
  const root = new THREE.Group();
  const white = kit.material(0xfdfcf8, 0.6);
  const green = kit.material(0x1b6e4a, 0.55);

  // Milk carton
  const milk = new THREE.Group();
  const milkLabel = labelTexture(kit, 256, 384, (ctx) => {
    ctx.fillStyle = '#FDFCF8';
    ctx.fillRect(0, 0, 256, 384);
    ctx.fillStyle = '#1B6E4A';
    ctx.fillRect(0, 250, 256, 134);
    ctx.font = '700 72px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Milk', 128, 150);
  });
  const milkFace = kit.track(new THREE.MeshStandardMaterial({ map: milkLabel, roughness: 0.6 }));
  kit.mesh(milk, new THREE.BoxGeometry(0.95, 1.4, 0.95), [milkFace, milkFace, white, white, milkFace, milkFace], [0, 0.7, 0]);
  const gable = new THREE.Shape([
    new THREE.Vector2(-0.475, 0), new THREE.Vector2(0.475, 0), new THREE.Vector2(0.03, 0.42), new THREE.Vector2(-0.03, 0.42),
  ]);
  const roof = new THREE.ExtrudeGeometry(gable, { depth: 0.95, bevelEnabled: false });
  roof.translate(0, 0, -0.475);
  roof.rotateY(Math.PI / 2);
  kit.mesh(milk, roof, green, [0, 1.4, 0]);
  kit.mesh(milk, new THREE.BoxGeometry(0.95, 0.2, 0.07), white, [0, 1.9, 0]);

  // Coffee cup
  const coffee = new THREE.Group();
  const profile = (points: number[][]) => points.map(([x, y]) => new THREE.Vector2(x, y));
  kit.mesh(coffee, new THREE.LatheGeometry(profile([[0, 0], [0.4, 0], [0.42, 0.03], [0.57, 1.4], [0, 1.4]]), 48), white);
  kit.mesh(coffee, new THREE.LatheGeometry(profile([[0.466, 0.42], [0.482, 0.42], [0.545, 1.0], [0.53, 1.0]]), 48), kit.material(0xb98a5b, 0.9));
  kit.mesh(coffee, new THREE.LatheGeometry(profile([[0.57, 1.36], [0.62, 1.37], [0.62, 1.44], [0.55, 1.45], [0.53, 1.53], [0.5, 1.55], [0, 1.55]]), 48), green);

  // Metro card
  const card = new THREE.Group();
  const w = 1.5;
  const h = 0.95;
  const r = 0.11;
  const outline = new THREE.Shape();
  outline.moveTo(-w / 2 + r, -h / 2);
  outline.lineTo(w / 2 - r, -h / 2);
  outline.absarc(w / 2 - r, -h / 2 + r, r, -Math.PI / 2, 0, false);
  outline.lineTo(w / 2, h / 2 - r);
  outline.absarc(w / 2 - r, h / 2 - r, r, 0, Math.PI / 2, false);
  outline.lineTo(-w / 2 + r, h / 2);
  outline.absarc(-w / 2 + r, h / 2 - r, r, Math.PI / 2, Math.PI, false);
  outline.lineTo(-w / 2, -h / 2 + r);
  outline.absarc(-w / 2 + r, -h / 2 + r, r, Math.PI, Math.PI * 1.5, false);
  const cardGeometry = new THREE.ExtrudeGeometry(outline, { depth: 0.05, bevelEnabled: false, curveSegments: 10 });
  const cardUv = cardGeometry.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < cardUv.count; i++) {
    cardUv.setXY(i, cardUv.getX(i) / w + 0.5, cardUv.getY(i) / h + 0.5);
  }
  const cardLabel = labelTexture(kit, 600, 380, (ctx) => {
    ctx.fillStyle = '#E0A04A';
    ctx.fillRect(0, 0, 600, 380);
    ctx.fillStyle = '#15241C';
    ctx.fillRect(0, 268, 600, 40);
    ctx.font = '700 84px "Fraunces", Georgia, serif';
    ctx.fillText('Metro', 48, 128);
    ctx.fillStyle = '#FBF3DF';
    ctx.fillRect(452, 60, 96, 74);
  });
  kit.mesh(card, cardGeometry, [
    kit.track(new THREE.MeshStandardMaterial({ map: cardLabel, roughness: 0.45 })),
    kit.material(0xb97f33, 0.5),
  ]);

  milk.rotation.y = 0.42;
  root.add(milk, coffee, card);

  return {
    root,
    camera: [0, 2.7, 6.6],
    target: [0, 0.92, 0],
    halfWidth: 2.5,
    update: (open, hover) => {
      const drop = (index: number, x: number, z: number, object: THREE.Group, restY: number) => {
        const t = stagger(open, index, 3, 0.4);
        object.position.set(x, restY + (1 - t) * 1.3 + Math.sin(hover * Math.PI) * 0.12 * (index + 1), z);
        object.scale.setScalar(Math.max(0.001, t));
      };
      drop(0, -1.45, -0.1, milk, 0);
      drop(1, 0.05, 0.25, coffee, 0);
      drop(2, 1.5, 0.2, card, 0.5);
      card.rotation.set(-0.16, -0.3 - hover * 0.35, 0.05);
      milk.rotation.y = 0.42 + hover * 0.3;
    },
    dispose: kit.dispose,
  };
}

/** The bunny sitting on a stack of coins. */
async function buildBunny(kit: Kit): Promise<FeatureModel> {
  const root = new THREE.Group();
  const green = coinMaterials(kit, 'green');
  const bunny = await createBunny();
  const thickness = 0.24;

  for (let i = 0; i < 3; i++) {
    const coin = kit.mesh(root, createCoinGeometry(1.35, thickness * 0.94, 72), green, [
      Math.sin(i * 5.1) * 0.05, (i + 0.5) * thickness, Math.cos(i * 4.3) * 0.05,
    ]);
    coin.rotation.y = i * 0.7;
  }
  const leaning = kit.mesh(root, createCoinGeometry(0.72, 0.15, 64), green, [1.62, 0.7, 0.95]);
  leaning.rotation.set(Math.PI / 2 - 0.24, -0.35, 0, 'YXZ');

  root.add(bunny.group);

  return {
    root,
    camera: [0, 2.7, 9.1],
    target: [0.15, 1.82, 0],
    halfWidth: 2.4,
    update: (open, hover) => {
      const t = clamp(open * 1.15, 0, 1);
      const hop = Math.sin(t * Math.PI) * 0.75 + Math.sin(hover * Math.PI) * 0.25;
      bunny.group.position.y = thickness * 3 + hop;
      bunny.group.rotation.y = lerp(-1.1, -0.32, t) + hover * 0.3;
      bunny.setEarBend(Math.sin(t * Math.PI * 2) * 0.28);
    },
    dispose: () => {
      bunny.dispose();
      kit.dispose();
    },
  };
}

export async function buildFeatureModel(kind: FeatureSceneKind): Promise<FeatureModel> {
  const kit = createKit();
  switch (kind) {
    case 'split':
      return buildSplit(kit);
    case 'share':
      return buildShare(kit);
    case 'budget':
      return buildBudget(kit);
    case 'quick':
      return buildQuick(kit);
    case 'bunny':
      return buildBunny(kit);
  }
}
