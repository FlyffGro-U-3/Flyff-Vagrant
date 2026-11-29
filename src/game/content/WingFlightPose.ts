import { Matrix, Quaternion, TransformNode, Vector3 } from '@babylonjs/core';

export type WingPose = 'wing-hover' | 'wing-glide' | 'wing-land';

// Imported biped limb chains extend along local +X. Aim that axis in actor
// coordinates so mirrored rigs keep their own twist, bone lengths and sockets.
export class WingFlightPose {
  private readonly joints: { node: TransformNode; limb: string; side: number; base: Quaternion }[];
  private readonly target = Vector3.Zero();
  private readonly inverse = Matrix.Identity();
  private readonly delta = Quaternion.Identity();
  private applied = false;

  constructor(nodes: TransformNode[], private readonly actor: TransformNode) {
    const inverseActor = actor.computeWorldMatrix(true).clone().invert();
    this.joints = ['Spine1','UpperArm','ForeArm','Thigh','Calf','Foot'].flatMap(limb =>
      (limb === 'Spine1' ? [0] : [-1,1]).flatMap(side => {
        const node = nodes.find(n => n.name === 'Bip02 ' + (side < 0 ? 'L ' : side > 0 ? 'R ' : '') + limb);
        if (!node?.rotationQuaternion) return [];
        const position = Vector3.TransformCoordinates(node.computeWorldMatrix(true).getTranslation(), inverseActor);
        return [{node, limb, side:Math.sign(position.x) || side, base:Quaternion.Identity()}];
      }));
  }

  restore() {
    if (this.applied) for (const j of this.joints) j.node.rotationQuaternion!.copyFrom(j.base);
    this.applied = false;
  }

  apply(mode: WingPose, phase: number) {
    const beat = Math.sin(2*Math.PI*phase);
    const glide = mode === 'wing-glide', landing = mode === 'wing-land';
    const world = this.actor.computeWorldMatrix(true);
    for (const {node, limb, side, base} of this.joints) {
      const v = this.target;
      if (limb === 'Spine1') v.set(0, 1, glide ? .60 : .08);
      else if (limb === 'UpperArm') v.set(side * (glide ? .94 : .62), -.68 + .11*beat, -.20);
      else if (limb === 'ForeArm') v.set(side * .42, -.80, glide ? -.32 : .12);
      else if (limb === 'Thigh') v.set(side*.13, -1, landing ? .20 : glide ? -.58 : -.12);
      else if (limb === 'Calf') v.set(side*.05, -1, (landing ? -.43 : -.24) + .06*beat);
      else v.set(0, landing ? -.1 : -.65, .8);
      Vector3.TransformNormalToRef(v, world, v);
      node.computeWorldMatrix(true).invertToRef(this.inverse);
      Vector3.TransformNormalToRef(v, this.inverse, v);
      v.normalize();
      Quaternion.FromUnitVectorsToRef(Vector3.RightReadOnly, v, this.delta);
      base.copyFrom(node.rotationQuaternion!);
      base.multiplyToRef(this.delta, node.rotationQuaternion!);
    }
    this.applied = true;
  }
}
