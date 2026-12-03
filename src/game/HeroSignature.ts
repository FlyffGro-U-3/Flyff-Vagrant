import {Color3, Mesh, MeshBuilder, Observer, Scene, StandardMaterial, TransformNode, Vector3} from '@babylonjs/core';
import type { HeroClass } from '../types/game';
import type { MonsterElement } from '../data/bestiary';
import type { SupportKind } from '../data/skillSupport';

const profile = {
  DK:[.95,.10,3], DW:[.65,.085,8], ELF:[.38,.055,4], DL:[.70,.14,5], MG:[.82,.085,6],
} as const;
const supportTint: Record<SupportKind,string> = {heal:'#79fcb3',guard:'#f7d68a',haste:'#9cf6ff',attack:'#ff9676',magic:'#ddbbff'};

function arrow(scene: Scene, length: number) {
  const shaft = MeshBuilder.CreateCylinder('arrow-shaft',{height:length,diameter:.036,tessellation:6},scene);
  shaft.rotation.x=Math.PI/2;
  const head = MeshBuilder.CreateCylinder('arrowhead',{height:.24,diameterTop:0,diameterBottom:.18,tessellation:4},scene);
  head.rotation.x=Math.PI/2;
  head.position.z=length/2+.10;
  const fletch = MeshBuilder.CreateCylinder('arrow-fletching',{height:.21,diameterTop:.04,diameterBottom:.16,tessellation:4},scene);
  fletch.rotation.x=Math.PI/2;
  fletch.position.z=-length/2+.10;
  return Mesh.MergeMeshes([shaft,head,fletch],true)!;
}

export function playHeroSignature(scene: Scene, parent: TransformNode, from:Vector3, to:Vector3,
  cls:HeroClass, slot:number, color:string, ranged:boolean, support?:SupportKind, element:MonsterElement='light') {
  const root = new TransformNode('hero-sigil-'+cls+'-'+slot,scene);
  root.parent = parent;
  const [width,stroke,sides] = profile[cls];
  const variant = slot % 4;
  const tint = Color3.FromHexString(support ? supportTint[support] : color);
  const material = new StandardMaterial(root.name+'-light',scene);
  material.disableLighting=true;
  material.emissiveColor=tint;
  material.backFaceCulling=false;
  material.disableDepthWrite=true;
  const isArrow = !support && ranged && cls==='ELF';
  const isOrb = !support && ranged && cls==='DW';
  const isFist = !support && cls==='DL';
  const shape = support ? MeshBuilder.CreateTorus('mana',{diameter:support==='guard'?1.9:1.25,thickness:.048,tessellation:24},scene) :
    isArrow ? arrow(scene,.86+variant*.14) :
    isOrb ? MeshBuilder.CreateSphere('psychic-orb',{diameter:.48+variant*.08,segments:10},scene) :
    isFist ? MeshBuilder.CreateTorus('knuckle-shockwave',{diameter:.72+variant*.16,thickness:.10,tessellation:20},scene) :
    ranged ? MeshBuilder.CreatePolyhedron('elemental-projectile',{type:(sides+variant)%5,size:width},scene) :
      MeshBuilder.CreateTube('sweep',{path:Array.from({length:10},(_,j)=>{
        const a = (j/9-.5)*(2.0+.34*variant);
        return new Vector3(Math.sin(a)*width,.30*Math.sin(a*(1+variant*.25)),Math.cos(a)*width);
      }),radius:stroke,tessellation:5},scene);
  shape.parent=root;
  shape.material=material;
  shape.isPickable=false;
  const halo = MeshBuilder.CreateTorus(support ? 'mana-halo' : 'impact-ring', {
    diameter:support ? 1.75 : 1.4, thickness:element==='stone'?.09:.042, tessellation:24,
  },scene);
  halo.parent=root;halo.material=material;halo.isPickable=false;
  const shards = support || ranged ? Array.from({length:support ? 3 : 2},(_,i)=>{
    const mesh=MeshBuilder.CreatePolyhedron('sigil-bead',{type:element==='frost'?1:0,size:.11+i*.03},scene);
    mesh.parent=root;mesh.material=material;mesh.isPickable=false;
    return mesh;
  }) : [];
  const delta=to.subtract(from);
  const heading=Math.atan2(delta.x,delta.z);
  const travel=Math.min(.68,Math.max(.22,delta.length()/29));
  let elapsed=0;
  root.position.copyFrom(ranged ? from : to);
  let observer:Observer<Scene> | null = null;
  observer=scene.onBeforeRenderObservable.add(()=>{
    elapsed+=Math.min(.10,scene.getEngine().getDeltaTime()/1000);
    const t=elapsed/(support ? 1.15 : ranged ? travel+.23 : .52);
    if (t>=1) {root.dispose();return;}
    material.alpha=(1-t)*.82+.14;
    if (ranged) {
      const phase=Math.min(1,elapsed/travel);
      Vector3.LerpToRef(from,to,phase,root.position);
      root.position.y+=Math.sin(Math.PI*phase)*(.12+variant*.15);
      const pitch = -Math.atan2(delta.y,Math.hypot(delta.x,delta.z));
      shape.scaling.set(isOrb?1.2:.58,isOrb?1.2:.58,isArrow?1.15:isOrb?1.2:1.35);
      shape.rotation.set(pitch,heading,isArrow?0:elapsed*(8+variant*2));
      const burst=Math.min(1,Math.max(0,(elapsed-travel)/.23));
      halo.setEnabled(burst>0);
      halo.position.y=-.18;
      halo.scaling.setAll(.24+burst*1.35);
      shape.setEnabled(burst<.65);
      shards.forEach((m,i)=>{
        const tail=burst>0 ? burst*(i===0?1:-1)*.8 : -.28*(i+1);
        m.position.set(Math.sin(heading)*tail,(i%2===0?.14:-.1)+burst*.15,Math.cos(heading)*tail);
        m.scaling.setAll(1.4-.5*t);
      });
    } else if (support) {
      shape.scaling.setAll(.7+t*1.12);
      shape.position.y=.06+t*(support==='haste'?1.25:.65);
      if (support==='guard') shape.rotation.z=Math.PI/2;
      halo.rotation.z=support==='guard'?Math.PI/2:0;
      halo.rotation.y=support==='guard'?elapsed*2:0;
      halo.position.y=-.56+t*(support==='heal'?.45:.14);
      halo.scaling.setAll(.62+t*1.4);
      shards.forEach((m,i)=>{
        const a=elapsed*3.6+i*Math.PI*2/3;
        m.position.set(Math.cos(a)*.64,-.46+t*1.42,Math.sin(a)*.64);
      });
    } else if (isFist) {
      // Expand a compression ring transverse to the punch and move it forward.
      shape.rotation.set(Math.PI/2,heading,0);
      shape.position.set(Math.sin(heading)*t*.95,0,Math.cos(heading)*t*.95);
      shape.scaling.setAll(.4+t*1.4);
      halo.scaling.setAll(.23+t*.81);
      halo.position.y=-.55;
    } else {
      shape.rotation.y=heading+(t-.5)*(1.4+variant*.2);
      shape.scaling.setAll(.65+t*.8);
      halo.scaling.setAll(.35+t*.85);
      halo.position.y=-.60;
      halo.rotation.x=.13*Math.sin(t*Math.PI);
    }
  });
  root.onDisposeObservable.addOnce(()=>{scene.onBeforeRenderObservable.remove(observer);material.dispose();});
  return root;
}
