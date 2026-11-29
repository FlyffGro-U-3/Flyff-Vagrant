import { ARTISAN_CATALOG, EVENT_SET_SUFFIX } from './artisanEquipment.ts';
import type { HeroClass, MuItem, ShopItemDef } from '../types/game.ts';

export const SET_SLOTS = ['helm','armor','gloves','pants','boots','weapon','shield','pendant','ring1','ring2'] as const;
const elements = ['Luz','Viento','Tierra','Sombra','Agua','Fuego'];
const families = ['DK','DW','ELF','DL','MG'] as const;
export const LEGENDARY_OPTIONS = [
  ['defensePct','Templanza',2], ['blockPct','Guardia',1], ['hpPct','Vitalidad',2],
  ['accuracyPct','Precisión',1], ['evasionPct','Evasión',1], ['critPct','Crítico',1],
  ['hpRecoveryPct','Regeneración',1], ['reflectPct','Reflejo',1],
  ['ignoreDefensePct','Perforación',1], ['critDamagePct','Golpe crítico',2],
] as const;
export const jewelPrices = {bless: 400, soul: 1400, life: 3500} as const;

function makeSet(cls:HeroClass, tier:number, event:boolean) {
  const rarity = event ? 'excellent' : 'ancient';
  const pieces = ARTISAN_CATALOG.filter(i => i.id.startsWith(`artisan-set-${cls.toLowerCase()}-${tier}-`));
  const name = pieces[0].setName + (event ? EVENT_SET_SUFFIX : '');
  return {
    name, cls, tier, pieces: SET_SLOTS.map((slot,index) => {
      const item = pieces.find(x => x.slot === slot)!;
      const effects = LEGENDARY_OPTIONS.slice(0,event?10:7);
      return {
        ...item, id:(event?'ascension-':'')+item.id, name:item.name+(event?EVENT_SET_SUFFIX:''),
        setName:name, legend:event?'event':'npc', rarity, element:elements[tier], enhanceLevel:0,
        requiredLevel:35 + tier * 10, attributeTotal: 1000+440*tier,
        classFilter: slot==='weapon'||slot==='shield'?[cls]:undefined, sexFilter:undefined,
        gearBonus:Object.fromEntries(effects.map(([key,,value])=>[key,value])),
        excellentOpt: effects.map(([,label])=>label+' de '+elements[tier]).join(' · '),
        zenCost: event ? 0 : 120_000 + 30_000 * tier + (index < 4 ? 18_000 : -12_000),
        fixedPrice:true, dropExclusive:event, vendorRoles:event?[]:['blacksmith','guard','magic'],
      } satisfies ShopItemDef;
    }),
  };
}
export const SHOP_SETS = families.flatMap(cls=>elements.map((_,tier)=>makeSet(cls,tier,false)));
export const EVENT_SETS = families.flatMap(cls=>elements.map((_,tier)=>makeSet(cls,tier,true)));
export const EVENT_SET_ITEMS = EVENT_SETS.flatMap(s=>s.pieces);
export const LEGENDARY_ITEMS_BY_ID = new Map([...SHOP_SETS.flatMap(s=>s.pieces),...EVENT_SET_ITEMS].map(item=>[item.id,item]));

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
