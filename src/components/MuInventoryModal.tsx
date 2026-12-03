import { walletArt } from '../data/walletArt';
import { classDisplayName } from '../data/classIdentity';
import { equipmentNameClass, formatEquipmentName } from '../data/legendarySets';
import { equipmentLifeOptions } from '../data/jewelForge';
import { liveQuery } from 'dexie';
import { isBeltSupply } from '../data/supplyBelt';
import { PERSONAL_BAG_LIMIT, readVault, type VaultSelection } from '../db/dexieStore';
import { canEquip, equipmentRequirements } from '../data/equipmentRules';
const walletKeys = ['zen','bless','soul','life'] as const;
import { forgeSlots, lifeOptions, recipe } from '../data/jewelForge';
import { previewModelFile, itemAssets } from '../data/itemVisualAssets';
import { ShopModel } from './ShopModel';
import { ItemPortrait } from './ItemPortrait';
import React, { useEffect, useRef, useState } from 'react';
import { Backpack, Gem, Hammer, Shield, Vault, X } from 'lucide-react';
import type { ItemSlot, MuCharacter, MuItem } from '../types/game';

interface MuInventoryModalProps {
  open: boolean;
  character: MuCharacter;
  items: MuItem[];
  onClose: () => void;
  onVault: (selection: VaultSelection, deposit:boolean)=>Promise<boolean>;
  onMovePersonal: (id:string,personal:boolean,slot?:number)=>Promise<boolean>;
  onOpenStats: () => void;
  onRepair: () => void;
  onEquip: (itemId: string, desired?:boolean) => Promise<boolean>;
  onUse: (itemId: string) => void;
  economyBusy: boolean;
  onUpgrade: (itemId: string, jewel: 'bless' | 'soul' | 'life' | 'harmony') => void;
  forgeMessage: string | null;
}

type InventorySection = 'Personaje'|'Recolección'|'Baúl';
const SECTIONS: InventorySection[] = ['Personaje','Recolección','Baúl'];
const SECTION_ICON = {Personaje:Shield,Recolección:Backpack,Baúl:Vault};
const SECTION_SKIN = {Personaje:'equipment',Recolección:'gathering',Baúl:'vault'};

const PAPER_DOLL_SLOTS: Array<{ slot: ItemSlot; label: string; gridArea: string }> = [
  { slot: 'pendant', label: 'Colgante', gridArea: 'col-start-1 row-start-1' },
  { slot: 'helm', label: 'Yelmo', gridArea: 'col-start-2 row-start-1' },
  { slot: 'wings', label: 'Alas / Capa', gridArea: 'col-start-3 row-start-1' },
  { slot: 'weapon', label: 'Arma Der.', gridArea: 'col-start-1 row-start-2' },
  { slot: 'armor', label: 'Armadura', gridArea: 'col-start-2 row-start-2' },
  { slot: 'shield', label: 'Escudo / Izq', gridArea: 'col-start-3 row-start-2' },
  { slot: 'gloves', label: 'Guantes', gridArea: 'col-start-1 row-start-3' },
  { slot: 'pants', label: 'Pantalón', gridArea: 'col-start-2 row-start-3' },
  { slot: 'boots', label: 'Botas', gridArea: 'col-start-3 row-start-3' },
  { slot: 'ring1', label: 'Anillo Izq.', gridArea: 'col-start-1 row-start-4' },
  { slot: 'pet', label: 'Mascota', gridArea: 'col-start-2 row-start-4' },
  { slot: 'ring2', label: 'Anillo Der.', gridArea: 'col-start-3 row-start-4' },
];

export const MuInventoryModal: React.FC<MuInventoryModalProps> = ({
  open,
  character,
  items,
  onClose,
  onOpenStats, onVault, onMovePersonal,
  onEquip,
  onUse,
  onRepair,
  onUpgrade, economyBusy,
  forgeMessage,
}) => {
  const [page,setPage] = useState(0);
  const [personalPage,setPersonalPage]=useState(0);
  const scrollRef=useRef<HTMLDivElement>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [tab,setTab] = useState<InventorySection>('Personaje');
  const [drag, setDrag] = useState<{item:MuItem;x:number;y:number;target?:string}>();
  const [moveMessage,setMoveMessage] = useState('');
  const pointer = useRef<{id:number;x:number;y:number;moved:boolean;heldAt:number;source:InventorySection}|null>(null);
  const moving = useRef(false);
  useEffect(()=>{
    const el=scrollRef.current;
    if(!open || !el)return;
    // Native scroll remains enabled until a stationary press has armed the drag.
    const keepDrag=(event:TouchEvent)=>{
      const p=pointer.current;
      if(p && performance.now()>=p.heldAt && event.cancelable)event.preventDefault();
    };
    el.addEventListener('touchmove',keepDrag,{passive:false});
    return ()=>el.removeEventListener('touchmove',keepDrag);
  },[open]);
  const chooseTab = (next:InventorySection) => {setTab(next);setPage(0);setSelectedId(null);setPreviewId(null);};
  useEffect(()=>{ if(!open) {pointer.current=null;setDrag(undefined);setMoveMessage('');setTab('Personaje');setPage(0);setPersonalPage(0);setSelectedId(null);setPreviewId(null);} },[open]);
  const [vault,setVault] = useState<Awaited<ReturnType<typeof readVault>>>({items:[],wallet:{}});
  useEffect(()=>{
    if (!open) return;
    const sub = liveQuery(()=>readVault(character.id)).subscribe(setVault);
    return ()=>sub.unsubscribe();
  },[open,character.id]);
  if (!open) return null;

  const personalItems = items.filter(it=>!it.isEquipped && !isBeltSupply(it) && it.personalSlot!==undefined && Number.isSafeInteger(it.personalSlot) && it.personalSlot>=0 && it.personalSlot<PERSONAL_BAG_LIMIT);
  const byPersonalSlot = new Map(personalItems.map(it=>[it.personalSlot,it]));
  const equippedBySlot = new Map<ItemSlot, MuItem>();
  const backpackItems: MuItem[] = [];
  for (const it of items) {
    if(isBeltSupply(it))continue;
    if (it.isEquipped && !equippedBySlot.has(it.slot)) {
      equippedBySlot.set(it.slot, it);
    } else {
      if(!Number.isSafeInteger(it.personalSlot) || it.personalSlot!<0 || it.personalSlot!>=PERSONAL_BAG_LIMIT)backpackItems.push(it);
    }
  }

  const visible = tab === 'Personaje' ? [...equippedBySlot.values(),...personalItems] : tab === 'Baúl' ? vault.items : backpackItems;
  const lastPage = Math.max(0,Math.ceil(visible.length/48)-1);
  const activePage = Math.min(page,lastPage);
  const pageItems = visible.slice(activePage*48,(activePage+1)*48);
  const selectedItem = (tab==='Personaje' ? visible : pageItems).find(i=>i.id === selectedId) ?? pageItems[0];
  const req = selectedItem && equipmentRequirements(selectedItem);
  const totalSlots = Math.max(24, Math.ceil(pageItems.length / 8) * 8);

  const getRarityStyle = (it: MuItem) => {
    if (it.rarity === 'ancient') return 'border-sky-400/90 bg-transparent text-sky-200';
    if (it.rarity === 'excellent') return 'border-emerald-400/85 bg-transparent text-emerald-200';
    if (it.enhanceLevel >= 11) return 'border-amber-400/90 bg-transparent text-amber-200';
    return 'border-amber-700/60 bg-transparent text-slate-100';
  };

  const renderSlotIcon = (it: MuItem) => <ItemPortrait item={it} sex={character.sex}/>;

  const dropItem = async (item:MuItem, source:InventorySection, destination:InventorySection, slot?:string, personalSlot?:number) => {
    if (moving.current || economyBusy || (source===destination && source!=='Personaje')) return;
    const equip = destination==='Personaje' && !!slot;
    if(source===destination && equip && item.isEquipped)return;
    if (equip && (item.slot === 'consumable' || (slot && slot !== item.slot) || !canEquip(character,item))) {
      setMoveMessage(item.slot === 'consumable' ? 'Los consumibles no se equipan.' :
        slot && slot !== item.slot ? 'Esa pieza se equipa en otra casilla.' : 'Tu personaje aún no puede equipar esta pieza.');
      return;
    }
    moving.current = true;
    setMoveMessage('');
    try {
      const moved = source === 'Baúl' ? await onVault({item:item.id,equipOnWithdraw:equip,toPersonal:destination==='Personaje' && !equip,personalSlot},false)
        : destination === 'Baúl' ? await onVault({item:item.id,fromEquipment:item.isEquipped},true)
        : equip ? await onEquip(item.id,true) : await onMovePersonal(item.id,destination==='Personaje',personalSlot);
      if (!moved) {setMoveMessage('Ese objeto ya no está disponible para mover.');return;}
      chooseTab(destination);
      setSelectedId(item.id);
    } catch (error) {
      setMoveMessage(error instanceof Error && error.message==='Bolsa personal llena' ? error.message : 'No se pudo mover el objeto. Inténtalo de nuevo.');
    } finally {
      moving.current = false;
    }
  };

  const dragProps = (item?:MuItem): React.HTMLAttributes<HTMLButtonElement> => item ? {
    onPointerDown: e => {
      if (e.button !== 0 || pointer.current) return;
      pointer.current = {id:e.pointerId,x:e.clientX,y:e.clientY,moved:false,heldAt:performance.now()+175,source:tab};
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: e => {
      const state = pointer.current;
      if (state?.id !== e.pointerId) return;
      const distance=Math.hypot(e.clientX-state.x,e.clientY-state.y);
      if(!state.moved && performance.now()<state.heldAt) {
        if(distance>=6)pointer.current=null;
        return;
      }
      state.moved ||= distance >= 8;
      if (!state.moved) return;
      const target = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-inventory-drop]');
      setDrag({item,x:e.clientX,y:e.clientY,target:target?.dataset.inventoryDrop});
    },
    onPointerUp: e => {
      const state = pointer.current;
      if (state?.id !== e.pointerId) return;
      pointer.current = null;
      setDrag(undefined);
      if (!state.moved) {setSelectedId(item.id); return;}
      const target = document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-inventory-drop]');
      const destination = SECTIONS.find(t=>t === target?.dataset.inventoryDrop);
      if (destination) void dropItem(item,state.source,destination,target?.dataset.inventorySlot,
        target?.dataset.personalSlot===undefined ? undefined : Number(target.dataset.personalSlot));
    },
    onPointerCancel: e => {if(pointer.current?.id===e.pointerId){pointer.current=null;setDrag(undefined);}},
    onContextMenu:e=>e.preventDefault(),
    onLostPointerCapture: e => {
      if (pointer.current?.id === e.pointerId) {pointer.current=null; setDrag(undefined);}
    },
    onClick: e => { if(e.detail===0) setSelectedId(item.id); },
  } : {};

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-2 sm:p-4">
      <div data-inventory-view={SECTION_SKIN[tab]} className="kingdom-inventory w-full max-w-4xl max-h-[92vh] flex flex-col rounded-xl border-2 border-amber-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-2.5 bg-gradient-to-r from-[#231912] via-[#191d2b] to-[#121622] border-b border-amber-700/60">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-300">
              Inventario (V) · {character.name} ({classDisplayName(character.classType)} Nv.{character.level})
            </h2>
          </div>
          <button type="button" onClick={onOpenStats} className="ml-auto text-xs text-amber-200 p-2">
            Atributos ({character.unspentPoints} pts)
          </button>
          <button
            onClick={onClose}
            aria-label="Cerrar Inventario"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg bg-[#1d2434] hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {forgeMessage && (
          <div className="px-4 py-2 bg-amber-950/80 border-b border-amber-500/40 text-xs text-amber-200 font-medium">
            {forgeMessage}
          </div>
        )}

        <nav aria-label="Inventarios" className="pack-tabs">
          {SECTIONS.map(t=>{
            const Icon=SECTION_ICON[t];
            return <button key={t} data-inventory-drop={t} className={drag?.target===t?'inventory-drop-active':''}
              aria-pressed={t===tab} onClick={()=>chooseTab(t)}><Icon aria-hidden="true" className="size-4"/>{t}</button>;
          })}
        </nav>
        <div className="bg-stone-950/70 px-3 py-1 text-[11px] text-amber-100">
          Mantén pulsado y arrastra para mover. Desliza enseguida para desplazarte.
          {moveMessage && <p role="status" className="text-amber-300">{moveMessage}</p>}
        </div>
        {drag && <div aria-hidden="true" className="fixed z-[80] pointer-events-none -translate-x-1/2 -translate-y-1/2 rounded-lg border border-amber-200 bg-slate-950/85 p-1"
          style={{left:drag.x,top:drag.y}}>{renderSlotIcon(drag.item)}</div>}
        <div ref={scrollRef} className="flex-1 overflow-y-auto mu-scroll p-3 grid grid-cols-1 md:grid-cols-12 gap-3">
          {tab === 'Personaje' && <div className="md:col-span-7 inventory-tray native-doll rounded-lg p-3">
            <div>
              <div className="text-[11px] font-semibold text-amber-300/90 mb-2 text-center">
                Equipo + Joyería + Mascota ({classDisplayName(character.classType)})
                <span className="mt-1 block text-amber-200 text-xs">{walletKeys.map(k=>walletArt[k].label+': '+character[k].toLocaleString()).join(' · ')}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
              <div className="grid grid-cols-3 grid-rows-4 gap-1.5" aria-label="Equipo puesto">
                {PAPER_DOLL_SLOTS.filter(({slot})=>character.classType!=='DL'||slot!=='shield').map(({ slot, label, gridArea }) => {
                  const eq = equippedBySlot.get(slot);
                  const active = eq && selectedItem?.id === eq.id;
                  return (
                    <button
                      key={slot}
                      {...dragProps(eq)}
                      data-inventory-drop="Personaje" data-inventory-slot={slot} data-inventory-item={eq?.id}
                      className={`${gridArea} min-h-[58px] touch-auto select-none p-1 rounded-lg border text-center flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                        eq ? getRarityStyle(eq) : 'border-slate-800 bg-[#0d121d] text-slate-600'
                      } ${active ? 'item-selected' : ''}`}
                    >
                      {eq ? (
                        <>
                          {renderSlotIcon(eq)}
                          <span className={"text-[9px] font-semibold leading-tight line-clamp-2 "+equipmentNameClass(eq)}>
                            {formatEquipmentName(eq)}
                          </span>
                          <span className="text-[9px] font-mono-tabular text-amber-300">
                            +{eq.enhanceLevel}
                          </span>
                        </>
                      ) : (
                        <span className="text-[9px]">{label}</span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div>
                <h3 className="mb-1 text-[11px] font-bold text-amber-200">Bolsa personal</h3>
                <div className="grid grid-cols-4 gap-1 max-h-64 overflow-y-auto mu-scroll">
                  {Array.from({length:Math.min(16,PERSONAL_BAG_LIMIT-personalPage*16)},(_,j)=>{
                    const i=personalPage*16+j;
                    const it=byPersonalSlot.get(i);
                    return <button type="button" key={i} {...dragProps(it)} data-inventory-drop="Personaje" data-personal-slot={i}
                      data-inventory-item={it?.id} aria-label={it?.name ?? `Casilla personal ${i+1}`}
                      className={`min-h-[38px] overflow-hidden flex items-center justify-center rounded border ${it ? 'touch-auto select-none border-amber-700' : 'border-slate-700 bg-slate-950/60'} ${it && selectedItem?.id===it.id?'item-selected':''}`}>
                      {it && renderSlotIcon(it)}
                    </button>;
                  })}
                </div>
                <div className="flex justify-between gap-1 text-[10px] text-amber-200" aria-label="Páginas de bolsa personal">
                  <button disabled={!personalPage} onClick={()=>setPersonalPage(n=>n-1)}>‹</button>
                  <span>{personalPage+1}/{Math.ceil(PERSONAL_BAG_LIMIT/16)}</span>
                  <button disabled={(personalPage+1)*16>=PERSONAL_BAG_LIMIT} onClick={()=>setPersonalPage(n=>n+1)}>›</button>
                </div>
              </div>
              </div>
            </div>

          </div>}
          <div className={tab==='Personaje' ? "md:col-span-5" : "md:col-span-12"}>
            {tab !== 'Personaje' && <div className="inventory-tray native-bag rounded-lg p-3">
              <h3 className="text-sm mb-2">{tab === 'Baúl' ? 'Baúl compartido de la cuenta' : 'Mochila de recolección'} · {visible.length} lotes</h3>
              <div className="flex flex-wrap gap-2 mb-2">{walletKeys.map(key=>{
                const qty = tab==='Baúl' ? vault.wallet[key] ?? 0 : character[key];
                return <span key={key} className="inline-flex items-center gap-1"><button disabled={!qty} title={tab==='Baúl' ? 'Retirar pila' : 'Depositar pila'} onClick={()=>onVault({currency:key},tab!=='Baúl')} className="realm-button px-2 py-1 text-xs">
                  <img className="inline-block w-6 h-6" src={'./flyff-vagrant/'+walletArt[key].icon} alt=""/> {walletArt[key].label} +{qty}
                </button><button aria-label={'Ver '+walletArt[key].label+' en 3D'} aria-expanded={previewId===key}
                  className="text-xs text-sky-300" onClick={()=>setPreviewId(previewId===key ? null : key)}>3D</button></span>})}</div>
              {walletKeys.map(key => previewId === key && <ShopModel key={key} item={{id:key,name:walletArt[key].label,slot:'consumable',setName:'',enhanceLevel:0}}
                file={walletArt[key].model}/>)}
              {lastPage>0 && <div className="flex gap-3 text-xs pb-2">
                <button disabled={!activePage} onClick={()=>setPage(activePage-1)}>← Anterior</button>
                {activePage+1} / {lastPage+1}
                <button disabled={activePage===lastPage} onClick={()=>setPage(activePage+1)}>Siguiente →</button>
              </div>}
              <div className="grid grid-cols-6 sm:grid-cols-8 gap-1.5">
                {Array.from({ length: totalSlots }).map((_, idx) => {
                  const it = pageItems[idx];
                  const active = it && selectedItem?.id === it.id;
                  return (
                    <button
                      key={idx}
                      {...dragProps(it)}
                      data-inventory-item={it?.id}
                      className={`min-h-[54px] p-1 rounded border flex flex-col items-center justify-center text-center transition-colors ${
                        it
                          ? `${getRarityStyle(it)} touch-auto select-none cursor-pointer`
                          : 'border-slate-800/80 bg-[#0d111a] cursor-default'
                      } ${active ? 'item-selected' : ''}`}
                    >
                      {it && (
                        <>
                          {renderSlotIcon(it)}
                          <span className={"text-[9px] font-semibold leading-tight truncate w-full mt-0.5 "+equipmentNameClass(it)}>
                            {formatEquipmentName(it)}{it.slot === 'consumable' && ` +${it.quantity ?? 1}`}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>}

            {selectedItem && (
              <div className="p-3.5 rounded-lg bg-slate-950/60 border border-amber-500/50 space-y-2">
                <ItemPortrait item={selectedItem} sex={character.sex} large />
                {itemAssets(selectedItem.name)?.appearance && <p className="text-xs text-slate-300">
                  Apariencia: {itemAssets(selectedItem.name)?.appearance}
                </p>}
                <button type="button"
                  onClick={() => setPreviewId(id => id === selectedItem.id ? null : selectedItem.id)}
                  aria-expanded={previewId === selectedItem.id} className="text-xs text-sky-300">
                  {previewId === selectedItem.id ? 'Cerrar vista 3D' : 'Ver modelo 3D'}
                </button>
                {previewId === selectedItem.id &&
                  <ShopModel key={selectedItem.id} item={selectedItem} file={previewModelFile(selectedItem, character.sex)} />}
                <div className="flex items-center justify-between gap-2">
                  <div
                    className={"text-sm font-bold " + equipmentNameClass(selectedItem)}
                  >
                    {formatEquipmentName(selectedItem)} +{selectedItem.slot==='consumable' ? selectedItem.quantity ?? 1 : selectedItem.enhanceLevel}
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400">
                    {selectedItem.isEquipped ? 'Equipado' : tab === 'Baúl' ? 'En baúl' : tab==='Personaje'?'Bolsa personal':'En recolección'} · {selectedItem.legend==='npc'?'LEGENDARIO':selectedItem.legend==='event'?'DE INVASIÓN':selectedItem.rarity.toUpperCase()}
                  </span>
                </div>

                <div className="text-xs text-slate-200 font-mono-tabular">
                  {selectedItem.minDmg > 0 && <span>Daño: {selectedItem.minDmg}~{selectedItem.maxDmg} · </span>}
                  {selectedItem.magicPower > 0 && <span>Magia: +{selectedItem.magicPower} · </span>}
                  {selectedItem.defense > 0 && <span>Defensa: {selectedItem.defense} · </span>}
                  <span>Set: {selectedItem.setName} · Estado: {selectedItem.durability ?? 100}%</span>
                </div>

                {req && selectedItem.slot !== 'consumable' && <div className="text-xs text-amber-200">Requiere: Nv. {req.level}{selectedItem.attributeTotal ? ' · Total '+selectedItem.attributeTotal.toLocaleString()+' puntos' : ''} · FUE {req.str} · AGI {req.agi} · VIT {req.vit} · ENE {req.ene} · CMD {req.cmd}
                  {['weapon','shield'].includes(selectedItem.slot) && selectedItem.classFilter && ' · '+selectedItem.classFilter.join('/')} {['weapon','shield'].includes(selectedItem.slot) && selectedItem.sexFilter && (selectedItem.sexFilter==='male'?' · Masculino':' · Femenino')}</div>}
                <div className="text-xs text-emerald-300">
                  {selectedItem.luck ? 'Suerte (crítico)' : 'Sin Suerte'}
                  {equipmentLifeOptions(selectedItem).map(key => ' · ' + lifeOptions[key][0]).join('')}{selectedItem.excellentOpt ? ` · ${selectedItem.excellentOpt}` : ''}
                </div>

                <div className="text-[11px] text-slate-400">
                  Propietario original: {selectedItem.originalOwner}
                  {selectedItem.sharedFromSession ? ` · Compartido en sala ${selectedItem.sharedFromSession}` : ''}
                </div>

                <div className="flex gap-2 flex-wrap">
                  {SECTIONS.filter(t=>t!==tab).map(t=><button
                    key={t} type="button" className="realm-button p-2 text-sm" disabled={economyBusy}
                    onClick={()=>void dropItem(selectedItem,tab,t)}>Mover a {t}</button>)}
                </div>
                {tab !== 'Baúl' && <><button onClick={onRepair} className="min-h-[40px] rounded bg-emerald-900 px-3 text-sm">Reparar equipo · 1 Penya por punto</button>
                <div className="flex items-center gap-1.5 pt-1 flex-wrap">
                  {selectedItem.recovery && <button onClick={() => onUse(selectedItem.id)}
                    className="min-h-[40px] rounded bg-emerald-800 px-3 text-sm">Usar poción</button>}
                  {selectedItem.slot !== 'consumable' && (
                    <button
                      disabled={!selectedItem.isEquipped && !canEquip(character,selectedItem)}
                      onClick={() => onEquip(selectedItem.id)}
                      className="min-h-[40px] px-3.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
                    >
                      {selectedItem.isEquipped ? 'Retirar' : 'Equipar'}
                    </button>
                  )}
                  <button
                    onClick={() => onUpgrade(selectedItem.id, 'bless')}
                    disabled={economyBusy || !forgeSlots.has(selectedItem.slot) || character.bless <= 0 || selectedItem.enhanceLevel >= 6}
                    className="min-h-[40px] px-3 rounded-lg bg-violet-700 hover:bg-violet-600 disabled:opacity-40 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Hammer className="w-3.5 h-3.5" />
                    +Bendición
                  </button>
                  <button
                    onClick={() => onUpgrade(selectedItem.id, 'soul')}
                    disabled={economyBusy || !forgeSlots.has(selectedItem.slot) || selectedItem.enhanceLevel < 6 || Object.entries(recipe(selectedItem.enhanceLevel,'soul')).some(([k,v]) => character[k as 'soul'|'bless'|'life'|'harmony'] < v) || selectedItem.enhanceLevel >= 13}
                    className="min-h-[40px] px-3 rounded-lg bg-pink-700 hover:bg-pink-600 disabled:opacity-40 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Hammer className="w-3.5 h-3.5" />
                    {selectedItem.enhanceLevel >= 9 && selectedItem.enhanceLevel < 13 ? `+${selectedItem.enhanceLevel+1}: ${selectedItem.enhanceLevel-7} Alma + ${selectedItem.enhanceLevel-7} Bendición + ${selectedItem.enhanceLevel-8} Vida` : '+Alma'}
                  </button>
                  <button
                    onClick={() => onUpgrade(selectedItem.id, 'life')}
                    disabled={economyBusy || !forgeSlots.has(selectedItem.slot) || !!selectedItem.legend || equipmentLifeOptions(selectedItem).length>=4 || character.life <= 0}
                    className="min-h-[40px] px-3 rounded-lg bg-amber-700 hover:bg-amber-600 disabled:opacity-40 text-white font-semibold text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Gem className="w-3.5 h-3.5" />
                    +Vida
                  </button>

                </div></>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
