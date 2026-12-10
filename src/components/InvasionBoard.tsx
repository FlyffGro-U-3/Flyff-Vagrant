import { inviteNow } from '../services/inviteClock';
import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { worldInvasions } from '../services/liveWorldService';
import { invasionWindow, invasionCombat, invasionLevel, INVASION_DURATION } from '../data/worldInvasions';
import { getAdminConfigSync } from '../services/adminConfigService';
import { getMapById } from '../data/muWorldData';
import { ShopModel } from './ShopModel';

export function InvasionBoard() {
  const [open,setOpen] = useState(false), [now,setNow] = useState(inviteNow);
  const [selected,select] = useState<string>();
  useEffect(() => {
    if (!open) return;
    setNow(inviteNow()); const timer = setInterval(() => setNow(inviteNow()), 1000);
    return () => clearInterval(timer);
  },[open]);
  const base=getAdminConfigSync().monsters.extraCatalog?.find((m:{level:number})=>m.level===99);
  return <><button className="realm-button px-2 text-xs min-h-[34px]" onClick={()=>setOpen(true)}>EVENTS</button>
    {open && createPortal(<section role="dialog" aria-label="Eventos del mundo" className="fixed inset-0 z-50 grid place-items-center bg-black/80 p-3">
      <div className="realm-board max-w-xl w-full max-h-[92dvh] overflow-auto p-4">
        <header className="flex justify-between"><h2 className="font-display text-xl text-amber-200">Invasiones del reino</h2><button aria-label="Cerrar eventos" onClick={()=>setOpen(false)}>✕</button></header>
        {worldInvasions().map(e=>{
          const w=invasionWindow(e,now), stats=invasionCombat(e,base), expanded=selected===e.id;
          const map = getMapById(e.map);
          return <article key={e.id} className="my-2 border border-amber-900/60 rounded bg-black/30">
            <button aria-expanded={expanded} className="w-full flex items-center gap-3 p-2 text-left" onClick={()=>select(expanded?undefined:e.id)}>
              <img src={'./flyff-vagrant/ui/event-'+e.id+'.webp'} width="44" height="44" alt=""/>
              <strong style={{color:e.color}}>{e.name}</strong><small className="ml-auto">{w.active?'Activa':'Próxima'} {expanded?'▴':'▾'}</small>
            </button>
            {expanded && <div className="px-3 pb-3 text-sm">
              <ShopModel item={{id:e.id,name:e.name,slot:'weapon',setName:'',enhanceLevel:0}} file={e.model}/>
              <p>{map.name} · {e.count} jefes · Level {invasionLevel(map.minLevel,map.maxLevel,e.count - 1,e.count)}–{map.maxLevel}</p>
              <p>{w.active?'Activa hasta':'Comienza'} {new Date(w.active?w.end:w.next).toLocaleString()} · {INVASION_DURATION/60000} min</p>
              <p>Vida: {stats.hp.toLocaleString()} · Daño cercano: {stats.attack.toLocaleString()} · Daño a distancia: {stats.ranged.toLocaleString()}</p>
              <p>Premio al último golpe: {e.zen.toLocaleString()} Penya · {e.levels} Levels · {e.points} puntos</p>
              <p>El jefe suelta de 3 a 5 piezas de invasión al azar. Se las queda quien las recoja primero.</p>
            </div>}
          </article>;
        })}</div></section>,document.body)}</>;
}
