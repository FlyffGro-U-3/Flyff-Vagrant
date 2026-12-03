/** Original gauntlet and jewelry geometry for Madrigal. Rebuild with Node. */
import * as T from 'three';
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
import {mkdirSync,writeFileSync} from 'node:fs';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {this.result = await blob.arrayBuffer(); this.onloadend?.();}
};
const root = new URL('../../public/flyff-vagrant/',import.meta.url);
for (const d of ['equipo/colecciones/','ui/colecciones/']) mkdirSync(new URL(d,root),{recursive:true});

const classes = ['dk','dw','elf','dl','mg'];
const metal = ['#c1d0dd','#a297ce','#acbe93','#d2a372','#b9bcd6'];
const colors = ['#eac264','#57b5a0','#8caa51','#9a6ed8','#56a9e3','#f27746','#9fd6f6','#c57ec7','#869dff','#d57a72'];
const eventMetal = ['#763044','#514d85','#416b68','#58445b','#773c38'];
const shape = [4,3,5,6,4,7,6,8,5,3];
const exporter = new GLTFExporter();

function surface(color, metalness=.62, emissive='#000000') {
  return new T.MeshStandardMaterial({color,metalness,roughness:.38,flatShading:true,emissive,emissiveIntensity:.25});
}
function add(group, geo, mat, [x,y,z]=[0,0,0],scale=[1,1,1]) {
  const mesh=new T.Mesh(geo,mat); mesh.position.set(x,y,z); mesh.scale.set(...scale); group.add(mesh); return mesh;
}
const oval = detail=>new T.SphereGeometry(1,detail,6);
const box = (w,h,d)=>new T.BoxGeometry(w,h,d);
const gem = (s,n)=>new T.CylinderGeometry(s*.76,s*.28,s*.66,n,1);
async function write(group, key, preview) {
  writeFileSync(new URL('equipo/colecciones/'+key+'.glb',root),new Uint8Array(await exporter.parseAsync(group,{binary:true})));
  writeFileSync(new URL('ui/colecciones/'+key+'.svg',root),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96">'+preview+'</svg>\n');
}
for (const event of [false,true]) for (const [classIdx,cls] of classes.entries()) for (let tier=0;tier<10;tier++) {
  const code=(event?'invasion':'tienda')+'-'+cls+'-'+(tier+1);
  const alloy=event?eventMetal[classIdx]:metal[classIdx];
  const hue=colors[(tier+classIdx*2+(event?3:0))%10];
  const rim=surface(alloy), stone=surface(hue,.24,hue), trim=surface(event?'#e1bc87':'#ebe3c8',.75);
  const facets=shape[(tier+classIdx)%10];
  const polygon=Array.from({length:facets},(_,i)=>{
    const a=2*Math.PI*i/facets-Math.PI/2;
    const k=i%2===0?1:.83;
    return [48+Math.cos(a)*18*k,55+Math.sin(a)*19*k].map(Math.round).join(',');
  }).join(' ');
  for (const slot of ['pendant','ring1','ring2']) {
    const group=new T.Group(), pendant=slot==='pendant', signet=slot==='ring2';
    if (pendant) {
      for(let n=0;n<15;n++){
        const a=Math.PI+n*Math.PI/14;
        const link=add(group,new T.TorusGeometry(.11,.033,4,9),rim,[.79*Math.cos(a),.53+.68*Math.sin(a),0]);
        link.rotation.y=n%2?.65:-.51;
      }
      add(group,new T.TorusGeometry(.26,.057,4,facets),trim,[0,-.37,0]);
    } else {
      add(group,new T.TorusGeometry(.37,signet?.093:.071,6,14),rim,[0,-.14,0],[1,1.08,1]);
      add(group,box(signet?.46:.32,.18,.22),trim,[0,.28,0]);
    }
    const ornament=add(group,gem(.32+(tier%3)*.044,facets),stone,[0,pendant?-.37:.41,.06],
      [signet?1.2:.90,1,pendant?1.24:.78]);
    ornament.rotation.x=Math.PI/2;
    for(let i=0;i<tier%4;i++){
      const a=(i+1)/(tier%4+1)*Math.PI;
      add(group,oval(7),trim,[Math.cos(a)*.26,(pendant?-.38:.39)+Math.sin(a)*.20,.12],[.04,.04,.04]);
    }
    const band=pendant?'M18 19Q20 49 48 53Q76 49 78 19':'M30 47Q20 63 30 76Q48 94 66 76Q76 63 66 47';
    await write(group,code+'-'+slot,`<path d="${band}" fill="none" stroke="${alloy}" stroke-width="${signet?10:7}"/><polygon points="${polygon}" fill="${hue}" stroke="#edd8a5" stroke-width="${signet?4:2}"/><path d="M48 39l9 17-9 14-10-14z" fill="#fff4d0" opacity=".63"/>`);
  }
  if (cls!=='dl') continue;
  const glove=new T.Group();
  const finishes = event ? ['#71495d','#463d60','#49636a','#765746','#596285','#48655b','#805063','#726858','#5b4a78','#605750'] :
    ['#a06a47','#8b9aa5','#5d7379','#a38267','#576d86','#90654e','#85816a','#729293','#b7a87b','#6b7890'];
  const gloveMetal = finishes[tier];
  const leather=surface(event?'#241e30':'#382b29',.05);
  leather.roughness=.88;
  const gauntletPlate=surface(gloveMetal,.72);
  gauntletPlate.roughness=.54;
  gauntletPlate.vertexColors=true;
  const flares=[.064,.056,.086,.062,.068,.057,.08,.071,.074,.069];
  const cuffLength=[.104,.145,.119,.086,.140,.088,.101,.131,.098,.112][tier];
  // Hand-local X points from the wrist along the fingers. Model fits over the
  // hand joint instead of using the grip offset for a held sword or mace.
  add(glove,oval(10),leather,[.038,0,0],[.102,.045,.063]);
  const cuff=add(glove,new T.CylinderGeometry(.055+(tier%3)*.005,flares[tier],cuffLength,6+tier%5),gauntletPlate,[-.067,0,0]);
  cuff.rotation.z=-Math.PI/2;
  for (let i=0;i<2+(tier%2);i++) {
    const band=add(glove,new T.TorusGeometry(.065-i*.004,.009,4,8+tier%4),trim,[-.10+i*.035,0,0]);
    band.rotation.y=Math.PI/2;
  }
  add(glove,oval(7+tier%4),gauntletPlate,[.042,.032,0],[.080,.027,.061]);
  for (let i=0;i<4;i++) {
    const z=(i-1.5)*.030, x=.107+Math.sin(i*Math.PI/3)*.014;
    add(glove,oval(8),leather,[x,-.008,z],[.049,.03,.016]);
    add(glove,oval(7),gauntletPlate,[x+.004,.017,z],[.029,.019,.016]);
    if(tier%3!==0) {
      const cap=add(glove,gem(.018,4+tier%4),tier%3===1?stone:trim,[x+.023,.024,z]);
      cap.rotation.z=Math.PI/2;
    }
  }
  const thumb=add(glove,oval(8),gauntletPlate,[.044,-.008,.059],[.042,.029,.021]);
  thumb.rotation.y=-.32;
  const emblem=add(glove,gem(.026,facets),stone,[.044,.054,0]); emblem.rotation.y=tier*.23;
  switch(tier) {
    case 1: // Overlapping scales on a slim forearm cuff.
      for (let i=0;i<4;i++) add(glove,oval(6),trim,[-.123+i*.038,.052,0],[.031,.011,.045-i*.004]);
      break;
    case 2: // Hammer plates across all four knuckles.
      for (const z of [-.041,-.014,.014,.041]) add(glove,box(.052,.044,.027),trim,[.118,.027,z]);
      break;
    case 3: // Curved claw guards.
      for(const z of [-.040,-.014,.014,.040]) {
        const claw=add(glove,new T.ConeGeometry(.014,.055,5),rim,[.156,.021,z]);
        claw.rotation.z=-Math.PI*.41;
      }
      break;
    case 4: // Raised crystal across the wrist.
      add(glove,gem(.035,6),stone,[-.062,.075,0],[1,1.44,1]);
      add(glove,box(.071,.017,.073),trim,[-.062,.057,0]);
      break;
    case 5: // Three separate bronze straps.
      for(const x of [-.106,-.064,-.021]) add(glove,box(.017,.017,.098),trim,[x,.054,0]);
      break;
    case 6: // Wide split bracer with fins.
      for(const z of [-.061,.061]){
        const fin=add(glove,box(.075,.019,.038),rim,[-.064,.024,z]);
        fin.rotation.x=z<0?.53:-.53;
      }
      break;
    case 7: // Raised diamond buckler protecting the dorsal knuckles.
      add(glove,box(.082,.028,.082),rim,[.057,.050,0]).rotation.y=Math.PI/4;
      add(glove,box(.044,.006,.044),trim,[.057,.066,0]).rotation.y=Math.PI/4;
      break;
    case 8: // Forked knuckle teeth.
      for(const z of [-.038,.038]){
        const fang=add(glove,new T.ConeGeometry(.025,.059,4),trim,[.106,.049,z]);
        fang.rotation.z=-Math.PI*.19;
      }
      break;
    case 9: // Taller crown guard sweeping back from the wrist.
      for(const z of [-.052,0,.052]){
        const horn=add(glove,new T.ConeGeometry(.027,.073,5),z===0?stone:trim,[-.025,.073,z]);
        horn.rotation.z=Math.PI*.19;
      }
      break;
  }
  if(event || tier>=7) for(const z of [-.055,.055]) {
    add(glove,new T.ConeGeometry(.022,.045+(tier%4)*.009,4),trim,[-.07,.062,z]);
  }
  // Bake abrasion and ridges into the mesh colors so the material reads as
  // worked metal without an extra download for each tier.
  for (const mesh of glove.children.filter(m=>m.material===gauntletPlate)) {
    const positions=mesh.geometry.attributes.position, shades=[];
    for(let i=0;i<positions.count;i++){
      const x=positions.getX(i), y=positions.getY(i), z=positions.getZ(i);
      const tone=.70+.16*Math.sin(x*265+z*191+tier)+.12*Math.cos(y*207-z*73);
      shades.push(tone,Math.min(1,tone+.05),Math.min(1,tone+.09));
    }
    mesh.geometry.setAttribute('color',new T.Float32BufferAttribute(shades,3));
  }
  await write(glove,code+'-weapon',`<g transform="translate(13 9) scale(.88)"><path d="M28 80v-37L17 35q-7-9 2-15l12 9V18q3-12 11-5l7 9v-9q8-10 14 1l4 10q8-8 13 3l-1 21-9 33z" fill="${gauntletPlate.color.getStyle()}" stroke="#edd8a5" stroke-width="2.5"/><path d="M28 63h47l-5 18H28zM35 33h41l-3 9H34z" fill="#252637"/><polygon points="${polygon}" fill="${hue}" stroke="#eedec7" stroke-width="2"/></g><path d="M8 68q-5 0-5-5V41q0-4 4-4h12v45H8Z" fill="${gloveMetal}" stroke="#e8d9b8" stroke-width="2"/>`);
}
