import { Matrix, Mesh, Quaternion, TransformNode, Vector3, VertexBuffer } from '@babylonjs/core';
import type { WingClipFrame } from './WingClip';

const SEGMENTS = [[.72, '_tip'], [.38, '_mid']] as const;

function wingTrack(name: string) {
  const chain = /^Bone_?F?([LR])0([1-3])$/i.exec(name);
  if (chain) return ['', '_mid', '_tip'][Number(chain[2]) - 1];
  const feather = /^Bone(04|08|09|11|12|13|15|16)(?:\(mirrored\))?$/i.exec(name);
  if (!feather) return;
  return ({'04':'','08':'_mid','09':'_tip','11':'','12':'_mid','13':'_tip','15':'_lower','16':'_tip'})[feather[1]];
}

// Keep the position at the upper spine and take orientation from the torso.
// Converting to actor coordinates avoids inheriting bone scale and glTF axis flips.
export class WingRig {
  private actorInverse = Matrix.Identity();
  private lower = Vector3.Zero();
  private axis = Vector3.Zero();
  private offset = Vector3.Zero();
  private readonly back = new Vector3(0, 0, -0.11);
  private readonly skinned: {node: TransformNode; track: string; base: Matrix; basis: Matrix; inverse: Matrix; saved: Quaternion}[] = [];
  private readonly identity = Quaternion.Identity();
  private readonly rotation = Quaternion.Identity();
  private readonly matrix = Matrix.Identity();
  private readonly scale = Vector3.One();
  private readonly vertex = Vector3.Zero();
  private readonly segment = Vector3.Zero();
  private readonly wingRotation = new Map<string, Quaternion>();
  private overridden = false;
  private readonly flex: { mesh: Mesh; rest: Float32Array; animated: Float32Array; width: number }[] = [];

  private readonly actor: TransformNode;
  private readonly mount: TransformNode;
  private readonly upper: TransformNode;
  private readonly torso: TransformNode;
  private readonly fittedBack: boolean;

  constructor(actor: TransformNode, mount: TransformNode, upper: TransformNode, torso: TransformNode, fittedBack = false) {
    this.actor = actor;
    this.mount = mount;
    this.upper = upper;
    this.torso = torso;
    this.fittedBack = fittedBack;
  }

  addSkinned(nodes: TransformNode[], anchor: TransformNode) {
    const toAnchor = anchor.computeWorldMatrix(true).clone().invert();
    for (const node of nodes) {
      const suffix = wingTrack(node.name);
      if (suffix === undefined || !node.rotationQuaternion) continue;
      const basis = node.computeWorldMatrix(true).multiply(toAnchor);
      const child = node.getChildren().find(n => n instanceof TransformNode && wingTrack(n.name) !== undefined) as TransformNode | undefined;
      const x = child ? child.computeWorldMatrix(true).multiply(toAnchor).getTranslation().x : basis.getTranslation().x;
      basis.setTranslationFromFloats(0,0,0);
      const base = Matrix.FromQuaternionToRef(node.rotationQuaternion, Matrix.Identity());
      this.skinned.push({node, track:'wing_' + (x < 0 ? 'L' : 'R') + suffix,
        base, basis, inverse:basis.clone().invert(), saved:Quaternion.Identity()});
    }
  }

  restore() {
    if (!this.overridden) return;
    for (const {node, saved} of this.skinned) node.rotationQuaternion!.copyFrom(saved);
    this.overridden = false;
  }

  addUnskinned(mesh: Mesh): void {
    const data = mesh.getVerticesData(VertexBuffer.PositionKind);
    if (!data?.length) return;
    const rest = Float32Array.from(data);
    let width = 0;
    for (let i = 0; i < rest.length; i += 3) width = Math.max(width, Math.abs(rest[i]));
    if (width > 0.01) {
      mesh.setVerticesData(VertexBuffer.PositionKind, rest.slice(), true);
      this.flex.push({ mesh, rest, animated: rest.slice(), width });
    }
  }

  update(phase: number, flying: boolean, frame?: WingClipFrame): void {
    this.actor.computeWorldMatrix(true).invertToRef(this.actorInverse);
    Vector3.TransformCoordinatesToRef(this.torso.computeWorldMatrix(true).getTranslation(), this.actorInverse, this.lower);
    Vector3.TransformCoordinatesToRef(this.upper.computeWorldMatrix(true).getTranslation(), this.actorInverse, this.mount.position);
    // Spine axes differ across imported rigs. Follow the anatomical direction
    // instead of treating the attack pose at equip time as the bind pose.
    this.mount.position.subtractToRef(this.lower,this.axis);
    const limit = (angle:number)=>Math.max(-.46,Math.min(.46,angle));
    Quaternion.RotationYawPitchRollToRef(0,limit(Math.atan2(this.axis.z, Math.max(.01,this.axis.y))),
      -limit(Math.atan2(this.axis.x, Math.max(.01,this.axis.y))),this.mount.rotationQuaternion!);
    this.back.applyRotationQuaternionToRef(this.mount.rotationQuaternion!, this.offset);
    if(this.fittedBack) {
      // Seat the carrier between the shoulder blades, below the upper spine.
      this.mount.position.copyFrom(this.lower).addInPlace(this.axis.scaleInPlace(.38));
      this.offset.y-=.12;
      this.offset.z-=.10;
    }
    this.mount.position.addInPlace(this.offset);
    if (frame) {
      for (const {node, track, base, basis, inverse, saved} of this.skinned) {
        saved.copyFrom(node.rotationQuaternion!);
        frame.rotation(track, this.rotation);
        this.rotation.toRotationMatrix(this.matrix);
        basis.multiplyToRef(this.matrix, this.matrix);
        this.matrix.multiplyToRef(inverse, this.matrix);
        this.matrix.multiplyToRef(base, this.matrix);
        this.matrix.decompose(this.scale, node.rotationQuaternion!);
      }
      this.overridden = true;
      if (this.flex.length) for (const side of ['L','R']) for (const segment of ['', '_mid', '_tip', '_lower']) {
        const track = 'wing_' + side + segment;
        const q = this.wingRotation.get(track) ?? Quaternion.Identity();
        frame.rotation(track, q);
        this.wingRotation.set(track, q);
      }
    }
    const flap = Math.sin(phase * Math.PI * 2) * (flying ? 0.62 : 0.16);
    for (const { mesh, rest, animated, width } of this.flex) {
      for (let i = 0; i < rest.length; i += 3) {
        const x = rest[i];
        if (frame) {
          const side = x < 0 ? 'wing_L' : 'wing_R';
          const distance = Math.abs(x) / width;
          this.vertex.set(x, rest[i + 1], rest[i + 2]);
          const sign = x < 0 ? -1 : 1;
          // Unrigged meshes bend continuously across the same wing segments.
          for (const [pivot, track] of SEGMENTS) {
            const weight = Math.min(1, Math.max(0, (distance - pivot) * 7));
            if (weight <= 0) continue;
            this.segment.set(sign * width * pivot,0,0);
            Quaternion.SlerpToRef(this.identity, this.wingRotation.get(side + track)!, weight, this.rotation);
            this.vertex.subtractInPlace(this.segment).applyRotationQuaternionInPlace(this.rotation).addInPlace(this.segment);
          }
          const lowerWeight = Math.min(1, Math.max(0, (-rest[i + 1] / width - .1) * 6));
          Quaternion.SlerpToRef(this.identity, this.wingRotation.get(side + '_lower')!, lowerWeight, this.rotation);
          this.vertex.applyRotationQuaternionInPlace(this.rotation);
          this.vertex.applyRotationQuaternionInPlace(this.wingRotation.get(side)!);
          animated[i] = this.vertex.x; animated[i+1] = this.vertex.y; animated[i+2] = this.vertex.z;
          continue;
        }
        animated[i+2] = rest[i+2];
        const t = Math.max(0, (Math.abs(x) / width - 0.16) / 0.84);
        const angle = flap * t;
        animated[i] = x * Math.cos(angle);
        animated[i + 1] = rest[i + 1] + Math.abs(x) * Math.sin(angle);
      }
      mesh.updateVerticesData(VertexBuffer.PositionKind, animated);
    }
  }
}

// A strong downstroke gives lift; gravity takes over near the top of each cycle.
export function flightHeight(phase: number): number {
  const p = Math.min(1, Math.max(0, phase));
  return 1.35 - Math.cos(2 * Math.PI * p);
}
