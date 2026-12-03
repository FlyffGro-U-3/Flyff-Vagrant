import {isBeltSupply, provisionPrice} from './supplyBelt';
import { ITEM_CATALOG } from './itemCatalog';
import { itemFits } from './equipmentRules';
import { SHOP_SETS, vendorEquipment } from './legendarySets';
import { armamentClasses } from './classIdentity';
import { itemModelFile } from './itemVisualAssets';
import type { MuCharacter, NpcDef } from '../types/game';

const petPrice = SHOP_SETS.find(set => set.tier === 2)!.pieces.slice(0,3)
  .reduce((sum, piece) => sum + piece.zenCost,0);
const specialty = new Map(SHOP_SETS.map(set => [set.name,set.cls]));

export function npcStock(npc: NpcDef, character: Pick<MuCharacter,'sex'|'classType'>, multiplier: number) {
  const stock = ITEM_CATALOG.filter(item => {
    const classes = npc.role === 'blacksmith' && item.slot === 'weapon' ? armamentClasses(itemModelFile(item)) : undefined;
    if (classes && !classes.includes(character.classType)) return false;
    if (npc.role === 'blacksmith' && !npc.stock && specialty.get(item.setName) !== character.classType) return false;
    if (item.dropExclusive || !itemFits(character,item)) return false;
    if (!item.vendorIds?.length && !item.vendorRoles.length && !item.legend && !npc.stock) return false;
    if (npc.role === 'blacksmith') return ['weapon','shield','helm','armor','pants','gloves','boots','pendant','ring1','ring2'].includes(item.slot);
    if (npc.role === 'pets') return item.slot === 'pet';
    if (npc.role === 'potion') return item.slot === 'consumable';
    return false;
  }).filter(item => !npc.stock || Object.hasOwn(npc.stock,item.id))
    .map(item => {
      const price = npc.stock?.[item.id] ?? (item.fixedPrice ? item.zenCost :
        Math.round(item.zenCost * (Number.isFinite(multiplier) && multiplier >= 0 ? multiplier : 1)));
      const offer = vendorEquipment({...item,zenCost:price});
      if(npc.role==='potion' && isBeltSupply(offer))return {...offer,zenCost:provisionPrice(price),quantity:Math.max(20,offer.quantity??1)};
      return npc.role === 'pets' ? {...offer,zenCost:Math.max(petPrice,offer.zenCost)} : offer;
    });
  // Show the current class's gear before general armor and accessories.
  return npc.role !== 'blacksmith' ? stock : stock.sort((a,b) => rank(a) - rank(b));

  function rank(item: typeof stock[number]) {
    if (item.slot === 'weapon') return 0;
    return specialty.get(item.setName) === character.classType || item.classFilter?.includes(character.classType) ? 1 : 2;
  }
}
