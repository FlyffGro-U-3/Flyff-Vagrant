import { ARTISAN_CATALOG, EVENT_SET_SUFFIX, artisanWeapon, invasionSetName } from './artisanEquipment.ts';
import { companionSpecialty, wingSpecialty } from './companionGear.ts';
import type { HeroClass, MuItem, ShopItemDef } from '../types/game.ts';

export const SET_SLOTS = ['helm','armor','gloves','pants','boots','weapon','shield','pendant','ring1','ring2'] as const;
export function setSlots(cls:HeroClass) {
  return cls==='DL' ? SET_SLOTS.filter(slot=>slot!=='shield') : SET_SLOTS;
}
const elements = ['Luz','Viento','Tierra','Sombra','Agua','Fuego','Escarcha','Vacío','Tormenta','Nácar','Aurora','Crepúsculo'];
const families = ['DK','DW','ELF','DL','MG'] as const;
export const jewelPrices = {bless: 6823, soul: 7933, life: 6283} as const;
export const jewelLots = [1,10,20,30,40,50,100];

function legendaryEffects(cls: HeroClass | undefined, tier: number, event: boolean) {
  const strength = 1 + Math.min(8, Math.max(0, tier)) + Number(event);
  const offense = cls === 'DW' ? 'magicAttack' : cls === 'MG' || !cls ? 'allAttack' : 'physicalAttack';
  const attack = [offense, offense === 'magicAttack' ? 'Ataque mágico' : offense === 'allAttack' ? 'Ataque físico y mágico' : 'Ataque físico', 10*strength,''] as const;
  const health = ['hp','Vida máxima',30*strength,''] as const;
  const defense = ['defensePct','Defensa',2+Math.floor(strength/3),'%'] as const;
  const crit = ['critPct','Probabilidad de crítico',2,'%'] as const;
  const surge = ['critDamagePct','Daño crítico',4+strength,'%'] as const;
  const accuracy = ['accuracyPct','Precisión contra esquiva',2,'%'] as const;
  const block = ['blockPct','Probabilidad de bloquear medio golpe',2,'%'] as const;
  const evade = ['evasionPct','Probabilidad de esquivar',2,'%'] as const;
  const recovery = ['hpRecoveryPct','Regeneración de vida',2,'%'] as const;
  const pierce = ['ignoreDefensePct','Defensa enemiga ignorada',3,'%'] as const;
  const reflect = ['reflectPct','Daño devuelto',3,'%'] as const;
  const profiles = {
    DK:[attack,health,defense,crit,surge,pierce,block,reflect],
    DW:[attack,health,crit,surge,accuracy,evade,defense,pierce],
    ELF:[attack,crit,surge,accuracy,evade,pierce,health,defense],
    DL:[attack,health,defense,block,recovery,reflect,crit,accuracy],
    MG:[attack,health,crit,surge,accuracy,pierce,evade,defense],
  };
  const selected = (profiles[cls ?? 'MG']).slice(0,event ? 8 : 6);
  return {gearBonus:Object.fromEntries(selected.map(([key,,value])=>[key,value])),
    excellentOpt:selected.map(([,name,n,unit])=>name+' +'+n+unit).join(' · ')};
}

// Apply vendor quality to the purchased copy only: ordinary monster drops retain their own rarity.
export function vendorEquipment(item: ShopItemDef): ShopItemDef {
  if(item.slot==='consumable' || item.legend || item.dropExclusive) return item;
  return {...item, legend:'npc', rarity:'ancient', zenCost:item.zenCost*3,
    ...(item.slot==='pet' ? companionSpecialty(item.name) : item.slot==='wings' ? wingSpecialty(item.name) : undefined) ??
      legendaryEffects(item.classFilter?.length===1 ? item.classFilter[0] : undefined, Math.floor((item.requiredLevel ?? 1)/20), false)};
}

function makeSet(cls:HeroClass, tier:number, event:boolean, legacy = false, previous = false) {
  const rarity = event ? 'excellent' : 'ancient';
  const pieces = ARTISAN_CATALOG.filter(i => i.id.startsWith(`artisan-set-${cls.toLowerCase()}-${tier % 10}-`));
  const suffix = event ? EVENT_SET_SUFFIX + (tier >= 10 ? ' Estelar' : '') : '';
  const baseName = pieces[0].setName;
  const name = event && !legacy ? invasionSetName(cls,tier) : baseName + suffix;
  return {
    name, cls, tier, pieces: (legacy || previous ? SET_SLOTS : setSlots(cls)).map(slot => {
      const item = pieces.find(x => x.slot === slot)!;
      const index = SET_SLOTS.indexOf(slot);

      return {
        ...item, id:(event ? (legacy ? (tier >= 10 ? 'ascension-stellar-' : 'ascension-') : 'invasion-') : '')+item.id,
        name: event && !legacy ? item.name.slice(0,-baseName.length)+name : item.name+suffix,
        setName:name, legend:event?'event':'npc', rarity, element:elements[tier], enhanceLevel:0,
        requiredLevel:Math.min(99,35 + tier * 10), attributeTotal: 1000+440*Math.min(tier,8),
        classFilter: slot==='weapon'||slot==='shield'?[cls]:undefined, sexFilter:undefined,
        ...legendaryEffects(cls,tier,event),
        zenCost: event ? 0 : 3*(120_000 + 30_000 * Math.min(5,tier) + (index < 4 ? 18_000 : -12_000)),
        fixedPrice:true, dropExclusive:event, vendorRoles:event?[]:['blacksmith','guard','magic'],
      } satisfies ShopItemDef;
    }),
  };
}
export const SHOP_SETS = families.flatMap(cls=>elements.slice(0,10).map((_,tier)=>makeSet(cls,tier,false)));
export const EVENT_SETS = families.flatMap(cls=>elements.slice(0,10).map((_,tier)=>makeSet(cls,tier,true)));
export const EVENT_SET_ITEMS = EVENT_SETS.flatMap(s=>s.pieces);
// Archived invasion IDs can still resolve older online drops and stored items.
export const LEGACY_EVENT_ITEMS = [
  ...families.flatMap(cls=>elements.flatMap((_,tier)=>makeSet(cls,tier,true,true).pieces)),
  ...elements.slice(0,10).map((_,tier)=>makeSet('DL',tier,true,false,true).pieces.find(piece=>piece.slot==='shield')!),
];
export const LEGENDARY_ITEMS_BY_ID = new Map([...SHOP_SETS.flatMap(s=>s.pieces),...EVENT_SET_ITEMS,...LEGACY_EVENT_ITEMS].map(item=>[item.id,item]));

const legendByName = new Map([...LEGENDARY_ITEMS_BY_ID.values()].map(i=>[i.legend+':'+i.slot+':'+i.name,i]));
export function refreshLegend(item:MuItem):MuItem {
  const def=legendByName.get(item.legend+':'+item.slot+':'+item.name);
  if (def) return def.excellentOpt!==item.excellentOpt ? {...item,gearBonus:def.gearBonus,excellentOpt:def.excellentOpt} : item;
  const accessory = item.slot==='pet' ? companionSpecialty(item.name) : item.slot==='wings' ? wingSpecialty(item.name) : undefined;
  if (accessory) return accessory.excellentOpt === item.excellentOpt ? item : {...item,...accessory};
  if (item.legend !== 'npc') return item;
  const spec = legendaryEffects(item.classFilter?.[0] ?? artisanWeapon(item.name)?.classType,
    Math.floor((item.requiredLevel ?? 1)/20),false);
  return spec.excellentOpt === item.excellentOpt ? item : {...item,...spec};
}

export function drawEventPieces(random = Math.random) {
  const count = 3 + Math.floor(random()*3), available = EVENT_SETS.slice(), picked:string[] = [];
  // Each fall samples distinct set families, then an independent slot from each one.
  while (picked.length < count) {
    const [set] = available.splice(Math.floor(random()*available.length),1);
    picked.push(set.pieces[Math.floor(random()*set.pieces.length)].id);
  }
  return picked;
}

export function formatEquipmentName(item: Pick<MuItem,'legend'|'name'|'rarity'>) {
  return item.legend==='event' && !item.name.endsWith(' · Invasión') ? item.name+' · Invasión' : item.name;
}
export function equipmentNameClass(item: Pick<MuItem,'legend'>) {
  return item.legend === 'event' ? 'legend-event' : item.legend === 'npc' ? 'legend-npc' : 'text-yellow-300';
}
