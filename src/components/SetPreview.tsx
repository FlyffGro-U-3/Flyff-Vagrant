import { GEAR_GLOW_LEVELS } from '../data/equipmentEffects';
import { useEffect, useRef, useState } from 'react';
import { ArcRotateCamera, Color4, Engine, HemisphericLight, Scene, Vector3 } from '@babylonjs/core';
import { FlyffActor, actorConfig } from '../game/WorldContent';
import { EquipmentAppearance } from '../game/content/EquipmentAppearance';
import type { MuItem } from '../types/game';
import type { SHOP_SETS } from '../data/legendarySets';
import { armorModelFile } from '../data/itemVisualAssets';

export function SetPreview({set,sex}:{set:(typeof SHOP_SETS)[number];sex:'male'|'female'}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const [error,setError]=useState(false);
  const [showModel,setShowModel]=useState(false);
  const [level,setLevel]=useState(0);
  const armor=set.pieces.find(item=>item.slot==='armor');
  const photo=armor && armorModelFile(armor,sex)?.split('/').pop()?.replace(/\.glb$/,'.webp');
  useEffect(()=>{
    if (!showModel || !canvas.current) return;
    const surface=canvas.current;
    let engine: Engine;
    try { engine=new Engine(surface,true,{alpha:true}); }
    catch { setError(true); return; }
    const scene=new Scene(engine);
    scene.clearColor=new Color4(0,0,0,0);
    const camera=new ArcRotateCamera('set-camera',Math.PI/2,1.38,3.4,new Vector3(0,.88,0),scene);
    camera.attachControl(surface,true);
    camera.panningSensibility=0;
    new HemisphericLight('set-light',new Vector3(.5,1,1),scene).intensity=1.7;
    let actor:FlyffActor|undefined, stopped=false;
    const appearance=new EquipmentAppearance(scene);
    void (async()=>{
      const config=await actorConfig(set.cls,sex);
      if (!config || stopped) return;
      actor=new FlyffActor(scene,config);
      await actor.load();
      if(stopped)return;
      const items:MuItem[]=set.pieces.map(item=>({...item,enhanceLevel:level,charId:'preview',isEquipped:true,originalOwner:'',acquiredAt:''}));
      await appearance.apply(actor,items);
      if(stopped)return;
      engine.resize();
      engine.runRenderLoop(()=>{if(!document.hidden) scene.render();});
    })().catch(()=>{if(!stopped)setError(true);});
    return ()=>{stopped=true;actor?.dispose(appearance);scene.dispose();engine.dispose();};
  },[set,sex,showModel,level]);
  return <div className="space-y-2">
    {(!showModel || error) && photo && <img src={`./flyff-vagrant/ui/conjuntos/${photo}`} alt={'Vista del conjunto '+set.name}
      className="aspect-square max-h-64 w-full rounded object-contain"/>}
    {showModel && !error && <canvas data-madrigal-art="" ref={canvas}
      aria-label={'Set completo: '+set.name} className="aspect-square w-full max-w-80 touch-none"/>}
    {showModel && !error && <label className="flex items-center gap-2 text-xs">
      Mejora de muestra
      <select className="realm-button p-2" value={level} onChange={e=>setLevel(Number(e.target.value))}>
        {[0,...GEAR_GLOW_LEVELS].map(n=><option key={n} value={n}>+{n}</option>)}
      </select>
    </label>}
    {error ? <p className="text-xs text-slate-300">La vista interactiva requiere WebGL.</p> :
      <button type="button" className="realm-button w-full py-2 text-xs" onClick={()=>setShowModel(v=>!v)}>
        {showModel ? 'Ver imagen del conjunto' : 'Girar conjunto en 3D'}
      </button>}
  </div>;
}
