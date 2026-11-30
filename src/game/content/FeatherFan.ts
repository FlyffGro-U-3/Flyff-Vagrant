import { Color3, Mesh, Quaternion, StandardMaterial, Texture, TransformNode, VertexBuffer, VertexData } from '@babylonjs/core';
import type { WingClipFrame } from './WingClip';

// Overlapping feather vanes and raised quills share one draw call.
export function createFeatherFan(parent: TransformNode, file: string, span: number, glow: number) {
  const scene = parent.getScene();
  const profile = /feather02/.test(file) ? { dark: '#715432', light: '#d9b879', lift: .84, sweep: .16, length: .98 }
    : /prophet01/.test(file) ? { dark: '#704342', light: '#d6a199', lift: 1.05, sweep: .08, length: 1.02 }
    : /prophet/.test(file) ? { dark: '#3e374e', light: '#a69ab7', lift: 1.17, sweep: .20, length: 1.08 }
    : /angel02/.test(file) ? { dark: '#4d6678', light: '#c4d7dc', lift: .93, sweep: .07, length: 1 }
    : { dark: '#777583', light: '#e0d8cb', lift: 1.05, sweep: .04, length: 1.04 };
  const shadow = Color3.FromHexString(profile.dark), tip = Color3.FromHexString(profile.light);
  const material = new StandardMaterial('wing-vane',scene);
  material.diffuseTexture = new Texture('./flyff-vagrant/equipo/feather-barbs.svg',scene);
  material.diffuseTexture.anisotropicFilteringLevel = 4;
  material.specularColor.set(.012,.012,.012);
  material.emissiveColor = tip.scale(.021*glow);
  material.backFaceCulling = false;
  material.twoSidedLighting = true;
  material.maxSimultaneousLights = 2;
  const mesh = new Mesh('wing-feather-fan',scene);
  mesh.parent=parent; mesh.isPickable=false;
  mesh.onDisposeObservable.addOnce(()=>material.dispose(false,true));
  mesh.material=material;
  mesh.scaling.set(span,1,1);
  const positions:number[]=[], colors:number[]=[], uvs:number[]=[], indices:number[]=[];
  const feathers:{start:number;end:number;side:number;x:number;z:number;lag:number}[]=[];
  const ribs=6, across=5;
  for (const side of [-1,1]) for (let row=0;row<3;row++) {
    const count = [10,8,6][row];
    for (let i=0;i<count;i++) {
      const p=i/(count-1);
      const x=.14+1.28*p-row*.075, y=.08+profile.lift*p*(.30+p*.40)+row*.04;
      const z=-.19 + row*.10 - p*.13;
      const variation = 1 + .045*Math.sin(i*2.4+row);
      const length = variation*profile.length*(row===0 ? .46+p*.71 : row===1 ? .31+p*.40 : .19+p*.26);
      const direction = -1.55 + p*(1.72+profile.sweep) + row*.07;
      const width = row===0 ? .093+p*.027 : .094;
      const start=positions.length/3;
      for (let j=0;j<=ribs;j++) for (let k=0;k<across;k++) {
        const t=j/ribs, u=k/(across-1)*2-1;
        const outline = .006 + Math.sin(Math.PI*(.05+.95*t))**.62*(1-.46*t);
        const w = width*outline*u*(u<0?.77:1);
        const bend=(.08 + .04*p)*t*t;
        const px=x+Math.cos(direction)*length*t-Math.sin(direction)*w;
        const py=y+Math.sin(direction)*length*t+Math.cos(direction)*w-bend;
        const ridge=outline*(u===0 ? .023 : .009*(1-Math.abs(u)));
        positions.push(side*px,py,z+ridge-.12*t*t);
        uvs.push((u+1)/2,t);
        const shade=.25+.54*t+(.13-.10*Math.abs(u))*outline + .048*Math.sin(i*1.71) + row*.025;
        const color=Color3.Lerp(shadow,tip,shade);
        colors.push(color.r,color.g,color.b,1);
        if (j<ribs && k<across-1) {
          const v=start+j*across+k;
          if(side===1) indices.push(v,v+across,v+1,v+1,v+across,v+across+1);
          else indices.push(v,v+1,v+across,v+1,v+across+1,v+across);
        }
      }
      feathers.push({start,end:positions.length/3,side,x:side*x,z,lag:p*.95+row*.23});
    }
  }
  const normals:number[]=[];
  VertexData.ComputeNormals(positions,indices,normals);
  const data=new VertexData();
  data.positions=positions; data.indices=indices; data.normals=normals; data.colors=colors; data.uvs=uvs;
  data.applyToMesh(mesh,true);
  const moved=Float32Array.from(positions), lit=Float32Array.from(normals);
  const authored=Quaternion.Identity();
  function pose(phase:number,flying:boolean,frame?:WingClipFrame) {
    const t=phase*Math.PI*2;
    for (const side of [-1,1]) {
      if(frame) frame.rotation(side<0?'wing_L':'wing_R',authored);
      else authored.set(0,0,0,1);
      const flap=Math.sin(t)*(flying ? .33 : .075)+Math.max(-.20,Math.min(.20,authored.y*.55))*side;
      const cs=Math.cos(flap), sn=Math.sin(flap)*side;
      for (const {start,end,x,z,lag,side:wing} of feathers) {
        if(wing!==side) continue;
        const pulse=Math.sin(t-lag);
        const flex=pulse*(flying?.19:.064);
        const angle=flap*side+flex*side;
        const c=Math.cos(angle), s=Math.sin(angle);
        const pivotX=cs*x-sn*z, pivotZ=sn*x+cs*z;
        for(let k=start*3;k<end*3;k+=3) {
          const dx=positions[k]-x, dz=positions[k+2]-z;
          moved[k]=pivotX+c*dx-s*dz;
          moved[k+1]=positions[k+1]+pulse*.038*dx*dx;
          moved[k+2]=pivotZ+s*dx+c*dz;
          lit[k]=c*normals[k]-s*normals[k+2];
          lit[k+2]=s*normals[k]+c*normals[k+2];
        }
      }
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind,moved);
    mesh.updateVerticesData(VertexBuffer.NormalKind,lit);
  }
  return {mesh,pose};
}
