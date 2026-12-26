import * as THREE from 'three';

/** Spline units per world unit. The bunny is about 3 world units tall with its ears. */
const UNIT = 100;
/** Height, in world units, where the ears start to bend. */
const EAR_BASE = 1.92;

let geometryPromise: Promise<THREE.BufferGeometry> | null = null;

/** Loads the mesh baked by scripts/buildBunnyMesh.mjs. The result is shared by every bunny. */
function loadBunnyGeometry(): Promise<THREE.BufferGeometry> {
  geometryPromise ??= fetch(`${import.meta.env.BASE_URL}models/bunny.bin`)
    .then((response) => {
      if (!response.ok) throw new Error(`Bunny model failed to load (${response.status})`);
      return response.arrayBuffer();
    })
    .then((buffer) => {
      const [vertexCount, indexCount] = new Uint32Array(buffer, 0, 2);
      const packed = new Int16Array(buffer, 8, vertexCount * 3);
      const positions = Float32Array.from(packed, (v) => v / (100 * UNIT));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(
        new THREE.BufferAttribute(new Uint16Array(buffer, 8 + vertexCount * 6, indexCount), 1)
      );
      geometry.computeVertexNormals();
      return geometry;
    })
    .catch((error: unknown) => {
      geometryPromise = null;
      throw error;
    });
  return geometryPromise;
}

export interface Bunny {
  group: THREE.Group;
  /** Positive values trail the ears backwards, negative values throw them forwards. */
  setEarBend: (amount: number) => void;
  /** 0 is open, 1 is closed. */
  setBlink: (amount: number) => void;
  dispose: () => void;
}

export async function createBunny(): Promise<Bunny> {
  const bodyGeometry = await loadBunnyGeometry();
  const group = new THREE.Group();
  const earBend = { value: 0 };
  const disposables: { dispose: () => void }[] = [];

  /** The ears are part of the body mesh, so they bend in the vertex shader. */
  const bendWithEars = (material: THREE.Material, offsetY: number) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uEarBend = earBend;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uEarBend;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          float earReach = max(0.0, position.y + ${offsetY.toFixed(3)} - ${EAR_BASE.toFixed(3)});
          transformed.z -= uEarBend * earReach * earReach;
          transformed.y -= abs(uEarBend) * earReach * earReach * 0.35;`
        );
    };
    material.customProgramCacheKey = () => `bunny-ears-${offsetY}`;
  };

  const fur = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.82, metalness: 0 });
  bendWithEars(fur, 0);
  disposables.push(fur);
  const body = new THREE.Mesh(bodyGeometry, fur);
  body.castShadow = true;
  group.add(body);

  const addFeature = (
    color: number,
    size: [number, number, number],
    position: [number, number, number],
    rotation: [number, number] = [0, 0],
    roughness = 0.35
  ) => {
    // Baked into the geometry so the ear shader sees the same coordinates as the body
    const geometry = new THREE.SphereGeometry(0.5, 20, 16);
    geometry.scale(size[0] / UNIT, size[1] / UNIT, size[2] / UNIT);
    geometry.rotateZ(THREE.MathUtils.degToRad(rotation[1]));
    geometry.rotateX(THREE.MathUtils.degToRad(rotation[0]));
    const material = new THREE.MeshStandardMaterial({ color, roughness });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0] / UNIT, position[1] / UNIT, position[2] / UNIT);
    group.add(mesh);
    disposables.push(geometry, material);
    return { mesh, material };
  };

  const eyes = [-33, 33].map((x) => addFeature(0x15241c, [17, 20, 12], [x, 160, 67.5]).mesh);
  addFeature(0xc98f86, [14, 9, 9], [0, 149, 93]);
  for (const side of [-1, 1]) {
    const ear = addFeature(0xf0d5cc, [17, 88, 8], [side * 26.5, 238, 27], [-10, side * -9], 0.8);
    bendWithEars(ear.material, 2.38);
  }

  return {
    group,
    setEarBend: (amount) => {
      earBend.value = amount;
    },
    setBlink: (amount) => {
      eyes.forEach((eye) => eye.scale.setY(1 - amount * 0.9));
    },
    dispose: () => disposables.forEach((item) => item.dispose()),
  };
}

export const BUNNY_HEIGHT = 3;
