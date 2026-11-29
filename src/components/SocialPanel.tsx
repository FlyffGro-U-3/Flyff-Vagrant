import { useState, type PointerEvent } from 'react';
import type { MuItem, RoomPeer } from '../types/game';
import { MAX_TRADE_ZEN, type PartyView, type SocialMessage, type TradeView } from '../services/social';
import { equipmentNameClass, formatEquipmentName } from '../data/legendarySets';

export function SocialPanel({peers,party,send,onClose}:{peers:RoomPeer[];party?:PartyView;send:(msg:SocialMessage)=>void;onClose:()=>void}) {
  const [mode,setMode]=useState<'trade'|'party'>('trade');
  const request=(kind:'trade'|'party',target:string)=>send({type:'social:invite',kind,target});
  const drop=(kind:'trade'|'party',event:PointerEvent<HTMLButtonElement>)=>{
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-social-target]')?.dataset.socialTarget;
    if (target) request(kind,target);
  };
  return <section role="dialog" aria-label="TRADE y Party" className="fixed right-2 top-24 z-40 w-72 max-w-[95vw] space-y-2 rounded border border-amber-700 bg-slate-950/95 p-3">
    <header className="flex justify-between"><strong>TRADE / Party</strong><button onClick={onClose}>Cerrar</button></header>
    <p className="text-xs">Arrastra TRADE o Party hasta el jugador. También puedes elegir el modo y tocar su nombre.</p>
    {(['trade','party'] as const).map(kind=><button key={kind} aria-pressed={kind===mode} className="realm-button mr-2 touch-none p-2"
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setMode(kind);}}
      onPointerUp={e=>drop(kind,e)} onClick={()=>setMode(kind)}>{kind==='trade'?'TRADE':'Party'}</button>)}
    {!peers.length && <p className="text-xs">Invita jugadores a tu sala primero.</p>}
    <ul className="max-h-[35dvh] overflow-auto">{peers.map(peer=><li key={peer.peerId}><button data-social-target={peer.peerId}
      className="block w-full rounded border border-slate-700 p-2 text-left" onClick={()=>request(mode,peer.peerId)}>{peer.name}</button></li>)}</ul>
    {party && <p className="text-xs text-sky-300">Party: {party.members.length}/32 · EXP ×2 <button className="underline" onClick={()=>send({type:'social:party-leave'})}>Salir</button></p>}
  </section>;
}

export function TradeWindow({trade,me,partner,items,zen,send}:{trade:TradeView;me:string;partner:string;items:MuItem[];zen:number;send:(msg:SocialMessage)=>void}) {
  const index=trade.players[0]===me?0:1;
  const mine=trade.baskets[index], theirs=trade.baskets[1-index];
  const [ids,setIds]=useState<string[]>(mine.items.map(item=>item.id));
  const [amount,setAmount]=useState(mine.zen ? String(mine.zen) : '');
  const changed=Number(amount)!==mine.zen||ids.join()!==mine.items.map(i=>i.id).join();
  const packageItems=ids.flatMap(id=>{const item=items.find(i=>i.id===id&&!i.isEquipped);return item?[item]:[];});
  const numeric=Number(amount), valid=Number.isSafeInteger(numeric)&&numeric>=0&&numeric<=Math.min(zen,MAX_TRADE_ZEN)&&packageItems.length===ids.length;
  const message=(type:string,extra:Record<string,unknown>={})=>send({type:'social:'+type,id:trade.id,revision:trade.revision,...extra});
  return <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-2">
    <section role="dialog" aria-label="Intercambio TRADE" className="w-full max-w-lg space-y-2 rounded border border-amber-600 bg-slate-950 p-3">
      <h2 className="font-bold text-amber-300">TRADE con {partner}</h2>
      <div className="grid grid-cols-2 divide-x divide-slate-700 rounded border border-slate-700">
        <div className="min-w-0 space-y-2 p-2">
          <strong>Tu inventario</strong>
          <p className="text-[10px] text-slate-400">Desequipa las piezas antes de ofrecerlas.</p>
          {trade.phase==='offer'?<div className="max-h-[34dvh] overflow-auto">{items.filter(i=>!i.isEquipped).map(item=><label key={item.id} className="block break-words py-1 text-xs">
            <input type="checkbox" checked={ids.includes(item.id)} disabled={ids.length>=24&&!ids.includes(item.id)}
              onChange={e=>setIds(e.target.checked?[...ids,item.id]:ids.filter(id=>id!==item.id))}/> <span className={equipmentNameClass(item)}>{formatEquipmentName(item)} +{item.enhanceLevel}{item.quantity? ' ×'+item.quantity:''}</span>
          </label>)}</div>:<p className="text-sm">Guardando el intercambio…</p>}
          <label className="block text-xs">Zen (hasta 1 millón)
            <input inputMode="numeric" disabled={trade.phase!=='offer'} className="block w-full bg-slate-900 p-2" placeholder="Cantidad" value={amount}
              onChange={e=>setAmount(e.target.value.replace(/\D/g,'').slice(0,7))}/>
          </label>
          <button disabled={!changed||!valid||trade.phase!=='offer'} className="realm-button p-2 disabled:opacity-50" onClick={()=>message('basket',{basket:{items:packageItems,zen:numeric}})}>Colocar oferta</button>
        </div>
        <div className="min-w-0 p-2">
          <strong>{partner}</strong>
          <ul className="max-h-[34dvh] break-words overflow-auto text-xs">{theirs.items.map(i=><li key={i.id} className={equipmentNameClass(i)}>{formatEquipmentName(i)} +{i.enhanceLevel}{i.quantity?' ×'+i.quantity:''}</li>)}</ul>
          <p>{theirs.zen.toLocaleString()} Zen</p>
          {trade.ready.includes(trade.players[1-index]) && <p>✓ Aceptó</p>}
        </div>
      </div>
      <p className="text-xs">Si cambia una oferta, los dos deben aceptar de nuevo.</p>
      <div className="flex flex-wrap gap-2">
        <button disabled={!valid||changed||trade.phase!=='offer'||trade.ready.includes(me)} className="realm-button p-2 disabled:opacity-50" onClick={()=>message('accept')}>{trade.ready.includes(me)?'Esperando al otro jugador':'Aceptar TRADE'}</button>
        <button className="realm-button p-2" onClick={()=>message('cancel')}>Rechazar TRADE</button>
      </div>
    </section>
  </div>;
}
