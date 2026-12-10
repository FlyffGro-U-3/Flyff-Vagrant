import { companionPortrait } from '../data/companionGear';
import { SHOP_SETS, equipmentNameClass, jewelLots, jewelPrices } from '../data/legendarySets';
import { SetPreview } from './SetPreview';
import {isBeltSupply, SUPPLY_PACK_OPTIONS, supplyPackage} from '../data/supplyBelt';
import { equipmentRequirements } from '../data/equipmentRules';
import { ShopModel } from './ShopModel';
import { ItemPortrait } from './ItemPortrait';
import { armorModelFile, itemAssets, previewModelFile } from '../data/itemVisualAssets';
import { inventorySellValue } from '../data/itemPricing';
import { getAdminConfigSync } from '../services/adminConfigService';
import React, { useState, useMemo, useEffect } from 'react';
import { Flame, Gem, ShoppingBag, X } from 'lucide-react';
import { npcStock } from '../data/npcCommerce';
import { classIdentity } from '../data/classIdentity';
import { walletArt } from '../data/walletArt';
import { canCraftWing, canSacrificeForWing, isWingForgeCatalyst, wingCraftCost, wingCraftNames, wingCraftOffer } from '../data/wingCraft';
import type { HeroClass, MuCharacter, MuItem, NpcDef, ShopItemDef } from '../types/game';

const SECTIONS = [
  ['all', 'Todo'], ['sets','SET'], ['weapon', 'Armas'], ['armor', 'Sets y armaduras'], ['shield', 'Escudos'],
  ['wings', 'Alas'], ['pet', 'Mascotas'], ['jewelry', 'Joyería'], ['consumable', 'Consumibles'],
] as const;
type Section = typeof SECTIONS[number][0];
const BLACKSMITH_SECTIONS: ReadonlyArray<readonly [Section,string]> = [
  ['sets','SET'], ['weapon','Armas'], ['shield','Escudos'], ['jewelry','Joyería'],
];
const CLASS_ORDER: HeroClass[] = ['DK','DW','ELF','DL','MG'];
const sectionOf = (item: ShopItemDef) => item.slot === 'shield' ? 'shield' :
  ['pendant','ring1','ring2'].includes(item.slot) ? 'jewelry' : item.category;

interface NpcShopModalProps {
  open: boolean;
  npc: NpcDef | null;
  character: MuCharacter;
  items: MuItem[];
  statusMessage: string | null;
  onClose: () => void;
  onBuySet: (name:string) => void;
  economyBusy: boolean;
  onBuyItem: (shopItem: ShopItemDef, packs?:number) => void;
  onBuyJewel: (jewel: 'bless' | 'soul' | 'chaos' | 'life' | 'harmony', quantity: number) => void;
  onSellItem: (itemId: string | string[]) => void;
  onChaosMixWing: (variant:number, sacrificeId:string, catalystId:string) => void;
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
  const [setName,setSetName] = useState('');
  const [previewSex,setPreviewSex] = useState(character.sex);
  const [section, setSection] = useState<Section>('all');
  const [browsedClass,setBrowsedClass] = useState<HeroClass>(character.classType);
  const [preview,setPreview]=useState<string|null>(null);
  const tabs = npc?.role === 'chaos_goblin' ? ['chaos'] as const : npc?.role === 'jewels' ? ['jewels'] as const :
    npc?.role === 'blacksmith' ? ['buy','sell'] as const : ['buy'] as const;
  const [requestedTab,setTab] = useState<'buy'|'sell'>('buy');
  const tab = (tabs as readonly string[]).includes(requestedTab) ? requestedTab : tabs[0];
  const [quantity,setQuantity] = useState(1);
  const [supplyPacks,setSupplyPacks] = useState(1);
  const [sacrifice,setSacrifice] = useState('');
  const [catalyst,setCatalyst] = useState('');
  useEffect(()=>{
    setTab('buy');setSection(npc?.role==='blacksmith'?'sets':'all');setBrowsedClass(character.classType);
    setPreviewSex(character.sex);setSetName('');setPreview(null);setSacrifice('');setCatalyst('');setSupplyPacks(1);
  },[open,npc?.id,character.id,character.classType,character.sex,npc?.role]);
  const catalogForNpc = useMemo(()=>open && npc ?
    npcStock(npc,{classType:npc.role==='blacksmith'?browsedClass:character.classType,sex:character.sex},
      Number(getAdminConfigSync().items.priceMultiplier)) : [],[open,npc,character.sex,character.classType,browsedClass]);
  if (!open || !npc) return null;
  const blacksmith = npc.role==='blacksmith';
  const availableSections = blacksmith ? BLACKSMITH_SECTIONS : SECTIONS.filter(([id])=>id==='all'||catalogForNpc.some(item=>sectionOf(item)===id));
  const selectedSection = availableSections.some(([id]) => id === section) ? section : blacksmith ? 'sets' : 'all';
  const classSets = SHOP_SETS.filter(set => set.cls === browsedClass);
  const featured = classSets.find(set => set.name === setName) ?? classSets[0];
  const setCost = featured.pieces.reduce((sum,item)=>sum+item.zenCost,0);
  const visibleStock = selectedSection==='sets' ? [] : catalogForNpc.filter(item => selectedSection === 'all' || sectionOf(item) === selectedSection);
  const petShop = npc.role === 'pets';
  const sellableItems = items.filter((i) => !i.isEquipped && !isBeltSupply(i));

  const jewelOffers: Array<{
    key: 'bless' | 'soul' | 'life';
    cost: number;
    desc: string;
    color: string;
  }> = [
    { key: 'bless', cost: jewelPrices.bless, desc: 'Mejora hasta +6', color: 'text-violet-300' },
    { key: 'soul', cost: jewelPrices.soul, desc: 'Hasta +9; combinar joyas para +10 a +13', color: 'text-pink-300' },
    { key: 'life', cost: jewelPrices.life, desc: 'Añade opciones o pierde una al azar', color: 'text-amber-300' },
  ];

  const modelPreview = (item: Pick<MuItem, 'id' | 'name' | 'slot' | 'setName' | 'enhanceLevel' | 'element'>, file?: string) => (
    <>
      <button type="button" className="block text-xs text-sky-300 py-1" aria-expanded={preview===item.id}
        aria-label={(preview===item.id ? 'Cerrar vista 3D de ' : 'Ver modelo 3D de ') + item.name}
        onClick={()=>setPreview(preview===item.id ? null : item.id)}>
        {preview===item.id ? 'Cerrar vista 3D' : 'Ver modelo 3D'}
      </button>
      {preview===item.id && <ShopModel key={item.id} item={item} file={file}/>}
    </>
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/35 p-2 sm:p-4">
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-xl bg-slate-950/80 border-2 border-amber-700/80 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-[#171d2c] border-b border-amber-700/50">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-amber-300">
              {npc.name} · {npc.title}
            </h2>
            <p className="text-[11px] font-mono-tabular text-slate-300">
              <img src="./flyff-vagrant/ui/items/zen.webp" width={20} height={16} className="inline-block mr-1 rounded-sm" alt="" />Penya: {character.zen.toLocaleString()} · Bless {character.bless} · Soul {character.soul} · Life {character.life}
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

        <nav aria-label="Servicios del NPC" className="flex border-b border-slate-800 text-xs">
          {tabs.map(id=> {
            const [Icon,label] = id==='jewels' ? [Gem,'Joyas'] : id==='chaos' ? [Flame,'Forja de alas'] :
              [ShoppingBag,id==='sell' ? 'Vender' : 'Comprar'];
            return <button type="button" key={id} aria-pressed={tab===id}
              className="realm-button min-h-[42px] flex-1 inline-flex items-center justify-center gap-2"
              onClick={()=>{if(id==='buy'||id==='sell')setTab(id)}}>
              <Icon className="w-4 h-4"/>{label}
            </button>;
          })}
        </nav>

        {statusMessage && (
          <div className="px-4 py-2 bg-amber-950/75 border-b border-amber-500/40 text-xs text-amber-200">
            {statusMessage}
          </div>
        )}

        <div className="flex-1 overflow-y-auto mu-scroll p-3 sm:p-4 space-y-2.5">
          {tab === 'buy' && (
            <>
            {!petShop && <nav aria-label="Categorías de tienda" className="flex flex-wrap gap-1.5">
              {availableSections.map(([id, label]) => <button key={id} onClick={() => { setSection(id); setPreview(null); }}
                aria-pressed={selectedSection === id}
                className={`rounded border border-amber-700/60 px-2 py-1.5 text-xs ${selectedSection === id ? 'bg-amber-700 text-white' : 'text-slate-300'}`}
              >{label}</button>)}
            </nav>}
            {blacksmith && <>
              <nav aria-label="Clases de personaje" className="flex flex-wrap gap-1.5">
                {CLASS_ORDER.map(cls=><button key={cls} type="button" aria-pressed={browsedClass===cls}
                  onClick={()=>{setBrowsedClass(cls);setSetName('');setPreview(null);setPicked(undefined);}}
                  className={`rounded border px-2 py-2 text-xs ${browsedClass===cls ? 'border-teal-300 bg-teal-900 text-white' : 'border-slate-600 text-slate-200'}`}>
                  {classIdentity[cls].title}
                </button>)}
              </nav>
              <p className="text-xs text-amber-200">{classIdentity[browsedClass].specialty}
                {browsedClass==='DL' && ' · Equipo para ambos puños'}
              </p>
            </>}
            {npc.role==='potion' && <label className="block text-sm">Paquetes de comida o curas
              <select className="ml-2 rounded bg-slate-900 p-2" value={supplyPacks} onChange={e=>setSupplyPacks(Number(e.target.value))}>
                {SUPPLY_PACK_OPTIONS.map(n=><option key={n} value={n}>{n}</option>)}
              </select>
            </label>}
            {selectedSection==='sets' && npc.stock && <p>Los sets completos no están disponibles en esta tienda.</p>}
            {selectedSection==='sets' && !npc.stock && <>
              <section aria-label={'Sets de '+classIdentity[browsedClass].title} className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {classSets.map(set=>{
                  const armor=set.pieces.find(piece=>piece.slot==='armor')!;
                  const photo=armorModelFile(armor,previewSex)?.split('/').pop()?.replace(/\.glb$/,'.webp');
                  return <button type="button" key={set.name} aria-pressed={featured.name===set.name}
                    onClick={()=>{setSetName(set.name);setPreview(null);}}
                    className={`rounded border p-2 text-left text-xs ${featured.name===set.name?'border-amber-300 bg-amber-950/50':'border-slate-700 bg-slate-950/50'}`}>
                    {photo && <img src={`./flyff-vagrant/ui/conjuntos/${photo}`} alt="" loading="lazy" className="w-full h-24 object-contain"/>}
                    <span>{set.name}</span>
                  </button>;
                })}
              </section>
              <section aria-label="Sets completos" className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-2 rounded border border-violet-500/60 p-3">
                <div className="flex gap-2 text-xs">
                  <button className="realm-button p-2" aria-pressed={previewSex==='male'} onClick={()=>setPreviewSex('male')}>Modelo masculino</button>
                  <button className="realm-button p-2" aria-pressed={previewSex==='female'} onClick={()=>setPreviewSex('female')}>Modelo femenino</button>
                </div>
                <SetPreview key={featured.name+previewSex} set={featured} sex={previewSex}/>
              </div>
              <div className="rounded border border-violet-500/60 p-3 text-sm">
                <h3 className="legend-npc font-bold">{featured.name} +0</h3>
                <p>Level {featured.pieces[0].requiredLevel} · {featured.pieces[0].attributeTotal.toLocaleString()} puntos de atributos · {featured.pieces[0].element}</p>
                <ul className="my-2 text-xs text-emerald-300">{featured.pieces[0].excellentOpt.split(' · ').map(opt=><li key={opt}>{opt}</li>)}</ul>
                <ul className="mb-2 text-xs">{featured.pieces.map(p=><li key={p.id} className="flex justify-between gap-2 py-1">
                  <div className="min-w-0 flex-1">
                    <span className="legend-npc flex items-center gap-2"><ItemPortrait item={p} sex={previewSex}/>{p.name}</span>
                    {modelPreview(p, previewModelFile(p, previewSex))}
                  </div>
                  <button className="realm-button self-start px-2 py-2" disabled={economyBusy||character.zen<p.zenCost} onClick={()=>onBuyItem(p)}>{p.zenCost.toLocaleString()} Penya</button>
                </li>)}</ul>
                <button className="realm-button w-full p-2" disabled={economyBusy||character.zen<setCost} onClick={()=>onBuySet(featured.name)}>Comprar set completo · {setCost.toLocaleString()} Penya</button>
              </div>
            </section></>}
            {blacksmith && selectedSection==='shield' && !visibleStock.length && <p>
              {browsedClass==='DL' ? 'Force Master usa dos guanteletes y no utiliza escudos.' : 'No hay escudos disponibles para esta clase.'}
            </p>}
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
                  {petShop && <img src={companionPortrait(s.name)} alt={s.name} loading="lazy" width={384} height={384}
                    className="w-full h-32 object-contain rounded-lg bg-gradient-to-b from-sky-950/60 to-slate-950/65" />}
                  <div className="flex items-start gap-3">
                    {!petShop && <div className="w-20 h-20 shrink-0 grid place-items-center rounded-md bg-transparent">
                      <ItemPortrait item={s} sex={character.sex} large />
                    </div>}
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
                    {s.slot !== 'consumable' && <div className="text-[11px] text-amber-200">Requiere: {s.attributeTotal ? s.attributeTotal.toLocaleString()+' puntos totales · ' : ''}{Object.entries(equipmentRequirements(s)).map(([key,n])=>({level:'Level',str:'FUE',agi:'AGI',vit:'VIT',ene:'ENE',cmd:'CMD'}[key]+' '+n)).join(' · ')}</div>}
                    {s.setName && <div className="mt-1 text-[11px] text-slate-300">Conjunto: {s.setName}</div>}
                    {['weapon','shield'].includes(s.slot) && s.classFilter?.length ? <div className="mt-1 text-[11px] text-slate-300">Clases: {s.classFilter.map(cls=>classIdentity[cls].title).join(', ')}</div> : null}
                    {s.luck && <div className="text-[11px] text-amber-300">Suerte</div>}
                    <div className="text-[11px] text-emerald-300 mt-0.5">{s.excellentOpt}</div>
                    </div>
                  </div>
                  {modelPreview(s, previewModelFile(s, character.sex))}
                  <button
                    onClick={() => onBuyItem(s,npc.role==='potion' && isBeltSupply(s) ? supplyPacks : 1)}
                    disabled={economyBusy || character.zen < (npc.role==='potion' && isBeltSupply(s) ? s.zenCost*supplyPacks : s.zenCost)}
                    className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    {npc.role==='potion' && isBeltSupply(s) ? (()=>{const pack=supplyPackage(s,supplyPacks)!;return `Comprar ×${pack.quantity} (${pack.zenCost.toLocaleString()} Penya)`;})() : `Comprar (${s.zenCost.toLocaleString()} Penya)`}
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
                  className="p-3 rounded-lg bg-slate-900/55 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center gap-3">
                    <img alt="" width={80} height={80} className="h-20 w-20 shrink-0 object-contain"
                      src={'./flyff-vagrant/'+walletArt[j.key].icon} />
                    <div>
                      <div className={`text-sm font-bold ${j.color}`}>{walletArt[j.key].label}</div>
                      <div className="text-xs text-slate-300">{j.desc}</div>
                    </div>
                  </div>
                  {modelPreview({id:j.key,name:walletArt[j.key].label,slot:'consumable',enhanceLevel:0,setName:''},walletArt[j.key].model)}
                  <button
                    onClick={() => onBuyJewel(j.key, quantity)}
                    disabled={economyBusy || character.zen < j.cost * quantity}
                    className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                  >
                    {quantity} × {j.cost.toLocaleString()} = {(quantity*j.cost).toLocaleString()} Penya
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
                ¿Vender los {sale.ids.length} lotes seleccionados por {sale.total.toLocaleString()} Penya?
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
                        Vender (+{val.toLocaleString()} Penya)
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'chaos' && (
            <section className="space-y-4 text-sm">
              <p>Forja alas +0 por {wingCraftCost.soul} Soul · {wingCraftCost.bless} Bless · {wingCraftCost.life} Life · {wingCraftCost.zen.toLocaleString()} Penya y dos piezas.</p>
              {([{label:'Objeto para sacrificar',selected:sacrifice,set:setSacrifice,filter:(i:MuItem)=>i.id!==catalyst && canSacrificeForWing(i,character.id)},
                {label:'Pieza de tienda +13',selected:catalyst,set:setCatalyst,filter:(i:MuItem)=>i.id!==sacrifice && isWingForgeCatalyst(i,character.id)}]).map(group=>{
                const choices=items.filter(group.filter);
                return <fieldset key={group.label} className="rounded border border-amber-900/70 p-2">
                  <legend className="px-1 text-amber-200">{group.label}</legend>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 max-h-36 overflow-auto">
                    {choices.map(i=><button type="button" key={i.id} aria-pressed={group.selected===i.id}
                      className="realm-button grid place-items-center px-1 py-2 aria-pressed:border-amber-300 aria-pressed:bg-amber-900"
                      onClick={()=>group.set(group.selected===i.id?'':i.id)}>
                      <ItemPortrait item={i} sex={character.sex}/><span className="text-xs">{i.name} +{i.enhanceLevel}</span>
                    </button>)}
                  </div>
                  {!choices.length && <p className="text-xs text-stone-300">No tienes piezas disponibles para esta casilla.</p>}
                </fieldset>;
              })}
              <div className="grid gap-3 sm:grid-cols-2" aria-label="Alas para forjar">
                {wingCraftNames.map((name,variant)=>{
                  const wing=wingCraftOffer(variant)!;
                  return <article key={name} className="rounded-lg border border-amber-800/80 bg-slate-900/60 p-3 space-y-2">
                    <div className="grid h-28 place-items-center rounded bg-gradient-to-b from-sky-950/60 to-slate-950">
                      <ItemPortrait item={wing} sex={character.sex} large/>
                    </div>
                    <h3 className="font-semibold text-amber-200">{name} +0</h3>
                    {modelPreview(wing, previewModelFile(wing, character.sex))}
                    <p className="text-xs">Daño {wing.minDmg}–{wing.maxDmg} · DEF +{wing.defense} · Magia +{wing.magicPower}</p>
                    <p className="text-xs text-emerald-300">{wing.excellentOpt}</p>
                    <button className="realm-button w-full min-h-10" disabled={economyBusy ||
                      !canCraftWing(character,items.find(i=>i.id===sacrifice),items.find(i=>i.id===catalyst))}
                      onClick={()=>onChaosMixWing(variant,sacrifice,catalyst)}>Forjar {name}</button>
                  </article>;
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
