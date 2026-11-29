import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { MuCharacter, MuItem, RoomPeer } from '../types/game';
import { MAX_TRADE_ZEN, validBasket, type PartyView, type SocialMessage, type TradeView } from '../services/social';
import { equipmentNameClass, formatEquipmentName } from '../data/legendarySets';
import { equipmentRequirements } from '../data/equipmentRules';
import { equipmentLifeOptions, lifeOptions } from '../data/jewelForge';
import { ItemPortrait } from './ItemPortrait';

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
    {(['trade','party'] as const).map(kind=><button key={kind} aria-pressed={kind===mode} className={'realm-button mr-2 touch-none p-2 '+(kind===mode?'ring-2 ring-amber-400 text-amber-200':'')}
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setMode(kind);}}
      onPointerUp={e=>drop(kind,e)} onClick={()=>setMode(kind)}>{kind===mode && <span aria-hidden="true">✓ </span>}{kind==='trade'?'TRADE':'Party'}</button>)}
    {!peers.length && <p className="text-xs">Invita jugadores a tu sala primero.</p>}
    <ul className="max-h-[35dvh] overflow-auto">{peers.map(peer=><li key={peer.peerId}><button data-social-target={peer.peerId}
      className="block w-full rounded border border-slate-700 p-2 text-left" onClick={()=>request(mode,peer.peerId)}>{peer.name}</button></li>)}</ul>
    {party && <p className="text-xs text-sky-300">Party: {party.members.length}/32 · EXP ×2 <button className="underline" onClick={()=>send({type:'social:party-leave'})}>Salir</button></p>}
  </section>;
}

const tradeItemName = (item: MuItem) =>
  `${formatEquipmentName(item)}${item.slot === 'consumable' ? '' : ' +'+item.enhanceLevel}${(item.quantity ?? 1)>1 ? ' ×'+item.quantity : ''}`;

function TradeItemDetails({item,sex,onClose}:{item:MuItem;sex:MuCharacter['sex'];onClose:()=>void}) {
  const detailRef=useRef<HTMLElement>(null);
  useEffect(()=>{detailRef.current?.scrollIntoView({block:'nearest'});},[item.id]);
  const req=equipmentRequirements({
    ...item,
    requiredLevel:typeof item.requiredLevel==='number'?item.requiredLevel:undefined,
    sourceLevel:typeof item.sourceLevel==='number'?item.sourceLevel:undefined,
  });
  const options: string[]=item.lifeOptions == null || Array.isArray(item.lifeOptions)
    ? equipmentLifeOptions(item).filter(key=>typeof key==='string' && Object.hasOwn(lifeOptions,key)).map(key=>lifeOptions[key][0])
    : [];
  if(typeof item.excellentOpt==='string' && item.excellentOpt) options.push(...item.excellentOpt.split(' · ').filter(Boolean));
  const stats=[
    item.maxDmg>0 ? `Daño: ${item.minDmg}–${item.maxDmg}` : '',
    item.magicPower>0 ? `Magia: +${item.magicPower}` : '',
    item.defense>0 ? `Defensa: ${item.defense}` : '',
    typeof item.recovery?.hp==='number' && item.recovery.hp>0 ? `Recupera ${item.recovery.hp}% de HP` : '',
    typeof item.recovery?.mp==='number' && item.recovery.mp>0 ? `Recupera ${item.recovery.mp}% de MP` : '',
    typeof item.recovery?.hpFlat==='number' && item.recovery.hpFlat>0 ? `Recupera ${item.recovery.hpFlat} HP` : '',
  ].filter(Boolean);
  return <section ref={detailRef} aria-label="Detalles del objeto" className="space-y-1 rounded-lg border border-sky-600/55 bg-slate-950/65 p-2 text-xs">
    <div className="flex items-start gap-2">
      <ItemPortrait item={item} sex={sex}/>
      <div className="min-w-0 flex-1 break-words">
        <h3 className={'font-bold '+equipmentNameClass(item)}>{tradeItemName(item)}</h3>
        <p>{item.legend==='npc'?'Legendario':item.legend==='event'?'Exelents':typeof item.rarity==='string'?item.rarity:''}
          {item.setName ? ' · Set: '+item.setName : ''}{typeof item.element==='string' ? ' · '+item.element : ''}</p>
      </div>
      <button type="button" aria-label="Cerrar detalles" className="realm-button min-h-8 min-w-8" onClick={onClose}>×</button>
    </div>
    {stats.length>0 && <p>{stats.join(' · ')}</p>}
    {item.slot!=='consumable' && <>
      <p>Estado: {typeof item.durability==='number'?item.durability:100}%</p>
      <p className="text-amber-200">Requiere nivel {req.level} · FUE {req.str} · AGI {req.agi} · VIT {req.vit} · ENE {req.ene} · CMD {req.cmd}
        {typeof item.attributeTotal==='number' && item.attributeTotal>0 ? ' · '+item.attributeTotal.toLocaleString()+' puntos totales' : ''}
        {['weapon','shield'].includes(item.slot) && <>
          {Array.isArray(item.classFilter) && ' · '+item.classFilter.filter(value=>typeof value==='string').join('/')}
          {item.sexFilter==='male'?' · Masculino':item.sexFilter==='female'?' · Femenino':''}
        </>}
      </p>
    </>}
    {(options.length>0 || item.luck===true) && <div className="text-emerald-200">
      <strong>Opciones</strong>
      <ul className="list-inside list-disc break-words">
        {item.luck===true && <li>Suerte (crítico)</li>}
        {options.map((option,index)=><li key={index}>{option}</li>)}
      </ul>
    </div>}
  </section>;
}

export function TradeWindow({trade,me,partner,items,sex,zen,send}:{trade:TradeView;me:string;partner:string;items:MuItem[];sex:MuCharacter['sex'];zen:number;send:(msg:SocialMessage)=>void}) {
  const index=trade.players[0]===me?0:1;
  const mine=trade.baskets[index], theirs=trade.baskets[1-index];
  const [ids,setIds]=useState<string[]>(mine.items.map(item=>item.id));
  const [amount,setAmount]=useState(mine.zen ? String(mine.zen) : '');
  const [inspection,setInspection]=useState<{source:'inventory'|'mine'|'theirs';id:string}>();
  const [offeredZen,setOfferedZen]=useState(mine.zen);
  const sentRevision=useRef<number | undefined>(undefined);
  const inventory=new Map(items.map(item=>[item.id,item]));
  const packageItems=ids.flatMap(id=>{const item=inventory.get(id);return item&&!item.isEquipped?[item]:[];});
  const draft={items:packageItems,zen:offeredZen};
  const changed=offeredZen!==mine.zen || packageItems.length!==mine.items.length ||
    packageItems.some((item,i)=>item!==mine.items[i] && JSON.stringify(item)!==JSON.stringify(mine.items[i]));
  const numeric=Number(amount);
  const validZen=Number.isSafeInteger(numeric)&&numeric>=0&&numeric<=Math.min(zen,MAX_TRADE_ZEN);
  const valid=offeredZen<=zen && validBasket(draft);
  const published=!!(mine.items.length||mine.zen||theirs.items.length||theirs.zen);
  const accepted=trade.ready.includes(me);
  const editing=trade.phase==='offer' && !accepted;
  const syncing=sentRevision.current===trade.revision;
  // The host only accepts the current revision. Wait for its snapshot before
  // sending newer edits; a concurrent edit by the other player also advances it.
  useEffect(()=>{
    if(!editing || !changed || !valid || sentRevision.current===trade.revision) return;
    sentRevision.current=trade.revision;
    send({type:'social:basket',id:trade.id,revision:trade.revision,basket:draft});
  },[editing,changed,valid,trade.id,trade.revision,draft,send]);
  const visibleMine=editing?{...mine,items:packageItems}:mine;
  const inspected=inspection && (inspection.source==='inventory' ? inventory.get(inspection.id) :
    (inspection.source==='mine'?visibleMine:theirs).items.find(item=>item.id===inspection.id));
  const message=(type:string,extra:Record<string,unknown>={})=>send({type:'social:'+type,id:trade.id,revision:trade.revision,...extra});
  const inspectButton=(item:MuItem,source:'inventory'|'mine'|'theirs')=><button type="button"
    aria-label={`Ver detalles de ${tradeItemName(item)}`}
    aria-pressed={inspected!=null && inspection?.source===source && inspection.id===item.id}
    className="flex min-w-0 flex-1 items-center gap-1.5 rounded p-1 text-left focus-visible:outline-2 focus-visible:outline-sky-300 aria-pressed:bg-sky-900/60"
    onClick={()=>setInspection({source,id:item.id})}>
    <ItemPortrait item={item} sex={sex}/>
    <span className={'min-w-0 break-words text-xs '+equipmentNameClass(item)}>{tradeItemName(item)}</span>
  </button>;
  return <div className="fixed inset-0 z-[65] grid place-items-center bg-black/45 p-2">
    <section role="dialog" aria-modal="true" aria-label="Intercambio TRADE" className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-amber-600/80 bg-slate-950/85 text-slate-100 shadow-2xl">
      <h2 className="shrink-0 break-words border-b border-slate-700 px-3 py-2 font-bold text-amber-300">TRADE con {partner}</h2>
      <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain p-2 sm:p-3">
        <section aria-label="Mesa de intercambio" className="rounded-lg border border-slate-600 bg-slate-900/45 p-2">
          <h3 className="mb-1 text-sm font-bold text-amber-200">Mesa de intercambio</h3>
          <p className="mb-2 text-xs text-slate-300">Solo se comparten los objetos y el Zen que coloques en la oferta. Toca un objeto para ver sus detalles.</p>
          <div className="grid grid-cols-2 gap-2">
            {([{source:'mine',title:'Tu oferta',basket:visibleMine,player:me},{source:'theirs',title:`Oferta de ${partner}`,basket:theirs,player:trade.players[1-index]}] as const).map(({source,title,basket,player})=>
              <section key={source} aria-label={title} className={'min-w-0 rounded border bg-slate-950/40 p-1.5 '+(trade.ready.includes(player)?'border-emerald-400':'border-slate-600')}>
                <h4 className="break-words text-sm font-semibold text-sky-100">{title}</h4>
                <p className="text-xs text-amber-200">{basket.zen.toLocaleString('es')} Zen</p>
                <p role="status" className={trade.ready.includes(player)?'rounded bg-emerald-900/65 px-1 text-xs font-bold text-emerald-200':'text-xs text-slate-300'}>
                  {trade.ready.includes(player)?source==='mine'?'✓ Aceptaste':'✓ '+partner+' aceptó':'Aún sin aceptar'}
                </p>
                {basket.items.length ? <ul className="max-h-36 overflow-y-auto">{basket.items.map(item=>
                  <li className="flex border-t border-slate-700/60" key={item.id}>{inspectButton(item,source)}</li>
                )}</ul> : <p className="py-2 text-xs text-slate-300">Sin objetos ofrecidos</p>}
              </section>
            )}
          </div>
        </section>
        {inspected && <TradeItemDetails item={inspected} sex={sex} onClose={()=>setInspection(undefined)}/>}
        <section aria-label="Tu inventario privado" className="space-y-1 rounded-lg border border-slate-600 bg-slate-900/45 p-2">
          <h3 className="text-sm font-bold">Tu inventario <span className="ml-1 text-xs font-normal text-sky-200">Privado</span></h3>
          <p className="text-xs text-slate-300">Marca hasta 24 objetos para ponerlos en la mesa al instante. Desmarca para retirarlos.</p>
          {items.length ? <ul className="grid max-h-[28dvh] grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2" aria-label="Objetos de tu inventario">
            {items.map(item=><li key={item.id} className={'flex min-w-0 items-stretch rounded border '+(ids.includes(item.id)?'border-sky-400 bg-sky-950/70':'border-slate-700/70 bg-slate-950/40')}>
              <label className="grid min-w-10 place-items-center">
                <input type="checkbox" className="h-4 w-4 accent-sky-400" aria-label={`Ofrecer ${tradeItemName(item)}`}
                  checked={ids.includes(item.id)} disabled={!editing||item.isEquipped||(ids.length>=24&&!ids.includes(item.id))}
                  onChange={e=>setIds(e.target.checked?[...ids,item.id]:ids.filter(id=>id!==item.id))}/>
              </label>
              {inspectButton(item,'inventory')}
              {item.isEquipped && <span className="self-center pr-1 text-[10px] text-slate-300">Equipado</span>}
            </li>)}
          </ul> : <p className="text-xs text-slate-300">Tu inventario está vacío.</p>}
          <div className="flex flex-wrap items-end gap-2 pt-1">
            <label className="min-w-32 flex-1 text-xs">Zen (hasta 1 millón)
              <input inputMode="numeric" disabled={!editing} className="block w-full rounded bg-slate-950/75 p-2 text-base" placeholder="Cantidad" value={amount}
                onChange={e=>setAmount(e.target.value.replace(/\D/g,'').slice(0,7))}/>
            </label>
            <button disabled={numeric===offeredZen||!validZen||!editing} className="realm-button min-h-10 p-2 text-sm disabled:opacity-50"
              onClick={()=>setOfferedZen(numeric)}>Colocar Zen</button>
          </div>
          {(!valid||!validZen) && <p role="status" className="text-xs text-rose-200">Revisa el Zen disponible o retira objetos de la oferta.</p>}
        </section>
      </div>
      <footer className="shrink-0 space-y-1 border-t border-slate-700 bg-slate-950/65 px-3 py-2">
        <p className="text-xs">{trade.phase==='prepare'?'Guardando el intercambio…':syncing||changed&&valid?'Actualizando oferta…':'Si cambia una oferta, los dos deben aceptar de nuevo.'}</p>
        <div className="flex flex-wrap gap-2">
          <button disabled={!valid||!validZen||numeric!==offeredZen||changed||syncing||!editing||!published} className="realm-button min-h-10 p-2 text-sm disabled:opacity-50"
            onClick={()=>message('accept')}>{trade.ready.includes(me)?'Esperando al otro jugador':'Aceptar TRADE'}</button>
          <button className="realm-button min-h-10 p-2 text-sm" onClick={()=>message('cancel')}>Rechazar TRADE</button>
        </div>
      </footer>
    </section>
  </div>;
}
