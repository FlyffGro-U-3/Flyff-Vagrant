import { Color3, Mesh, Scene, ShaderMaterial, Texture, VertexData } from '@babylonjs/core';

export interface WaterCell {
  x: number;
  z: number;
  height: number;
  size: number;
  textureId: number;
  depth?: number;
  offshore?: boolean;
}

// Flyff v15 uses the low two bits of byWaterTexture for the patch type.
export function isWaterCell(cell: WaterCell): boolean {
  return Number.isFinite(cell.height) && cell.height >= 0 && (cell.offshore === true || (cell.textureId & 3) === 2);
}

export const SEA_LEVEL = 24;
export const SEA_GRID = 8;

export function oceanCells(size: number): WaterCell[] {
  const edge = 1300;
  // Continue the sea past the last tile to the camera horizon.
  const rect = (x: number, z: number, width: number, depth: number): WaterCell =>
    ({ x, z, size: width, depth, height: SEA_LEVEL, textureId: 2, offshore: true });
  return [
    rect(size / 2, -edge / 2, size + edge * 2, edge),
    rect(size / 2, size + edge / 2, size + edge * 2, edge),
    rect(-edge / 2, size / 2, edge, size),
    rect(size + edge / 2, size / 2, edge, size),
  ];
}

/** Flood from the world boundary so enclosed valleys never turn into ocean. */
export function buildCoastalSea(size: number, heightAt: (x: number,z: number) => number,
  hasNativeWater: (x: number,z: number) => boolean) {
  const width = Math.round(size / SEA_GRID);
  const state = new Uint8Array(width * width);
  const queue = new Int32Array(state.length);
  let head = 0, tail = 0;
  for (let z=0;z<width;z++) for (let x=0;x<width;x++) {
    const l=x*SEA_GRID, t=z*SEA_GRID;
    if (!hasNativeWater(l+SEA_GRID/2,t+SEA_GRID/2) &&
      Math.min(heightAt(l,t),heightAt(l+SEA_GRID,t),heightAt(l,t+SEA_GRID),heightAt(l+SEA_GRID,t+SEA_GRID)) < SEA_LEVEL) {
      state[z*width+x] = 1;
    }
  }
  const connect = (i: number) => { if (state[i] === 1) { state[i]=2; queue[tail++]=i; } };
  for (let i=0;i<width;i++) {
    connect(i); connect((width-1)*width+i);
    connect(i*width); connect(i*width+width-1);
  }
  while (head<tail) {
    const i=queue[head++], x=i%width;
    if (x>0) connect(i-1);
    if (x<width-1) connect(i+1);
    connect(i-width); connect(i+width);
  }
  const contains = (x: number,z: number) => x>=0 && z>=0 && x<size && z<size &&
    state[Math.floor(z/SEA_GRID)*width+Math.floor(x/SEA_GRID)]===2;
  const cells = oceanCells(size);
  for (let z=0;z<width;z++) {
    for (let x=0;x<width;) {
      if (state[z*width+x]!==2) { x++; continue; }
      const start=x;
      while (x<width && state[z*width+x]===2) x++;
      cells.push({ x:(start+x)*SEA_GRID/2, z:(z+.5)*SEA_GRID, size:(x-start)*SEA_GRID,
        depth:SEA_GRID, height:SEA_LEVEL, textureId:2, offshore:true });
    }
  }
  return { cells, contains };
}

const vertexSource = `
  precision highp float;
  attribute vec3 position;
  attribute vec2 uv;
  uniform mat4 world;
  uniform mat4 worldViewProjection;
  varying vec3 surface;
  varying float waterKind;
  void main() {
    waterKind = uv.x;
    surface = (world * vec4(position, 1.0)).xyz;
    gl_Position = worldViewProjection * vec4(position, 1.0);
  }
`;
const fragmentSource = `
  precision highp float;
  uniform float time;
  uniform vec3 eye;
  uniform vec3 sky;
  uniform sampler2D ripples;
  varying vec3 surface;
  varying float waterKind;
  void main() {
    // Sample in world coordinates: waves continue across tile and cell edges.
    vec2 p = surface.xz;
    vec2 k1 = vec2(.55, .36);
    vec2 k2 = vec2(-.82, 1.09);
    vec2 k3 = vec2(.26, -1.75);
    float a = dot(p, k1) + time * 1.4;
    float b = dot(p, k2) - time * 1.8;
    float c = dot(p, k3) + time * 2.2;
    vec2 slope = k1 * .14 * cos(a) + k2 * .053 * cos(b) + k3 * .032 * cos(c);
    vec3 n = normalize(vec3(-slope.x, 1.0, -slope.y));
    vec3 viewDir = normalize(eye - surface);
    vec3 reflection = reflect(-viewDir, n);
    float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 4.0);
    float glint = pow(max(dot(reflection, normalize(vec3(.35, .74, .55))), 0.0), 48.0);
    vec3 horizon = mix(vec3(.30, .57, .74), sky, .48);
    vec3 reflectedSky = mix(horizon, mix(vec3(.18, .46, .70), sky, .45), max(reflection.y, 0.0));
    // Move the bundled ripple texture in two directions across the original shoreline.
    float ripple = texture2D(ripples,p*.12 + vec2(time*.018,-time*.014)).g
      - texture2D(ripples,p*.19 + vec2(-time*.012,time*.019)).g;
    vec3 water = mix(vec3(.025, .24, .30), vec3(.055, .38, .43), .5 + .22 * sin(a + b) + .15 * sin(c));
    water = mix(water, water * vec3(1.23, 1.0, .72), step(.5,waterKind)*(1.0-step(1.5,waterKind)));
    if (waterKind > 1.5) {
      float swell = sin(dot(p,vec2(.15,.12))-time*.85);
      float ridges = smoothstep(.82,.98,swell*.74 + sin(b*.8+c*.3)*.24);
      water = mix(water * vec3(.62,1.05,1.32),vec3(.55,.78,.84),ridges*.57);
    }
    vec3 color = mix(water, reflectedSky, .30 + fresnel * .64) + vec3(1.0, .89, .66) * glint * .65;
    color *= 1.0 + ripple * .24;
    float fog = smoothstep(180.0, 820.0, length(eye - surface));
    gl_FragColor = vec4(mix(color, mix(horizon,sky,.55), fog*.78), 1.0);
  }
`;

export function createWaterMaterial(scene: Scene): ShaderMaterial {
  const mat = new ShaderMaterial('flyff-vagrant_water_mat', scene, { vertexSource, fragmentSource }, {
    attributes: ['position', 'uv'],
    uniforms: ['world', 'worldViewProjection', 'eye', 'sky', 'time'],
    samplers: ['ripples'],
  });
  mat.backFaceCulling = false;
  const ripple = new Texture('./flyff-vagrant/efectos/texturas/water.png', scene);
  mat.setTexture('ripples', ripple);
  mat.onDisposeObservable.addOnce(() => ripple.dispose());
  return mat;
}

export function updateWaterMaterial(mat: ShaderMaterial, scene: Scene, time: number): void {
  const camera = scene.activeCamera;
  if (camera) mat.setVector3('eye', camera.globalPosition);
  mat.setColor3('sky', new Color3(scene.clearColor.r, scene.clearColor.g, scene.clearColor.b));
  mat.setFloat('time', time);
}

export function waterGeometry(cells: WaterCell[]): VertexData {
  const positions: number[] = [];
  const indices: number[] = [];
  const uv: number[] = [];
  const seen = new Set<string>();
  for (const cell of cells) {
    const { x, z, height, size, depth = size } = cell;
    if (!isWaterCell(cell) || ![x, z, size, depth].every(Number.isFinite) || size <= 0 || depth <= 0) continue;
    const key = `${x}:${z}:${height}:${size}:${depth}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const r = size / 2;
    const d = depth / 2;
    const y = height;
    const i = positions.length / 3;
    positions.push(x - r, y, z - d, x - r, y, z + d, x + r, y, z + d, x + r, y, z - d);
    const tint = cell.offshore ? 2 : 1;
    uv.push(tint, 0, tint, 0, tint, 0, tint, 0);
    indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  const geometry = new VertexData();
  geometry.positions = positions;
  geometry.indices = indices;
  geometry.uvs = uv;
  return geometry;
}

export function createWaterMesh(name: string, scene: Scene, cells: WaterCell[]): Mesh | null {
  const data = waterGeometry(cells);
  if (!data.indices?.length) return null;
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.isPickable = false;
  return mesh;
}
