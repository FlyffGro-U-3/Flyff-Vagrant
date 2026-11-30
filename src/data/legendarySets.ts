import { ARTISAN_CATALOG, EVENT_SET_SUFFIX } from './artisanEquipment.ts';
import type { HeroClass, MuItem, ShopItemDef } from '../types/game.ts';

export const SET_SLOTS = ['helm','armor','gloves','pants','boots','weapon','shield','pendant','ring1','ring2'] as const;
const elements = ['Luz','Viento','Tierra','Sombra','Agua','Fuego'];
const families = ['DK','DW','ELF','DL','MG'] as const;
export const jewelPrices = {bless: 6823, soul: 7933, life: 6283} as const;
export const jewelLots = [1,10,20,30,40,50,100];

function legendaryEffects(cls: HeroClass | undefined, tier: number, event: boolean) {
  const strength = 1 + Math.min(5, Math.max(0, tier)) + Number(event);
  const offensive = cls === 'DW' ? 'magicAttack' : cls === 'MG' || !cls ? 'allAttack' : 'physicalAttack';
  const label = offensive === 'magicAttack' ? 'Ataque mágico' : offensive === 'allAttack' ? 'Ataque físico y mágico' : 'Ataque físico';
  const effects = [
    [offensive,label,10*strength,''], ['hp','Vida máxima',30*strength,''],
    ['defensePct','Defensa',2+Math.floor(strength/3),'%'], ['critPct','Probabilidad de crítico',2,'%'],
    ['critDamagePct','Daño al asestar un crítico',4+strength,'%'], ['accuracyPct','Precisión contra esquiva',2,'%'],
    ['blockPct','Probabilidad de bloquear medio golpe',2,'%'],
    ['evasionPct','Probabilidad de esquivar',2,'%'], ['reflectPct','Daño devuelto al atacante',3,'%'],
    ['ignoreDefensePct','Defensa enemiga ignorada',3,'%'],
  ] as const;
  const selected = effects.slice(0,event ? 10 : 7);
  return {gearBonus:Object.fromEntries(selected.map(([key,,value])=>[key,value])),
    excellentOpt:selected.map(([,name,n,unit])=>name+' +'+n+unit).join(' · ')};
}

// Apply vendor quality to the purchased copy only: ordinary monster drops retain their own rarity.
export function vendorEquipment(item: ShopItemDef): ShopItemDef {
  if(item.slot==='consumable' || item.legend || item.dropExclusive) return item;
  return {...item, legend:'npc', rarity:'ancient', zenCost:item.zenCost*3,
    ...legendaryEffects(item.classFilter?.length===1 ? item.classFilter[0] : undefined, Math.floor((item.requiredLevel ?? 1)/20), false)};
}

function makeSet(cls:HeroClass, tier:number, event:boolean) {
  const rarity = event ? 'excellent' : 'ancient';
  const pieces = ARTISAN_CATALOG.filter(i => i.id.startsWith(`artisan-set-${cls.toLowerCase()}-${tier}-`));
  const name = pieces[0].setName + (event ? EVENT_SET_SUFFIX : '');
  return {
    name, cls, tier, pieces: SET_SLOTS.map((slot,index) => {
      const item = pieces.find(x => x.slot === slot)!;

      return {
        ...item, id:(event?'ascension-':'')+item.id, name:item.name+(event?EVENT_SET_SUFFIX:''),
        setName:name, legend:event?'event':'npc', rarity, element:elements[tier], enhanceLevel:0,
        requiredLevel:35 + tier * 10, attributeTotal: 1000+440*tier,
        classFilter: slot==='weapon'||slot==='shield'?[cls]:undefined, sexFilter:undefined,
        ...legendaryEffects(cls,tier,event),
        zenCost: event ? 0 : 3*(120_000 + 30_000 * tier + (index < 4 ? 18_000 : -12_000)),
        fixedPrice:true, dropExclusive:event, vendorRoles:event?[]:['blacksmith','guard','magic'],
      } satisfies ShopItemDef;
    }),
  };
}
export const SHOP_SETS = families.flatMap(cls=>elements.map((_,tier)=>makeSet(cls,tier,false)));
export const EVENT_SETS = families.flatMap(cls=>elements.map((_,tier)=>makeSet(cls,tier,true)));
export const EVENT_SET_ITEMS = EVENT_SETS.flatMap(s=>s.pieces);
export const LEGENDARY_ITEMS_BY_ID = new Map([...SHOP_SETS.flatMap(s=>s.pieces),...EVENT_SET_ITEMS].map(item=>[item.id,item]));

const legendByName = new Map([...LEGENDARY_ITEMS_BY_ID.values()].map(i=>[i.legend+':'+i.slot+':'+i.name,i]));
export function refreshLegend(item:MuItem):MuItem {
  const def=legendByName.get(item.legend+':'+item.slot+':'+item.name);
  return def && def.excellentOpt!==item.excellentOpt ? {...item,gearBonus:def.gearBonus,excellentOpt:def.excellentOpt} : item;
}

export function drawEventPieces(random = Math.random) {
  const count = 3 + Math.floor(random()*3), available = EVENT_SET_ITEMS.slice(), picked:string[] = [];
  while (picked.length < count) picked.push(available.splice(Math.floor(random()*available.length),1)[0].id);
  return picked;
}

export function formatEquipmentName(item: Pick<MuItem,'legend'|'name'|'rarity'>) {
  return item.legend==='event' ? item.name+' · Exelents' : item.name;
}
export function equipmentNameClass(item: Pick<MuItem,'legend'>) {
  return item.legend === 'event' ? 'legend-event' : item.legend === 'npc' ? 'legend-npc' : 'text-yellow-300';
}
