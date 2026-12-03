// Standalone low-poly models for the remaining inventory objects without a source mesh.
import * as T from 'three';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {mkdirSync, writeFileSync} from 'node:fs';
class BinaryReader {
  async readAsArrayBuffer(blob) { this.result = await blob.arrayBuffer(); this.onloadend?.(); }
}
globalThis.FileReader = BinaryReader;
const root = new URL('../../public/flyff-vagrant/', import.meta.url);
mkdirSync(new URL('supplies/', root), {recursive:true});
let group;
const catalog = {};
function part(geo, color, x=0, y=0, z=0, scale=[1,1,1]) {
  const m = new T.Mesh(geo, new T.MeshStandardMaterial({color,roughness:.56,flatShading:true}));
  m.position.set(x,y,z); m.scale.set(...scale); group.add(m); return m;
}
const ball=(c,x,y,z,s)=>part(new T.SphereGeometry(1,12,8),c,x,y,z,s);
const cyl=(c,top,bot,h,x=0,y=0,z=0,n=12)=>part(new T.CylinderGeometry(top,bot,h,n),c,x,y,z);
const box=(c,w,h,d,x=0,y=0,z=0)=>part(new T.BoxGeometry(w,h,d),c,x,y,z);
async function model(name, key, draw) {
  group = new T.Group(); draw(); group.name=key;
  const bytes=await new GLTFExporter().parseAsync(group,{binary:true});
  const path='supplies/'+key+'.glb';
  writeFileSync(new URL(path,root),new Uint8Array(bytes)); catalog[name]=path;
}
function bottle(c,x=0, size=1) {
  ball(c,x,0,0,[.28*size,.32*size,.28*size]);
  cyl(c,.12,.15,.18,x,.29*size); cyl('#c79662',.12,.11,.11,x,.41*size);
}
for (const [idx,sz] of ['pequeña','mediana','grande'].entries()) for (const type of ['HP','MP'])
  await model('Poción '+type+' '+sz,'potion-'+type.toLowerCase()+'-'+idx,()=>bottle(type==='HP'?'#ce2d52':'#3587ce',0,.82+.18*idx));
await model('Pociones duales HP/MP','dual',()=>{bottle('#c93259',-.25);bottle('#447ddb',.25,.85)});
await model('Flechas','arrows',()=>{for(const x of [-.12,0,.12]){cyl('#ac774a',.025,.025,.85,x);cyl('#c9d5de',0,.08,.22,x,.5,0,4);box('#e8c49a',.12,.17,.025,x,-.4)}});
await model('Balas de cañón','cannonball',()=>ball('#565b6b',0,0,0,[.4,.4,.4]));
for(const [name,key,color] of [['Topacio','topaz','#eead27'],['Rubí en bruto','ruby','#b52e52']])
  await model(name,key,()=>part(new T.OctahedronGeometry(.48),color,0,0,0,[.8,1.2,.76]));
await model('Comida para mascotas','feed',()=>{cyl('#a3683c',.4,.28,.26);for(const x of [-.16,.09])for(const z of [-.1,.13])ball('#e6ad6c',x,.15,z,[.13,.1,.13])});
await model('Tarjeta de elemento','card',()=>{box('#31476e',.57,.8,.055);part(new T.OctahedronGeometry(.23),'#65ddff',0,0,.045,[.7,1,.24])});
await model('Guan Yu Spike Shield','spike-shield',()=>{ball('#426075',0,0,0,[.4,.52,.11]);for(const x of [-.2,0,.2])cyl('#e2bf75',0,.095,.30,x,0,.16).rotation.x=Math.PI/2});
await model('Lollipop','lollipop',()=>{cyl('#eed7b1',.025,.025,.65,0,-.25);ball('#f578a3',0,.18,0,[.25,.25,.12])});
await model('Biscuit','biscuit',()=>{cyl('#d7a167',.36,.36,.1);for(const x of [-.14,.12])for(const z of [-.13,.1])ball('#775141',x,.05,z,[.04,.022,.04])});
await model('Chocolate Bar','chocolate',()=>{box('#4b2921',.48,.09,.73);for(const x of [-.12,.12])for(const z of [-.24,0,.24])box('#814937',.21,.045,.21,x,.06,z)});
await model('Milk','milk',()=>{box('#e9dfcf',.42,.62,.38);cyl('#72b5e4',.13,.29,.16,0,.36,0,4);box('#77bfe5',.42,.12,.385)});
await model('Roll Bread','bread',()=>ball('#d2a160',0,0,0,[.48,.21,.29]));
await model('Hot Dog','hotdog',()=>{for(const z of [-.14,.14])ball('#e7bd77',0,0,z,[.53,.14,.12]);ball('#b6533a',0,.07,0,[.55,.11,.1])});
await model('Pizza','pizza',()=>{cyl('#de9846',.46,.44,.09,0,0,0,3);for(const x of [-.12,.12])cyl('#bf4b32',.08,.08,.02,x,.055)});
await model('Kimbap','kimbap',()=>{cyl('#29493a',.24,.24,.27);cyl('#e8e0c4',.215,.215,.01,0,.14);cyl('#dc8646',.083,.083,.015,.02,.15)});
await model('Chicken Stick','chicken',()=>{cyl('#e7d6ad',.07,.05,.52,0,-.2);ball('#c9803d',0,.13,0,[.24,.32,.22])});
await model('Star Candy','star',()=>{const shape=new T.Shape(); for(let i=0;i<10;i++){const a=i*Math.PI/5+Math.PI/2,r=i%2?.19:.4;shape[i?'lineTo':'moveTo'](r*Math.cos(a),r*Math.sin(a))}shape.closePath();part(new T.ExtrudeGeometry(shape,{depth:.1,bevelThickness:.025,bevelSize:.02,bevelSegments:1}),'#ffbd57')});
await model('Penya','zen',()=>{for(let i=0;i<3;i++)cyl('#e5ae35',.31,.31,.07,i*.065,i*.075)});
const facets = [
  ['Bendición','bless','#6431aa','#c990ff','#83d4ff'],
  ['Alma','soul','#962653','#ff5c99','#ffb9d2'],
  ['Vida','life','#a96010','#ffbe40','#fff2ad'],
];
for (const [name,key,shadow,mid,light] of facets) {
  await model(name,'jewel-'+key,()=>{
    const geom=new T.CylinderGeometry(.24,.46,.20,6);
    part(geom,light,0,.38);
    cyl(mid,.46,.40,.36,0,.10,0,6);
    cyl(shadow,.40,0,.60,0,-.38,0,6);
    const stripe=part(new T.OctahedronGeometry(.20),light,0,.06,.40,[.48,1,.30]);
    stripe.rotation.y=Math.PI/6;
  });
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M18 8h28l11 18-25 32L7 26Z" fill="${mid}" stroke="${light}" stroke-width="2"/><path d="M7 26h50L32 58Z" fill="${shadow}"/><path d="M18 8h28l-6 18H24zM24 26h16l-8 32z" fill="${light}" opacity=".78"/><path d="M18 8l6 18-8 11M46 8l-6 18 8 11M7 26h50" fill="none" stroke="${light}" stroke-opacity=".72"/></svg>\n`;
  writeFileSync(new URL(`ui/items/jewel-${key}.svg`,root),svg);
}
writeFileSync(new URL('supply-models.json',root),JSON.stringify(catalog,null,2)+'\n');
