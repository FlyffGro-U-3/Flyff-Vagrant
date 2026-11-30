import { SHOP_SETS, equipmentNameClass, vendorEquipment, jewelLots, jewelPrices } from '../data/legendarySets';
import { SetPreview } from './SetPreview';
import { itemFits } from '../data/equipmentRules';
import {isBeltSupply} from '../data/supplyBelt';
import { equipmentRequirements } from '../data/equipmentRules';
import { ShopModel } from './ShopModel';
import { ItemPortrait } from './ItemPortrait';
import { itemAssets, previewModelFile } from '../data/itemVisualAssets';
import { ITEM_CATALOG } from '../data/itemCatalog';
import { inventorySellValue } from '../data/itemPricing';
import { getAdminConfigSync } from '../services/adminConfigService';
import React, { useState, useMemo, useEffect } from 'react';
import { Flame, Gem, ShoppingBag, Sparkles, X } from 'lucide-react';
import { MU_CHAOS_WINGS_RECIPES } from '../data/muWorldData';
import type { MuCharacter, MuItem, NpcDef, ShopItemDef } from '../types/game';

const SECTIONS = [
  ['all', 'Todo'], ['sets','30 sets legendarios'], ['weapon', 'Armas'], ['armor', 'Sets y armaduras'], ['shield', 'Escudos'],
  ['wings', 'Alas'], ['pet', 'Mascotas'], ['jewelry', 'Joyería'], ['consumable', 'Consumibles'],
] as const;
type Section = typeof SECTIONS[number][0];
const sectionOf = (item: ShopItemDef) => item.slot === 'shield' ? 'shield' : item.category;

interface NpcShopModalProps {
  open: boolean;
  npc: NpcDef | null;
  character: MuCharacter;
  items: MuItem[];
  statusMessage: string | null;
  onClose: () => void;
  onBuySet: (name:string) => void;
  economyBusy: boolean;
  onBuyItem: (shopItem: ShopItemDef) => void;
  onBuyJewel: (jewel: 'bless' | 'soul' | 'chaos' | 'life' | 'harmony', quantity: number) => void;
  onSellItem: (itemId: string | string[]) => void;
  onChaosMixWing: (tier: 1 | 2 | 3 | 4) => void;
}

export const NpcShopModal: React.FC<NpcShopModalProps> = ({
  open,
  npc,
  character,
  items,
  statusMessage,
  onClose,
  onBuyItem, onBuySet, economyBusy,
  onBuyJewel,
  onSellItem,
  onChaosMixWing,
}) => {
  const [picked,setPicked]=useState<string>();
  const [sale,setSale] = useState<{ids:string[];total:number}|null>(null);
  useEffect(()=>{setPicked(undefined);setSale(null)},[open,npc?.id,character.id]);
  const [setIndex,setSetIndex] = useState(0);
  const [previewSex,setPreviewSex] = useState(character.sex);
  const [section, setSection] = useState<Section>('all');
  const [preview,setPreview]=useState<string|null>(null);
  const [tab, setTab] = useState<'buy' | 'jewels' | 'sell' | 'chaos'>(
    npc?.role === 'chaos_goblin' ? 'chaos' : 'buy',
  );

  const [quantity,setQuantity] = React.useState(1);
  const catalogForNpc = useMemo(()=>{
    if (!open || !npc) return [];

  const priceMultiplier = Number(getAdminConfigSync().items.priceMultiplier);
  const customStock = npc.stock;
  return ITEM_CATALOG
    .filter(item => {
      if (item.id === 'flyff_heal_pack') return true;
      if (item.dropExclusive) return false;
      if (!itemFits(character,item)) return false;
      if (item.legend==='npc') return true;
      if (item.vendorIds?.length) return item.vendorIds.includes(npc.id) &&
        (!customStock || Object.hasOwn(customStock, item.id));
      if (item.sourceLevel !== undefined && !item.vendorRoles.length) return false;
      if (item.fixedPrice) return item.vendorRoles.includes(npc.role) &&
        (!customStock || Object.hasOwn(customStock, item.id));
      if (customStock) return Object.hasOwn(customStock, item.id) &&
        Number.isSafeInteger(customStock[item.id]) && customStock[item.id] >= 0;
      return item.vendorRoles.includes(npc.role) || npc.role === 'guard';
    })
    .map(item => ({ ...item, zenCost: item.fixedPrice ? item.zenCost : customStock?.[item.id] ??
      Math.round(item.zenCost * (Number.isFinite(priceMultiplier) && priceMultiplier >= 0 ? priceMultiplier : 1)) })).map(vendorEquipment);
  },[open,npc,character.sex,character.classType]);
  if (!open || !npc) return null;
  const availableSections = SECTIONS.filter(([id]) => id === 'all' || id === 'sets' || catalogForNpc.some(item => sectionOf(item) === id));
  const selectedSection = availableSections.some(([id]) => id === section) ? section : 'all';
  const featured = SHOP_SETS[setIndex];
  const setCost = featured.pieces.reduce((sum,item)=>sum+item.zenCost,0);
  const visibleStock = selectedSection==='sets' ? [] : catalogForNpc.filter(item => selectedSection === 'all' || sectionOf(item) === selectedSection);
  const sellableItems = items.filter((i) => !i.isEquipped && !isBeltSupply(i));

  const jewelOffers: Array<{
    key: 'bless' | 'soul' | 'chaos' | 'life' | 'harmony';
    name: string;
    cost: number;
    desc: string;
    color: string;
  }> = [
    { key: 'bless', name: 'Jewel of Bless', cost: jewelPrices.bless, desc: 'Mejora hasta +6', color: 'text-violet-300' },
    { key: 'soul', name: 'Jewel of Soul', cost: jewelPrices.soul, desc: 'Hasta +9; combinar joyas para +10 a +13', color: 'text-pink-300' },
    { key: 'life', name: 'Jewel of Life', cost: jewelPrices.life, desc: 'Añade opciones o pierde una al azar', color: 'text-amber-300' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-2 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-slate-950/80 border-2 border-amber-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#171d2c] border-b border-amber-700/50">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-300">
              {npc.name} · {npc.title}
            </h2>
            <p className="text-[11px] font-mono-tabular text-slate-300">
              <img src="./flyff-vagrant/ui/items/zen.webp" width={20} height={16} className="inline-block mr-1 rounded-sm" alt="" />Zen: {character.zen.toLocaleString()} · Bless {character.bless} · Soul {character.soul} · Life {character.life}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar NPC"
            className="min-h-[40px] min-w-[40px] rounded-lg bg-[#1e2639] hover:bg-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 border-b border-slate-800 bg-[#0a0e17] text-xs font-semibold">
          <button
            onClick={() => setTab('buy')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'buy' ? 'bg-amber-600/20 text-amber-300 border-b-2 border-amber-500' : 'text-slate-400'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            Comprar
          </button>
          <button
            onClick={() => setTab('jewels')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'jewels' ? 'bg-amber-600/20 text-amber-300 border-b-2 border-amber-500' : 'text-slate-400'
            }`}
          >
            <Gem className="w-3.5 h-3.5" />
            Joyas
          </button>
          <button
            onClick={() => setTab('sell')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'sell' ? 'bg-amber-600/20 text-amber-300 border-b-2 border-amber-500' : 'text-slate-400'
            }`}
          >
            Vender ({sellableItems.length})
          </button>
          <button
            onClick={() => setTab('chaos')}
            className={`min-h-[42px] inline-flex items-center justify-center gap-1 cursor-pointer ${
              tab === 'chaos' ? 'bg-rose-600/20 text-amber-300 border-b-2 border-rose-500' : 'text-slate-400'
            }`}
          >
            <Flame className="w-3.5 h-3.5 text-rose-400" />
            Forja de alas
          </button>
        </div>

        {statusMessage && (
          <div className="px-4 py-2 bg-amber-950/75 border-b border-amber-500/40 text-xs text-amber-200">
            {statusMessage}
          </div>
        )}

        <div className="flex-1 overflow-y-auto mu-scroll p-3 sm:p-4 space-y-2.5">
          {tab === 'buy' && (
            <>
            <nav aria-label="Categorías de tienda" className="flex flex-wrap gap-1.5">
              {availableSections.map(([id, label]) => <button key={id} onClick={() => { setSection(id); setPreview(null); }}
                aria-pressed={selectedSection === id}
                className={`rounded border border-amber-700/60 px-2 py-1.5 text-xs ${selectedSection === id ? 'bg-amber-700 text-white' : 'text-slate-300'}`}
              >{label}</button>)}
            </nav>
            {selectedSection==='sets' && <section aria-label="Sets completos" className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded border border-violet-500/60 p-3">
                <label className="block text-xs">Elige uno de los 30 sets completos
                  <select className="mt-1 block w-full bg-slate-900 p-2" value={setIndex} onChange={e=>setSetIndex(Number(e.target.value))}>
                    {SHOP_SETS.map((set,i)=><option key={set.name} value={i}>{set.name}</option>)}
                  </select>
                </label>
                <div className="flex gap-2 text-xs">
                  <button className="realm-button p-2" aria-pressed={previewSex==='male'} onClick={()=>setPreviewSex('male')}>Modelo masculino</button>
                  <button className="realm-button p-2" aria-pressed={previewSex==='female'} onClick={()=>setPreviewSex('female')}>Modelo femenino</button>
                </div>
                <SetPreview key={featured.name+previewSex} set={featured} sex={previewSex}/>
              </div>
              <div className="rounded border border-violet-500/60 p-3 text-sm">
                <h3 className="legend-npc font-bold">{featured.name} +0</h3>
                <p>Nv. {featured.pieces[0].requiredLevel} · {featured.pieces[0].attributeTotal.toLocaleString()} puntos de atributos · {featured.pieces[0].element}</p>
                <ul className="my-2 text-xs text-emerald-300">{featured.pieces[0].excellentOpt.split(' · ').map(opt=><li key={opt}>{opt}</li>)}</ul>
                <ul className="mb-2 text-xs">{featured.pieces.map(p=><li key={p.id} className="flex justify-between gap-2 py-1">
                  <span className="legend-npc">{p.name}</span>
                  <button className="realm-button px-2" disabled={economyBusy||character.zen<p.zenCost} onClick={()=>onBuyItem(p)}>{p.zenCost.toLocaleString()} Zen</button>
                </li>)}</ul>
                <button className="realm-button w-full p-2" disabled={economyBusy||character.zen<setCost} onClick={()=>onBuySet(featured.name)}>Comprar set completo · {setCost.toLocaleString()} Zen</button>
              </div>
            </section>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleStock.map((s) => (
                <div
                  key={s.id} data-picked={picked===String(s.id)} onClick={()=>setPicked(String(s.id))} onFocus={()=>setPicked(String(s.id))}
                  className={`p-3 rounded-lg border flex flex-col justify-between gap-2 ${
                    s.rarity === 'ancient'
                      ? 'bg-sky-950/35 border-sky-500/60'
                      : s.rarity === 'excellent'
                        ? 'bg-emerald-950/30 border-emerald-500/50'
                        : 'bg-slate-900/55 border-slate-800'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-20 shrink-0 grid place-items-center rounded-md bg-transparent">
                      <ItemPortrait item={s} sex={character.sex} large />
                    </div>
                    <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-bold ${equipmentNameClass(s)}`}>
                        {s.name.replace(/ \+\d+$/, '')} {s.quantity ? '×' + s.quantity : '+' + s.enhanceLevel}
                      </span>
                      <span className="text-[10px] font-mono-tabular uppercase text-slate-300">
                        {s.legend==='npc'?'Legendario':s.rarity}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono-tabular text-slate-300 mt-1">
                      {s.minDmg > 0 && `Daño ${s.minDmg}~${s.maxDmg} · `}
                      {s.magicPower > 0 && `Magia +${s.magicPower} · `}
                      {s.defense > 0 && `Def +${s.defense}`}
                    </div>
                    {itemAssets(s.name)?.appearance && <div className="text-[11px] text-slate-300">Apariencia: {itemAssets(s.name)?.appearance}</div>}
                    {s.slot !== 'consumable' && <div className="text-[11px] text-amber-200">Requiere: {s.attributeTotal ? s.attributeTotal.toLocaleString()+' puntos totales · ' : ''}{Object.entries(equipmentRequirements(s)).map(([key,n])=>({level:'Nv.',str:'FUE',agi:'AGI',vit:'VIT',ene:'ENE',cmd:'CMD'}[key]+' '+n)).join(' · ')}</div>}
                    {s.setName && <div className="mt-1 text-[11px] text-slate-300">Conjunto: {s.setName}</div>}
                    {['weapon','shield'].includes(s.slot) && s.classFilter?.length ? <div className="mt-1 text-[11px] text-slate-300">Clases: {s.classFilter.join(', ')}</div> : null}
                    {s.luck && <div className="text-[11px] text-amber-300">Suerte</div>}
                    <div className="text-[11px] text-emerald-300 mt-0.5">{s.excellentOpt}</div>
                    </div>
                  </div>
                  <button className="text-xs text-sky-300 text-left py-1" aria-expanded={preview===s.id}
                      onClick={()=>setPreview(preview===s.id ? null : s.id)}>{preview===s.id ? 'Cerrar vista 3D' : 'Ver modelo 3D'}</button>
                    {preview===s.id && <ShopModel key={s.id} item={s} file={previewModelFile(s, character.sex)} />}
                  <button
                    onClick={() => onBuyItem(s)}
                    disabled={economyBusy || character.zen < s.zenCost}
                    className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Comprar ({s.zenCost.toLocaleString()} Zen)
                  </button>
                </div>
              ))}
            </div>
            </>
          )}

          {tab === 'jewels' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="col-span-full">Unidades por compra: <select className="bg-slate-900 p-2" value={quantity} onChange={e=>setQuantity(Number(e.target.value))}>{jewelLots.map(n=><option key={n}>{n}</option>)}</select></label>
              {jewelOffers.map((j) => (
                <div
                  key={j.key} data-picked={picked===String(j.key)} onClick={()=>setPicked(String(j.key))} onFocus={()=>setPicked(String(j.key))}
                  className="p-3 rounded-lg bg-slate-900/55 border border-slate-800 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className={`flex items-center gap-2 text-xs font-bold ${j.color}`}><img alt="" width={32} height={32} src={`./flyff-vagrant/ui/items/jewel-${j.key}.webp`} />{j.name}</div>
                    <div className="text-[11px] text-slate-400">{j.desc}</div>
                    <button className="text-xs text-sky-300" aria-expanded={preview===j.key}
                      onClick={()=>setPreview(preview===j.key?null:j.key)}>{preview===j.key?'Cerrar vista 3D':'Ver modelo 3D'}</button>
                    {preview===j.key && <ShopModel key={j.key} item={{id:j.key,name:j.name,slot:'consumable',enhanceLevel:0,setName:''}} file={'../openmu/models/drop_'+j.key+'.glb'}/>}
                  </div>
                  <button
                    onClick={() => onBuyJewel(j.key, quantity)}
                    disabled={economyBusy || character.zen < j.cost * quantity}
                    className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                  >
                    {quantity} × {j.cost.toLocaleString()} = {(quantity*j.cost).toLocaleString()} Zen
                  </button>
                </div>
              ))}
            </div>
          )}

          {tab === 'sell' && (
            <div className="space-y-2">
              {sellableItems.length > 0 && <button className="realm-button p-2" onClick={()=>{
                const ids = sellableItems.map(i=>i.id);
                const total = sellableItems.reduce((n,i)=>n+inventorySellValue(i),0);
                setSale({ids,total});
              }}>Vender toda la mochila</button>}
              {sale && <div role="group" aria-label="Confirmar venta" className="realm-board p-3 text-sm">
                ¿Vender los {sale.ids.length} lotes seleccionados por {sale.total.toLocaleString()} Zen?
                <button className="realm-button px-3 py-1 mx-2" onClick={()=>{onSellItem(sale.ids);setSale(null)}}>Sí, vender</button>
                <button className="realm-button px-3 py-1" onClick={()=>setSale(null)}>Cancelar</button>
              </div>}
              {sellableItems.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No tienes ítems sin equipar en la mochila para vender.
                </div>
              ) : (
                sellableItems.map((it) => {
                  const val = inventorySellValue(it);
                  return (
                    <div
                      key={it.id} data-picked={picked===String(it.id)} onClick={()=>setPicked(String(it.id))} onFocus={()=>setPicked(String(it.id))}
                      className="p-3 rounded-lg bg-slate-900/55 border border-slate-800 flex items-center justify-between gap-2"
                    >
                      <ItemPortrait item={it} sex={character.sex} />
                      <div className="flex-1">
                        <div className="text-xs font-bold text-slate-100">
                          {it.name} +{it.slot === 'consumable' ? it.quantity ?? 1 : it.enhanceLevel}
                        </div>
                        <div className="text-[11px] text-slate-400">{it.setName}</div>
                      </div>
                      <button
                        onClick={() => {setSale(null);onSellItem(it.id)}}
                        className="min-h-[38px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
                      >
                        Vender (+{val.toLocaleString()} Zen)
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'chaos' && (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-[#14111d] border border-rose-500/40 text-xs text-slate-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                <span>
                  Combina Joyas y Zen para forjar Alas Evo 1, Evo 2, Evo 3 y Evo 4 para tu clase ({character.classType}).
                </span>
              </div>

              {MU_CHAOS_WINGS_RECIPES.map((rec) => (
                <div
                  key={rec.tier} data-picked={picked===String(rec.tier)} onClick={()=>setPicked(String(rec.tier))} onFocus={()=>setPicked(String(rec.tier))}
                  className="p-4 rounded-xl bg-slate-900/55 border border-amber-600/50 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ItemPortrait item={{slot:'wings',name:rec.wingNames[character.classType],enhanceLevel:rec.enhanceLevel}} sex={character.sex}/>
                    <span className="text-sm font-bold text-amber-300">{rec.title}</span>
                    <span className="text-xs font-mono-tabular text-emerald-300">
                      {rec.wingNames[character.classType]} (+{rec.enhanceLevel})
                    </span>
                  </div>
                  <div className="text-[11px] font-mono-tabular text-sky-300">
                    Stats: ATK +{rec.minDmg}~{rec.maxDmg} · DEF +{rec.defense} · Magia +{rec.magicPower} · {rec.scaleLabel}
                  </div>
                  <div className="text-[11px] text-emerald-300">{rec.excellentOpt}</div>
                  <div className="text-xs font-mono-tabular text-slate-300">
                    Costo: {rec.blessCost} Bless · {rec.soulCost} Soul · {rec.chaosCost} Life ·{' '}
                    {rec.zenCost.toLocaleString()} Zen
                  </div>
                  <button
                    onClick={() => onChaosMixWing(rec.tier)}
                    className="w-full min-h-[42px] rounded-lg bg-gradient-to-r from-rose-600 to-amber-600 hover:from-rose-500 hover:to-amber-500 text-white font-bold text-xs cursor-pointer"
                  >
                    Combinar Alas Evo {rec.tier} (100% Seguro)
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
