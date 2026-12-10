import { equipmentEffect, gearGlowStrength } from '../../data/equipmentEffects';
import { armorModelFile, isFullSuit, itemModelFile } from '../../data/itemVisualAssets';
import { isFittedGauntlet } from '../../data/classIdentity';
import { WingRig } from './WingRig';
import { artisanWeapon } from '../../data/artisanEquipment';
import { buildArtisanWeapon } from './ArtisanWeapon';
import {
  AbstractMesh,
  AnimationGroup,
  AssetContainer,
  Color3,
  Color4,
  Material,
  Mesh,
  Node,
  ParticleSystem,
  PointLight,
  PBRMaterial,
  Quaternion,
  Scene,
  SceneLoader,
  Skeleton,
  StandardMaterial,
  Texture,
  TransformNode,
  Vector3,
  VertexBuffer,
  VertexData,
} from '@babylonjs/core';
import type { MuItem } from '../../types/game';
import { getAdminConfigSync } from '../../services/adminConfigService';

export interface GearSlotState {
  slot: string;
  equipped: boolean;
  file?: string;
  itemName?: string;
  meshes: AbstractMesh[];
  containers: AssetContainer[];
}

export interface FlyffActorLike {
  config: {
    id: string;
    classId: string;
    sex: 'male' | 'female';
    costume?: boolean;
  };
  root: TransformNode;
  outfit: {
    root: Node | null;
    meshes: AbstractMesh[];
    skeletons: Skeleton[];
    nodes: Node[];
  };
  body: {
    meshes: AbstractMesh[];
  };
  gear: Record<string, GearSlotState>;
  wingAnimations: AnimationGroup[];
  wingSocket: TransformNode | null;
  wingRig: WingRig | null;
  wingLight: PointLight | null;
  wingParticles: ParticleSystem | null;
  enhanceParticles: ParticleSystem[];
  wingScaleMultiplier: number;
  resetWingMode(): void;
  playWingAnimation(mode: 'stand' | 'walk'): void;
  detach(slot: string): void;
  equip(slot: string, enabled: boolean): void;
}

const ARMOR_SLOTS = ['torso', 'helmet', 'pants', 'hands', 'feet'] as const;
const MU_TO_FLYFF_SLOT: Record<string, string> = {
  armor: 'torso',
  helm: 'helmet',
  pants: 'pants',
  gloves: 'hands',
  boots: 'feet',
  weapon: 'weapon',
  shield: 'offhand',
  wings: 'wings',
};

const BODY_MESH_MAP: Record<string, string[]> = {
  torso: ['body_torso'],
  pants: ['body_legs'],
  hands: ['body_hands'],
  feet: ['body_feet'],
};

function resolveVagrantUrl(relPath: string): { rootUrl: string; fileName: string } {
  const full = new URL(relPath, new URL('./flyff-vagrant/', document.baseURI)).href;
  const idx = full.lastIndexOf('/');
  return {
    rootUrl: full.slice(0, idx + 1),
    fileName: full.slice(idx + 1),
  };
}

export function detectWingEvoTier(wingItem?: MuItem | null): 1 | 2 | 3 | 4 {
  if (!wingItem) return 1;
  const tier = getAdminConfigSync().items.wingCatalog.find((w:{name:string})=>w.name===wingItem.name)?.evoTier;
  if (tier===1 || tier===2 || tier===3 || tier===4) return tier;
  const name = `${wingItem.name || ''} ${wingItem.excellentOpt || ''}`.toLowerCase();
  if (/evo\s*4|eterna|emperor|maldita|curse|monarch|space time|storm|illusion|hurricane|\+13/.test(name)) {
    return 4;
  }
  if (/evo\s*3|profeta|dragon mu|darkness/.test(name)) {
    return 3;
  }
  if (/evo\s*2|lv\.?\s*2|celestiales|espíritu élfico|wings of dragon|wings of soul|wings of spirit|cape of lord|\+9/.test(name)) {
    return 2;
  }
  if (wingItem.enhanceLevel >= 12) return 4;
  if (wingItem.enhanceLevel >= 9) return 3;
  if (wingItem.enhanceLevel >= 6) return 2;
  return 1;
}

// Soul upgrades change span independently of the model's evolution family.
export function wingEffectStrength(level: number) {
  return level >= 13 ? 1 : level >= 11 ? .70 : level >= 6 ? .40 : .25;
}

export function wingSpanFactor(level: number): number {
  if (level <= 6) return 1;
  if (level <= 9) return 1 + (level - 6) * .1;
  return 1.3 + Math.min(4, level - 9) * .175;
}

function getEnhanceVisualSpec(enhanceLevel: number): {
  emissive: number;
  specular: number;
  sparkleRate: number;
  color: Color3;
} {
  const adminOpts = getAdminConfigSync()['item-options'];
  const tiers = Array.isArray(adminOpts?.glowByEnhanceLevel) ? adminOpts.glowByEnhanceLevel : [];
  for (const t of tiers) {
    if (enhanceLevel >= (t.minLevel ?? 0) && enhanceLevel <= (t.maxLevel ?? 15)) {
      return {
        emissive: Number(t.emissive ?? 0),
        specular: Number(t.specular ?? 0.2),
        sparkleRate: Number(t.sparkleRate ?? 0),
        color: Color3.FromHexString(t.color || '#fbbf24'),
      };
    }
  }
  if (enhanceLevel >= 12) return { emissive: 0.85, specular: 1.0, sparkleRate: 24, color: Color3.FromHexString('#a855f7') };
  if (enhanceLevel >= 9) return { emissive: 0.56, specular: 0.88, sparkleRate: 14, color: Color3.FromHexString('#fbbf24') };
  if (enhanceLevel >= 6) return { emissive: 0.34, specular: 0.68, sparkleRate: 7, color: Color3.FromHexString('#f59e0b') };
  if (enhanceLevel >= 3) return { emissive: 0.16, specular: 0.42, sparkleRate: 3, color: Color3.FromHexString('#38bdf8') };
  return { emissive: 0.02, specular: 0.15, sparkleRate: 0, color: Color3.FromHexString('#cbd5e1') };
}

// Babylon may duplicate texture objects when cloning a material. Only dispose
// those copies; the source material and other instances still use their textures.
export function cloneMeshMaterial(mesh: AbstractMesh, name: string): Material | null {
  const original = mesh.material;
  const clone = original?.clone(name);
  if (!original || !clone || clone === original) return null;
  const shared = new Set(original.getActiveTextures());
  const owned = new Set(clone.getActiveTextures().filter(texture => !shared.has(texture)));
  mesh.onDisposeObservable.addOnce(() => {
    clone.dispose(false, false);
    for (const texture of owned) texture.dispose();
  });
  return clone;
}

export function applyEnhanceGlow(mesh: AbstractMesh, enhanceLevel: number, color?: number, strength?: number, effect?: ReturnType<typeof equipmentEffect>): void {
  if ((enhanceLevel < 3 && color === undefined && strength === undefined) || !mesh.material) return;
  const spec = getEnhanceVisualSpec(enhanceLevel);
  const intensity = effect ? gearGlowStrength(enhanceLevel) : 0;
  const applyToMat = (mat: Material): Material => {
    const cloned = cloneMeshMaterial(mesh, `${mat.name}_enh_${enhanceLevel}_${mesh.uniqueId}`);
    if (!cloned) return mat;
    // Keep leather, steel and feathers distinct underneath the upgrade shimmer.
    const base = mat instanceof PBRMaterial ? mat.albedoColor : mat instanceof StandardMaterial ? mat.diffuseColor : Color3.White();
    const hue = effect?.color ?? color;
    const highlight = hue === undefined
      ? (enhanceLevel >= 13 ? Color3.Lerp(base, Color3.White(), .32) : spec.color)
      : Color3.FromInts((hue >> 16) & 255, (hue >> 8) & 255, hue & 255);
    if (color !== undefined) {
      const tint = Color3.FromHexString('#' + color.toString(16).padStart(6, '0'));
      if (cloned instanceof PBRMaterial) cloned.albedoColor = cloned.albedoColor.multiply(Color3.Lerp(Color3.White(), tint, effect ? .21 : .65));
      if (cloned instanceof StandardMaterial) cloned.diffuseColor = cloned.diffuseColor.multiply(Color3.Lerp(Color3.White(), tint, effect ? .21 : .65));
    }
    if ('emissiveColor' in cloned) {
      const material = cloned as StandardMaterial | PBRMaterial;
      const baseEmission = material.emissiveColor.clone();
      const amount = effect ? intensity * .38 : (strength ?? spec.emissive) * .24;
      material.emissiveColor = baseEmission.add(highlight.scale(amount));
      if (intensity > 0 && effect) {
        const scene = mesh.getScene();
        let phase = effect.phase;
        const shimmer = new Color3();
        const observer = scene.onBeforeRenderObservable.add(() => {
          phase = (phase + Math.min(100, scene.getEngine().getDeltaTime()) * .001 * effect.rate * 2 * Math.PI) % (2 * Math.PI);
          const wave = .5 + .5 * Math.sin(phase);
          const pulse = effect.pattern==='ray' ? wave**3 : effect.pattern==='crystal' ? wave**2 : wave;
          highlight.scaleToRef(amount * (.56 + .44 * pulse), shimmer);
          baseEmission.addToRef(shimmer, material.emissiveColor);
        });
        mesh.onDisposeObservable.addOnce(() => scene.onBeforeRenderObservable.remove(observer));
      }
    }
    if ('specularColor' in cloned) {
      (cloned as StandardMaterial).specularColor = highlight.scale(strength === undefined ? spec.specular * .6 : .035);
    }
    if (intensity > 0 && cloned instanceof PBRMaterial && !cloned.unlit) {
      // Grazing reflections leave the painted texture readable under direct light.
      cloned.sheen.isEnabled = true;
      cloned.sheen.color = highlight;
      cloned.sheen.intensity = intensity * .48;
      cloned.sheen.roughness = .42;
    }
    if (strength !== undefined && cloned instanceof PBRMaterial) {
      // Leave the model's source textures intact and keep highlights below the painted detail.
      cloned.metallic = 0;
      cloned.roughness = Math.max(.85, cloned.roughness ?? 0);
      cloned.emissiveIntensity *= .45;
    }
    return cloned;
  };
  mesh.material = applyToMat(mesh.material);
}

export function splitTorsoAndPantsMesh(
  sourceMesh: Mesh,
  scene: Scene,
  waistY = 0.85,
): { torso: Mesh | null; pants: Mesh | null } {
  const pos = sourceMesh.getVerticesData(VertexBuffer.PositionKind);
  const idx = sourceMesh.getIndices();
  if (!pos || !idx || idx.length < 3) {
    return { torso: null, pants: null };
  }

  const normals = sourceMesh.getVerticesData(VertexBuffer.NormalKind);
  const uvs = sourceMesh.getVerticesData(VertexBuffer.UVKind);
  const mIndices = sourceMesh.getVerticesData(VertexBuffer.MatricesIndicesKind);
  const mWeights = sourceMesh.getVerticesData(VertexBuffer.MatricesWeightsKind);

  const buildSubset = (name: string, pickUpper: boolean): Mesh | null => {
    const remap = new Map<number, number>();
    const outPos: number[] = [];
    const outNorm: number[] = [];
    const outUv: number[] = [];
    const outMatIdx: number[] = [];
    const outMatWt: number[] = [];
    const outIdx: number[] = [];

    const addVert = (orig: number): number => {
      const existing = remap.get(orig);
      if (existing !== undefined) return existing;
      const ni = remap.size;
      remap.set(orig, ni);
      outPos.push(pos[orig * 3], pos[orig * 3 + 1], pos[orig * 3 + 2]);
      if (normals) outNorm.push(normals[orig * 3], normals[orig * 3 + 1], normals[orig * 3 + 2]);
      if (uvs) outUv.push(uvs[orig * 2], uvs[orig * 2 + 1]);
      if (mIndices) {
        outMatIdx.push(
          mIndices[orig * 4],
          mIndices[orig * 4 + 1],
          mIndices[orig * 4 + 2],
          mIndices[orig * 4 + 3],
        );
      }
      if (mWeights) {
        outMatWt.push(
          mWeights[orig * 4],
          mWeights[orig * 4 + 1],
          mWeights[orig * 4 + 2],
          mWeights[orig * 4 + 3],
        );
      }
      return ni;
    };

    for (let i = 0; i + 2 < idx.length; i += 3) {
      const a = idx[i];
      const b = idx[i + 1];
      const c = idx[i + 2];
      const cy = (pos[a * 3 + 1] + pos[b * 3 + 1] + pos[c * 3 + 1]) / 3;
      const matches = pickUpper ? cy >= waistY : cy < waistY;
      if (!matches) continue;
      outIdx.push(addVert(a), addVert(b), addVert(c));
    }

    if (outIdx.length === 0) return null;

    const mesh = new Mesh(name, scene);
    const vdata = new VertexData();
    vdata.positions = new Float32Array(outPos);
    if (normals && outNorm.length === outPos.length) vdata.normals = new Float32Array(outNorm);
    if (uvs && outUv.length > 0) vdata.uvs = new Float32Array(outUv);
    vdata.indices = outIdx;
    vdata.applyToMesh(mesh, false);

    if (mIndices && outMatIdx.length > 0) {
      mesh.setVerticesData(VertexBuffer.MatricesIndicesKind, outMatIdx, false, 4);
    }
    if (mWeights && outMatWt.length > 0) {
      mesh.setVerticesData(VertexBuffer.MatricesWeightsKind, outMatWt, false, 4);
    }
    mesh.material = sourceMesh.material;
    mesh.skeleton = sourceMesh.skeleton;
    mesh.parent = sourceMesh.parent;
    mesh.position.copyFrom(sourceMesh.position);
    if (sourceMesh.rotationQuaternion) {
      mesh.rotationQuaternion = sourceMesh.rotationQuaternion.clone();
    } else {
      mesh.rotation.copyFrom(sourceMesh.rotation);
    }
    mesh.scaling.copyFrom(sourceMesh.scaling);
    mesh.isPickable = false;
    return mesh;
  };

  return {
    torso: buildSubset(`equip_torso_split_${Date.now()}`, true),
    pants: buildSubset(`equip_pants_split_${Date.now()}`, false),
  };
}

export class EquipmentAppearance {
  private scene: Scene;
  private reqCounter = 0;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  public async apply(actor: FlyffActorLike, equippedItems: MuItem[]): Promise<void> {
    const token = ++this.reqCounter;
    if (token !== this.reqCounter || this.scene.isDisposed || actor.root.isDisposed()) return;

    const sex = actor.config.sex || 'male';

    const slotItems = new Map<string, MuItem>();
    for (const item of equippedItems) {
      if (!item.isEquipped) continue;
      const flyffSlot = MU_TO_FLYFF_SLOT[item.slot];
      if (flyffSlot) {
        slotItems.set(flyffSlot, item);
      }
    }

    const fullSuit = isFullSuit(slotItems.get('torso'));
    const setFilesToLoad = new Map<string, { file: string; slots: string[]; maxEnhance: number }>();
    for (const slot of actor.config.costume ? [] : ARMOR_SLOTS) {
      const it = slotItems.get(slot);
      if (!it || (slot === 'pants' && fullSuit)) continue;
      const file = armorModelFile(it, sex);
      if (!file) continue;
      const existing = setFilesToLoad.get(file);
      if (existing) {
        existing.slots.push(slot);
        existing.maxEnhance = Math.max(existing.maxEnhance, it.enhanceLevel || 0);
      } else {
        setFilesToLoad.set(file, { file, slots: [slot], maxEnhance: it.enhanceLevel || 0 });
      }
    }

    const setContainers = new Map<string, AssetContainer>();
    const weaponItem = slotItems.get('weapon');
    const offhandItem = actor.config.classId==='DL' ? undefined : slotItems.get('offhand');
    const wingItem = slotItems.get('wings');

    const weaponFile = weaponItem && itemModelFile(weaponItem);
    const artisan = weaponFile ? undefined : artisanWeapon(weaponItem?.name);
    const offhandFile = offhandItem && itemModelFile(offhandItem);
    const wingFile = wingItem && itemModelFile(wingItem);

    const loadContainer = async (rel: string): Promise<AssetContainer | null> => {
      try {
        const { rootUrl, fileName } = resolveVagrantUrl(rel);
        return await SceneLoader.LoadAssetContainerAsync(rootUrl, fileName, this.scene);
      } catch {
        return null;
      }
    };

    const setLoadTasks = Array.from(setFilesToLoad.keys()).map(async (file) => {
      const container = await loadContainer(file);
      if (container) setContainers.set(file, container);
    });

    const pet = equippedItems.find(i=>i.isEquipped && i.slot==='pet');
    const jewels = equippedItems.filter(i=>i.isEquipped && ['pendant','ring1','ring2'].includes(i.slot));
    const jewelryLoad = Promise.all(jewels.map(i=>{
      const file = itemModelFile(i);
      return file ? loadContainer(file) : null;
    }));
    const [weaponContainer, offhandContainer, wingContainer, petContainer, jewelry] = await Promise.all([
      weaponFile ? loadContainer(weaponFile) : Promise.resolve(null),
      offhandFile ? loadContainer(offhandFile) : Promise.resolve(null),
      wingFile ? loadContainer(wingFile) : Promise.resolve(null),
      pet ? loadContainer(itemModelFile(pet) ?? 'monstruos/aibatt.glb') : null,
      jewelryLoad,
      ...setLoadTasks,
    ]);

    if (token !== this.reqCounter || this.scene.isDisposed || actor.root.isDisposed()) {
      for (const c of setContainers.values()) c.dispose();
      weaponContainer?.dispose();
      offhandContainer?.dispose();
      wingContainer?.dispose();
      petContainer?.dispose();
      jewelry.forEach(c=>c?.dispose());
      return;
    }

    this.clearDynamicGear(actor);

    const outfitRoot = actor.outfit.root;
    const outfitSkeleton = actor.outfit.skeletons[0] || null;
    const findNode = (name: string): Node | null =>
      actor.outfit.nodes.find((n) => n.name === name) || null;

    const headNode = findNode('Bip02 Head') || outfitRoot;
    const upgrade = (mesh: AbstractMesh, item?: MuItem) => {
      if (!item) return;
      const effect = equipmentEffect(item);
      applyEnhanceGlow(mesh, item.enhanceLevel, effect.finish, undefined, effect);
    };
    const rightSocket = findNode('socket_rightHand') || findNode('Bip02 R Hand') || outfitRoot;
    const shieldSocket = findNode('socket_shield') || findNode('socket_leftHand') || findNode('Bip02 L ForeArm') || outfitRoot;
    const leftSocket = findNode('socket_leftHand') || shieldSocket;
    const torso = findNode('Bip02 Spine1') || findNode('Bip02 Spine');
    const upperSpine = findNode('Bip02 Spine2') || torso;

    // Disable native equipment slots first (keep head/hair)
    for (const m of actor.outfit.meshes) {
      if (m.name === '__root__') continue;
      if (actor.config.costume || m.name.startsWith('equip_head_') || m.name.startsWith('equip_hair_')) {
        m.setEnabled(true);
        continue;
      }
      m.setEnabled(false);
    }

    // Install armor set meshes per requested slot
    for (const [file, info] of setFilesToLoad.entries()) {
      const container = setContainers.get(file);
      if (!container) continue;
      container.addAllToScene();

      const wantTorso = info.slots.includes('torso');
      const wantPants = info.slots.includes('pants');
      const wantHelmet = info.slots.includes('helmet');
      const wantHands = info.slots.includes('hands');
      const wantFeet = info.slots.includes('feet');

      for (const rawMesh of [...container.meshes]) {
        if (rawMesh.name === '__root__') continue;

        if (rawMesh.name.startsWith('equip_torso_')) {
          if ((wantTorso || wantPants) && rawMesh instanceof Mesh) {
            const { torso, pants } = wantTorso && fullSuit ? { torso: rawMesh, pants: null } : splitTorsoAndPantsMesh(rawMesh, this.scene, 0.85);
            if (torso && wantTorso) {
              torso.name = `equip_torso_set:${file}`;
              torso.parent = outfitRoot;
              torso.skeleton = outfitSkeleton;
              upgrade(torso, slotItems.get('torso'));
              torso.metadata = { ...(torso.metadata || {}), equipmentFile: file, dynamicGear: true, gearSlot: 'torso' };
              torso.setEnabled(true);
              actor.outfit.meshes.push(torso);
              actor.gear.torso.meshes.push(torso);
              actor.gear.torso.equipped = true;
              actor.gear.torso.file = file;
            } else {
              torso?.dispose(false, false);
            }
            if (pants && wantPants) {
              pants.name = `equip_pants_set:${file}`;
              pants.parent = outfitRoot;
              pants.skeleton = outfitSkeleton;
              upgrade(pants, slotItems.get('pants'));
              pants.metadata = { ...(pants.metadata || {}), equipmentFile: file, dynamicGear: true, gearSlot: 'pants' };
              pants.setEnabled(true);
              actor.outfit.meshes.push(pants);
              actor.gear.pants.meshes.push(pants);
              actor.gear.pants.equipped = true;
              actor.gear.pants.file = file;
            } else {
              pants?.dispose(false, false);
            }
          }
          if (!actor.gear.torso.meshes.includes(rawMesh)) {
            rawMesh.setEnabled(false);
            rawMesh.dispose(false, false);
          }
          continue;
        }

        let targetSlot: string | null = null;
        if (rawMesh.name.startsWith('equip_helmet_') && wantHelmet) targetSlot = 'helmet';
        else if (rawMesh.name.startsWith('equip_hands_') && wantHands) targetSlot = 'hands';
        else if (rawMesh.name.startsWith('equip_feet_') && wantFeet) targetSlot = 'feet';

        if (!targetSlot) {
          rawMesh.setEnabled(false);
          rawMesh.dispose(false, false);
          continue;
        }

        rawMesh.name = `equip_${targetSlot}_set:${file}`;
        if (targetSlot === 'helmet' && !rawMesh.skeleton) {
          rawMesh.parent = headNode;
          rawMesh.position.set(0, 0, 0);
          rawMesh.rotationQuaternion = null;
          rawMesh.rotation.set(0, 0, 0);
          rawMesh.scaling.set(1, 1, 1);
          rawMesh.skeleton = null;
        } else {
          // Weighted caps are authored in body space, just like the torso.
          rawMesh.parent = outfitRoot;
          rawMesh.skeleton = outfitSkeleton;
        }
        upgrade(rawMesh, slotItems.get(targetSlot));
        rawMesh.metadata = { ...(rawMesh.metadata || {}), equipmentFile: file, dynamicGear: true, gearSlot: targetSlot };
        rawMesh.isPickable = false;
        rawMesh.setEnabled(true);
        actor.outfit.meshes.push(rawMesh);
        actor.gear[targetSlot].meshes.push(rawMesh);
        actor.gear[targetSlot].equipped = true;
        actor.gear[targetSlot].file = file;
      }

      for (const slot of info.slots) {
        if (!actor.gear[slot].containers.includes(container)) {
          actor.gear[slot].containers.push(container);
        }
      }
      for (const m of [...container.meshes]) {
        if (m.name === '__root__') m.setEnabled(false);
      }
    }

    if (artisan && rightSocket) {
      const mesh = buildArtisanWeapon(this.scene, artisan);
      mesh.parent = artisan.classType === 'ELF' ? leftSocket : rightSocket;
      mesh.isPickable = false;
      const material = mesh.material;
      mesh.onDisposeObservable.addOnce(() => material?.dispose());
      mesh.metadata = { dynamicGear: true, gearSlot: 'weapon' };
      upgrade(mesh, weaponItem);
      actor.outfit.meshes.push(mesh);
      actor.gear.weapon.meshes.push(mesh);
      actor.gear.weapon.equipped = true;
      if (mesh.parent instanceof TransformNode && weaponItem) {
        this.attachItemSparkles(actor,mesh.parent,weaponItem.enhanceLevel,weaponItem);
      }
    }

    // Attach weapon cleanly with calibrated grip offset/angle so staves/swords/bows point forward-up and never pierce legs
    if (weaponContainer && weaponFile && isFittedGauntlet(weaponFile)) {
      const hand = findNode('Bip02 R Hand') ?? rightSocket;
      weaponContainer.addAllToScene();
      const root = weaponContainer.meshes[0];
      root.parent = hand;
      root.rotationQuaternion = null;
      root.rotation.set(0,0,0);
      root.scaling.setAll(1);
      const leftHand = findNode('Bip02 L Hand');
      const leftGlove = leftHand ? root.clone('gauntlet-left',leftHand,false) : null;
      if (leftGlove) {
        leftGlove.scaling.z = -1;
        leftGlove.metadata = {dynamicGear:true,gearSlot:'weapon'};
        actor.outfit.meshes.push(leftGlove);
      }
      const tag = `weapon:${weaponFile}`;
      for (const mesh of weaponContainer.meshes) {
        mesh.isPickable = false;
        if (mesh.getTotalVertices()) upgrade(mesh, weaponItem);
      }
      for (const mesh of leftGlove?.getChildMeshes() ?? []) {
        mesh.isPickable = false;
        if (mesh.getTotalVertices()) upgrade(mesh, weaponItem);
      }
      if (hand instanceof TransformNode && (weaponItem?.enhanceLevel ?? 0) >= 6) {
        this.attachItemSparkles(actor,hand,weaponItem!.enhanceLevel,weaponItem);
      }
      if (leftHand instanceof TransformNode && (weaponItem?.enhanceLevel ?? 0) >= 6) {
        this.attachItemSparkles(actor,leftHand,weaponItem!.enhanceLevel,weaponItem);
      }
      const meshes = leftGlove ? [...weaponContainer.meshes,leftGlove,...leftGlove.getChildMeshes()] : weaponContainer.meshes;
      Object.assign(actor.gear.weapon,{ file:tag, equipped:true, meshes, containers:[weaponContainer], itemName:weaponItem?.name });
    } else if (weaponContainer && weaponFile) {
      const container: AssetContainer = weaponContainer;
      container.addAllToScene();
      const tag = `weapon:${weaponFile}`;
      const enh = weaponItem?.enhanceLevel ?? 0;
      const isBow = /bow/i.test(weaponFile);
      // The source CHR already stores the grip transform in the hand socket.
      // Baked outfit weapons use the same socket with identity local transform.
      const weaponAlign = isBow ? leftSocket : rightSocket;

      let primaryMesh: AbstractMesh | null = null;
      for (const m of container.meshes) {
        if (m.name === '__root__') {
          m.setEnabled(false);
          continue;
        }
        m.name = `equip_weapon_${tag}`;
        m.parent = weaponAlign;
        m.position.set(0, 0, 0);
        m.rotationQuaternion = null;
        m.rotation.set(0, 0, 0);
        m.scaling.set(1, 1, 1);
        m.skeleton = null;
        upgrade(m, weaponItem);
        m.isPickable = false;
        m.metadata = { ...(m.metadata || {}), equipmentFile: tag, dynamicGear: true, gearSlot: 'weapon' };
        m.setEnabled(true);
        actor.outfit.meshes.push(m);
        actor.gear.weapon.meshes.push(m);
        if (!primaryMesh) primaryMesh = m;
      }

      if (primaryMesh && enh >= 6) {
        if (weaponAlign instanceof TransformNode) this.attachItemSparkles(actor, weaponAlign, enh, weaponItem);
      }

      actor.gear.weapon.equipped = true;
      actor.gear.weapon.file = tag;
      actor.gear.weapon.containers.push(container);
    } else if (weaponItem && !weaponFile) {
      for (const m of actor.outfit.meshes) {
        if (m.name.startsWith('equip_weapon_')) {
          m.setEnabled(true);
          actor.gear.weapon.meshes.push(m);
        }
      }
      actor.gear.weapon.equipped = true;
    }

    // Attach offhand shield or offhand weapon
    if (offhandContainer && offhandFile) {
      const container: AssetContainer = offhandContainer;
      container.addAllToScene();
      const tag = `offhand:${offhandFile}`;
      const isLeftWeapon = /Izq|Espada|Daga/i.test(offhandItem?.name || '');
      const targetSocket = isLeftWeapon ? leftSocket : shieldSocket;
      for (const m of container.meshes) {
        if (m.name === '__root__') {
          m.setEnabled(false);
          continue;
        }
        m.name = `equip_offhand_${tag}`;
        m.parent = targetSocket;
        m.position.set(0, 0, 0);
        m.rotationQuaternion = null;
        m.rotation.set(0, 0, 0);
        m.scaling.set(1, 1, 1);
        m.skeleton = null;
        upgrade(m, offhandItem);
        m.isPickable = false;
        m.metadata = { ...(m.metadata || {}), equipmentFile: tag, dynamicGear: true, gearSlot: 'offhand' };
        m.setEnabled(true);
        actor.outfit.meshes.push(m);
        actor.gear.offhand.meshes.push(m);
      }
      actor.gear.offhand.equipped = true;
      actor.gear.offhand.file = tag;
      actor.gear.offhand.containers.push(container);
    }

    // Attach wings calibrated flush to upper back with skeleton animations, Evo 1-4 scale, PointLight & aura
    if (wingContainer && wingFile && upperSpine instanceof TransformNode && torso instanceof TransformNode) {
      const container: AssetContainer = wingContainer;
      container.addAllToScene();
      const tag = `wings:${wingFile}`;
      const evoTier = detectWingEvoTier(wingItem);
      const evoFactor = wingSpanFactor(wingItem?.enhanceLevel ?? 0);
      actor.wingScaleMultiplier = evoFactor;

      // Support large bone counts on OpenMU wings (up to 76 bones) safely across WebGL GPUs
      for (const sk of container.skeletons) {
        if (sk.bones.length > 28) {
          sk.useTextureToStoreBoneMatrices = true;
        }
      }

      const wingSocket = new TransformNode('wing_spine_mount', this.scene);
      wingSocket.parent = actor.root;
      wingSocket.rotationQuaternion = Quaternion.Identity();
      actor.wingSocket = wingSocket;
      const baseName = wingFile.split('/').pop() || wingFile;
      actor.wingRig = new WingRig(actor.root, wingSocket, upperSpine, torso);
      // Each imported family has a different pivot. Fit the geometry at its
      // inner feather roots; never interpret the item's floor origin as a socket.
      const wingBackAnchor = new TransformNode('wing_back_anchor', this.scene);
      wingBackAnchor.parent = wingSocket;
      const wingAlign = new TransformNode('wing_align',this.scene);
      wingAlign.parent = wingBackAnchor;
      for (const node of container.rootNodes) {
        if (node instanceof TransformNode) node.parent = wingAlign;
      }

      // The standalone mount clips animate their carrier's translation too.
      // The character spine supplies that translation; keep the wing rotations.
      for (const group of container.animationGroups) {
        for (const track of [...group.targetedAnimations]) {
          if (track.animation.targetProperty === 'position' && /^bone_?f$/i.test(track.target.name))
            group.removeTargetedAnimation(track.animation);
        }
      }
      const samples: Vector3[] = [];
      const inverse = wingAlign.computeWorldMatrix(true).clone().invert();
      for (const mesh of container.meshes) {
        if (!mesh.getTotalVertices()) continue;
        mesh.skeleton?.prepare(true);
        const positions = mesh.getPositionData(true);
        if (!positions) continue;
        const local = mesh.computeWorldMatrix(true).multiply(inverse);
        for (let i=0;i<positions.length;i+=3)
          samples.push(Vector3.TransformCoordinates(Vector3.FromArray(positions,i),local));
      }
      if (samples.length) {
        samples.sort((a,b)=>Math.abs(a.x)-Math.abs(b.x));
        const roots = samples.slice(0, Math.max(1,Math.ceil(samples.length*.05)));
        // In game coordinates +Z faces forward. Use the front-facing
        // part of the inner roots: the carrier may sit behind or below them.
        roots.sort((a,b)=>b.z-a.z);
        const contact = roots.slice(0, Math.max(1, Math.ceil(roots.length * .2)));
        const pivot = contact.reduce((sum,v)=>sum.addInPlace(v),Vector3.Zero()).scaleInPlace(1/contact.length);
        pivot.x = 0;
        const halfSpan = Math.max(.1,Math.abs(samples[samples.length-1].x));
        const fit = 1.03/halfSpan;
        wingAlign.position.copyFrom(pivot).scaleInPlace(-1);
        // Spread the original model at its roots. The extra depth keeps the
        // feather layers readable when seen from above or during a bank.
        wingBackAnchor.scaling.set(fit * 1.44 * evoFactor, fit * .80 * evoFactor, fit * .88 * evoFactor);
        // Broad feather wings lie flat in the item file. Raise the tips
        // outward from the centre seam without rotating the actor's spine.
        wingBackAnchor.rotation.x = baseName.includes('feather') ? -.30 : -.12;
      }

      for (const m of container.meshes) {
        if (m.name === '__root__') continue;
        if (!m.skeleton && m instanceof Mesh) actor.wingRig.addUnskinned(m);
        m.name = `equip_wings_${tag}`;
        m.isPickable = false;
        if (m.material) {
          m.material.backFaceCulling = false;
          const texture = m.material instanceof PBRMaterial ? m.material.albedoTexture :
            m.material instanceof StandardMaterial ? m.material.diffuseTexture : null;
          // Keep the original feather texture sharp at oblique viewing angles.
          if (texture) texture.anisotropicFilteringLevel = Math.max(4, texture.anisotropicFilteringLevel);
        }
        applyEnhanceGlow(m, wingItem?.enhanceLevel ?? evoTier * 3, undefined, .32 * wingEffectStrength(wingItem?.enhanceLevel ?? 0));
        m.metadata = { ...(m.metadata || {}), equipmentFile: tag, dynamicGear: true, gearSlot: 'wings', evoTier };
        m.setEnabled(true);
        actor.outfit.meshes.push(m);
        actor.gear.wings.meshes.push(m);
      }

      actor.wingRig.addSkinned(container.transformNodes, wingBackAnchor);
      actor.wingAnimations = [...container.animationGroups];
      actor.resetWingMode();
      actor.gear.wings.equipped = true;
      actor.gear.wings.file = tag;
      actor.gear.wings.itemName = wingItem?.name;
      actor.gear.wings.containers.push(container);
      actor.wingRig.update(0, false);
      actor.playWingAnimation('stand');

      this.attachWingEffects(actor, wingSocket, evoTier, wingItem?.enhanceLevel ?? 0);
    } else {
      wingContainer?.dispose();
    }

    if (petContainer && pet) {
      petContainer.addAllToScene();
      const root = petContainer.meshes[0];
      root.parent = actor.root;
      root.position.set(.85,.65,-.55);
      const bounds=root.getHierarchyBoundingVectors(true);
      root.scaling.scaleInPlace(.8/Math.max(.01,bounds.max.y-bounds.min.y,bounds.max.x-bounds.min.x,bounds.max.z-bounds.min.z));
      for (const mesh of petContainer.meshes) {
        mesh.isPickable = false;
        if (mesh.getTotalVertices()) applyEnhanceGlow(mesh,pet.enhanceLevel);
      }
      (petContainer.animationGroups.find(a=>/^(stand|idle|fly)$/i.test(a.name)) ?? petContainer.animationGroups[0])?.start(true,.82);
      Object.assign(actor.gear.pet,{equipped:true, meshes:petContainer.meshes, containers:[petContainer],itemName:pet.name});
      if ((pet.durability ?? 100)>0) this.attachItemSparkles(actor,root,Math.max(9,pet.enhanceLevel));
    }
    jewelry.forEach((container, index)=>{
      if (!container) return;
      const item=jewels[index];
      const anchor=item.slot==='pendant' ? upperSpine : item.slot==='ring1' ? rightSocket : leftSocket;
      const root=container.meshes[0];
      if (!(anchor instanceof TransformNode) || !root) {container.dispose();return;}
      container.addAllToScene();
      const {min,max}=root.getHierarchyBoundingVectors(true);
      const span=Math.max(.001,max.x-min.x,max.y-min.y,max.z-min.z);
      root.scaling.scaleInPlace((item.slot==='pendant'?.18:.045)/span);
      root.parent=anchor;
      if(item.slot==='pendant') root.position.z=.12;
      for(const mesh of container.meshes) {
        mesh.isPickable=false;
        if(mesh.getTotalVertices()) upgrade(mesh, item);
      }
      Object.assign(actor.gear[item.slot],{equipped:true,containers:[container],meshes:container.meshes,itemName:item.name});
    });
    const attachGlints = (item: MuItem | undefined, ...anchors: (Node | null)[]) => {
      if (!item || !gearGlowStrength(item.enhanceLevel)) return;
      for (const node of anchors) if (node instanceof TransformNode) {
        this.attachItemSparkles(actor,node,item.enhanceLevel,item,anchors.length);
      }
    };
    if (actor.gear.offhand.equipped) attachGlints(offhandItem, actor.gear.offhand.meshes[0]?.parent ?? shieldSocket);
    for (const [slot,anchors] of [
      ['helmet',[headNode]], ['torso',[upperSpine]], ['pants',[findNode('Bip02 Pelvis')]],
      ['hands',[findNode('Bip02 R Hand'),findNode('Bip02 L Hand')]],
      ['feet',[findNode('Bip02 R Foot'),findNode('Bip02 L Foot')]],
    ] as const) {
      if (actor.gear[slot]?.equipped) attachGlints(slotItems.get(slot),...anchors);
    }
    for (const item of jewels) {
      if (actor.gear[item.slot]?.equipped) {
        attachGlints(item, item.slot==='pendant' ? upperSpine : item.slot==='ring1' ? rightSocket : leftSocket);
      }
    }

    // Synchronize underlying body meshes
    for (const [slot, bodyPrefixes] of Object.entries(BODY_MESH_MAP)) {
      const showBody = !actor.gear[slot]?.equipped && !(slot === 'pants' && fullSuit && actor.gear.torso.equipped);
      for (const bm of actor.body.meshes) {
        if (bodyPrefixes.some((p) => bm.name.startsWith(p))) {
          bm.setEnabled(showBody);
        }
      }
    }
  }

  private attachWingEffects(actor: FlyffActorLike, wingSocket: TransformNode, evoTier: 1 | 2 | 3 | 4, level: number): void {
    const glow = wingEffectStrength(level);
    const adminOpts = getAdminConfigSync()['item-options'];
    const tierColors: Record<1 | 2 | 3 | 4, Color3> = {
      1: Color3.FromHexString('#7dd3fc'),
      2: Color3.FromHexString('#34d399'),
      3: Color3.FromHexString('#fbbf24'),
      4: Color3.FromHexString('#c084fc'),
    };
    const wing = getAdminConfigSync().items.wingCatalog.find((w:{name:string})=>w.name===actor.gear.wings.itemName);
    const col = wing ? Color3.FromHexString(wing.glowColor) : tierColors[evoTier];

    if (adminOpts?.wingLightEnabled !== false) {
      try {
        const light = new PointLight(`wing_light_${Date.now()}`, new Vector3(0, 0.2, -0.35), this.scene);
        light.parent = wingSocket;
        light.diffuse = col;
        light.specular = col;
        light.intensity = 0.15 * glow;
        light.range = 3 + evoTier * .5;
        light.includedOnlyMeshes = [...actor.gear.wings.meshes];
        actor.wingLight = light;
      } catch {
        // ignore in headless
      }
    }

    if (adminOpts?.wingAuraParticlesEnabled !== false) {
      try {
        const ps = new ParticleSystem(`wing_aura_${Date.now()}`, 28 + evoTier * 14, this.scene);
        const tex = new Texture('./flyff-vagrant/'+(wing?.auraTexture ?? 'efectos/texturas/sfx_genlight01-1.png'), this.scene, false, true);
        tex.hasAlpha = true;
        ps.particleTexture = tex;
        ps.emitter = wingSocket as unknown as AbstractMesh;
        const emitHalfSpan = .93 * actor.wingScaleMultiplier;
        ps.minEmitBox = new Vector3(-emitHalfSpan, -.15, -.35);
        ps.maxEmitBox = new Vector3(emitHalfSpan, .48, .12);
        ps.color1 = new Color4(col.r, col.g, col.b, 0.43);
        ps.color2 = new Color4(col.r, col.g, col.b, 0.26);
        ps.colorDead = new Color4(col.r, col.g, col.b, 0);
        ps.minSize = 0.035;
        ps.maxSize = .082 + evoTier * .012;
        ps.minLifeTime = 0.45;
        ps.maxLifeTime = 1.1;
        ps.emitRate = 24;
        ps.blendMode = ParticleSystem.BLENDMODE_ADD;
        ps.gravity = new Vector3(0, 0.35, 0);
        ps.emitRate *= glow;
        ps.start();
        actor.wingParticles = ps;
      } catch {
        // ignore in headless
      }
    }
  }

  private attachItemSparkles(actor: FlyffActorLike, node: TransformNode, enhanceLevel: number, item?: MuItem, anchors = 1): void {
    const spec = getEnhanceVisualSpec(enhanceLevel);
    const effect = item && equipmentEffect(item);
    const intensity = effect ? gearGlowStrength(enhanceLevel) : 0;
    if (effect ? intensity === 0 : spec.sparkleRate <= 0) return;
    const hue = effect?.color;
    const color = hue === undefined ? (enhanceLevel >= 13 ? Color3.FromHexString('#d6e4ed') : spec.color)
      : Color3.FromInts((hue >> 16) & 255, (hue >> 8) & 255, hue & 255);
    let ps: ParticleSystem | undefined;
    try {
      ps = new ParticleSystem(`item_shine_${item?.slot ?? "pet"}_${node.uniqueId}`, 12, this.scene);
      const opts = getAdminConfigSync()['item-options'];
      const tex = new Texture('./flyff-vagrant/'+(effect?.texture ?? opts.itemSparkleTexture), this.scene, false, true);
      tex.hasAlpha = true;
      ps.particleTexture = tex;
      ps.emitter = node as unknown as AbstractMesh;
      ps.minEmitBox = new Vector3(-.18,-.1,-.11);
      ps.maxEmitBox = new Vector3(.21,.26,.11);
      const lit = Color3.Lerp(color,Color3.White(),.26);
      const opacity = effect ? .58 + intensity * .32 : .56;
      ps.color1 = new Color4(lit.r, lit.g, lit.b, opacity);
      ps.color2 = new Color4(color.r, color.g, color.b, opacity*.55);
      ps.colorDead = new Color4(color.r, color.g, color.b, 0);
      const size = effect ? .066 + intensity * .09 : .063;
      ps.minSize = size * .5;
      ps.maxSize = size;
      ps.minAngularSpeed = -.8;
      ps.maxAngularSpeed = .8;
      ps.gravity.y = enhanceLevel >= 13 ? (effect?.drift ?? .22) : 0;
      ps.minLifeTime = 0.35;
      ps.maxLifeTime = 0.75;
      ps.emitRate = effect ? (3 + 7 * intensity) / Math.sqrt(anchors) : Math.min(9,spec.sparkleRate*.34);
      ps.direction1.set(-.12,.06,-.06);
      ps.direction2.set(.12,effect?.drift ?? .25,.06);
      ps.blendMode = ParticleSystem.BLENDMODE_ADD;
      ps.start();
      actor.enhanceParticles.push(ps);
    } catch {
      ps?.dispose();
    }
  }

  public clearDynamicGear(actor: FlyffActorLike): void {
    try {
      actor.wingLight?.dispose();
    } catch {
      // ignore
    }
    actor.wingLight = null;

    try {
      actor.wingParticles?.stop();
      actor.wingParticles?.dispose();
    } catch {
      // ignore
    }
    actor.wingParticles = null;

    for (const ps of actor.enhanceParticles) {
      try {
        ps.stop();
        ps.dispose();
      } catch {
        // ignore
      }
    }
    actor.enhanceParticles = [];
    actor.wingAnimations = [];
    actor.resetWingMode();

    try {
      actor.wingSocket?.dispose();
    } catch {
      // ignore
    }
    actor.wingSocket = null;
    actor.wingRig = null;

    const keptMeshes: AbstractMesh[] = [];
    for (const m of actor.outfit.meshes) {
      if (m.metadata?.dynamicGear) {
        try {
          m.setEnabled(false);
          m.dispose(false, false);
        } catch {
          // ignore
        }
      } else {
        keptMeshes.push(m);
      }
    }
    actor.outfit.meshes = keptMeshes;

    const disposedContainers = new Set<AssetContainer>();
    for (const slot of Object.keys(actor.gear)) {
      const state = actor.gear[slot];
      for (const c of state.containers) {
        if (!disposedContainers.has(c)) {
          disposedContainers.add(c);
          try {
            c.dispose();
          } catch {
            // ignore
          }
        }
      }
      state.equipped = false;
      state.file = undefined;
      state.itemName = undefined;
      state.meshes = [];
      state.containers = [];
    }
  }
}
