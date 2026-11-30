import { Color3, Mesh, Quaternion, StandardMaterial, Texture, TransformNode, VertexBuffer, VertexData } from '@babylonjs/core';
import type { WingClipFrame } from './WingClip';

// Rounded vanes on both sides of each quill. All feathers share one draw call.
export function createFeatherFan(parent: TransformNode, file: string, span: number, glow: number) {
  const scene = parent.getScene();
  const amber = /feather02/.test(file), rose = /prophet01/.test(file), violet = /prophet/.test(file) && !rose;
  const palette = amber ? ['#734323','#ffdb89'] : rose ? ['#63203b','#ffb2a7'] : violet ?
    ['#44325d','#c5b0e9'] : /angel02/.test(file) ? ['#426283','#ccecff'] : ['#58647e','#f1e6d9'];
  const shadow = Color3.FromHexString(palette[0]), tip = Color3.FromHexString(palette[1]);
  const material = new StandardMaterial('wing-vane',scene);
  material.diffuseTexture = new Texture('./flyff-vagrant/equipo/feather-barbs.svg',scene);
  material.diffuseTexture.anisotropicFilteringLevel = 4;
  material.specularColor.set(.11,.10,.12);
  material.specularPower = 36;
  material.emissiveColor = tip.scale(.055*glow);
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
  const ribs=7, across=5;
  for (const side of [-1,1]) for (let row=0;row<3;row++) {
    const count = [10,8,6][row];
    for (let i=0;i<count;i++) {
      const p=i/(count-1);
      const x=.18 + 1.2*p, y=.07 + p*(.51+p*.29) + row*.025, z=-.13+row*.065-p*.09;
      const length = (row===0 ? .44 + p*.59 : row===1 ? .28+p*.28 : .18+p*.18);
      const direction = (-1.67 + p*1.89) + row*.07;
      const width = row===0 ? .105+p*.035 : .105;
      const start=positions.length/3;
      for (let j=0;j<=ribs;j++) for (let k=0;k<across;k++) {
        const t=j/ribs, u=k/(across-1)*2-1;
        const outline = .025 + .975 * Math.sin(Math.PI*(.08+.92*t))**.73;
        const w = width*outline*u*(u<0?.77:1);
        const bend=.11*t*t;
        const px=x+Math.cos(direction)*length*t-Math.sin(direction)*w;
        const py=y+Math.sin(direction)*length*t+Math.cos(direction)*w-bend;
        const ridge=.057*outline*(1-Math.abs(u));
        positions.push(side*px,py,z+ridge-.12*t*t);
        uvs.push((u+1)/2,t);
        const shade=Math.min(1,.28+.61*t+(.15-.13*Math.abs(u))*outline + (i%2)*.055 + row*.035);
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
        const flex=pulse*(flying?.19:.07);
        const c=Math.cos(flex), s=Math.sin(flex)*side;
        for(let k=start*3;k<end*3;k+=3) {
          const dx=positions[k]-x, dz=positions[k+2]-z;
          const px=x+c*dx-s*dz, pz=z+s*dx+c*dz;
          moved[k]=cs*px-sn*pz; moved[k+1]=positions[k+1]+pulse*.025*Math.abs(positions[k]-x);
          moved[k+2]=sn*px+cs*pz;
          const nx=c*normals[k]-s*normals[k+2], nz=s*normals[k]+c*normals[k+2];
          lit[k]=cs*nx-sn*nz; lit[k+2]=sn*nx+cs*nz;
        }
      }
    }
    mesh.updateVerticesData(VertexBuffer.PositionKind,moved);
    mesh.updateVerticesData(VertexBuffer.NormalKind,lit);
  }
  return {mesh,pose};
}
