import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';
import { WingClipFrame, type WingClipName } from './WingClip';

const up = Vector3.UpReadOnly, down = Vector3.DownReadOnly;
type Joint = { name: string; parent: number; node: TransformNode; neutral: Matrix; world: Matrix; original: Quaternion };

export class ReferenceFlightPose {
  readonly frame = new WingClipFrame();
  private readonly joints: Joint[] = [];
  private readonly hips?: TransformNode;
  private readonly hipsScale: number;
  private originalHeight?: number;
  private readonly relative = Matrix.Identity();
  private readonly inverse = Matrix.Identity();
  private readonly delta = Matrix.Identity();
  private readonly q = Quaternion.Identity();
  private readonly axis = Vector3.Zero();

  constructor(nodes: TransformNode[], private readonly actor: TransformNode) {
    const inverse = actor.computeWorldMatrix(true).clone().invert();
    const find = (name: string) => nodes.find(node => node.name === 'Bip02' + (name ? ' ' + name : ''));
    this.hips = find('');
    this.hipsScale = (this.hips?.position.y ?? .855) / .855;

    const add = (name: string, bone: string, parent: number, direction?: {child: string; axis: Vector3}) => {
      const node = find(bone);
      if (!node?.rotationQuaternion) return parent;
      const neutral = node.computeWorldMatrix(true).multiply(inverse);
      if (direction) {
        const child = find(direction.child);
        if (child) {
          const from = child.computeWorldMatrix(true).getTranslation().subtract(node.getWorldMatrix().getTranslation());
          Vector3.TransformNormalToRef(from, inverse, from);
          Quaternion.FromUnitVectorsToRef(from.normalize(), direction.axis, this.q);
          this.q.toRotationMatrix(this.delta);
          neutral.multiplyToRef(this.delta, neutral);
        }
      }
      neutral.setTranslationFromFloats(0,0,0);
      this.joints.push({name, parent, node, neutral, world: Matrix.Identity(), original: Quaternion.Identity()});
      return this.joints.length - 1;
    };

    const hips = add('hips', 'Pelvis', -1);
    const spine = add('spine', 'Spine', hips, {child:'Spine1',axis:up});
    const chest = add('chest', 'Spine1', spine, {child:'Spine2',axis:up});
    const neck = add('neck', 'Neck', chest, {child:'Head',axis:up});
    add('head', 'Head', neck);
    for (const side of ['L','R']) {
      const clavicle = find(side + ' Clavicle');
      const arm = find(side + ' UpperArm');
      const x = clavicle && arm ? Vector3.TransformNormal(arm.computeWorldMatrix(true).getTranslation().subtract(clavicle.computeWorldMatrix(true).getTranslation()), inverse).x : 0;
      // glTF's root may mirror model X: assign demo side by its physical position.
      const demoSide = x < 0 ? 'L' : 'R';
      const sh = add('shoulder_'+demoSide, side+' Clavicle', chest, {child:side+' UpperArm',axis:new Vector3(x < 0 ? -1 : 1, -.36, 0).normalize()});
      const upper = add('arm_'+demoSide, side+' UpperArm', sh, {child:side+' ForeArm',axis:down});
      const fore = add('forearm_'+demoSide, side+' ForeArm', upper, {child:side+' Hand',axis:down});
      add('hand_'+demoSide, side+' Hand', fore);
      const thigh = add('leg_'+demoSide, side+' Thigh', hips, {child:side+' Calf',axis:down});
      const calf = add('shin_'+demoSide, side+' Calf', thigh, {child:side+' Foot',axis:down});
      add('foot_'+demoSide, side+' Foot', calf);
    }
  }

  restore() {
    if (this.originalHeight === undefined) return;
    if (this.hips) this.hips.position.y = this.originalHeight;
    for (const j of this.joints) j.node.rotationQuaternion!.copyFrom(j.original);
    this.originalHeight = undefined;
  }

  apply(name: WingClipName, time: number) {
    this.frame.set(name, time);
    this.originalHeight = this.hips?.position.y ?? 0;
    if (this.hips) this.hips.position.y += (this.frame.height('hips') - .855) * this.hipsScale + this.frame.visualLift(name);
    const actor = this.actor.computeWorldMatrix(true);
    for (const {name, parent, node, neutral, world, original} of this.joints) {
      this.frame.rotation(name, this.q);
      this.q.toRotationMatrix(world);
      if (parent >= 0) world.multiplyToRef(this.joints[parent].world, world);
      // Transform the posed neutral basis back into the actual parent space.
      // Matrices preserve the reflection of the Babylon glTF import.
      original.copyFrom(node.rotationQuaternion!);
      (node.parent as TransformNode).computeWorldMatrix(true).invertToRef(this.inverse);
      neutral.multiplyToRef(world, this.relative);
      this.relative.multiplyToRef(actor, this.relative);
      this.relative.multiplyToRef(this.inverse, this.relative);
      this.relative.decompose(this.axis, node.rotationQuaternion!, undefined, node, false);
      node.computeWorldMatrix(true);
    }
  }
}
