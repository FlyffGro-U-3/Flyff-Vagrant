import type { MuItem } from '../types/game';
export const isPetFood = (item: Pick<MuItem,'name'>) => item.name === 'Comida para mascotas';
export const isBeltSupply = (item: Pick<MuItem,'name'|'recovery'>) => !!item.recovery || isPetFood(item);

export const SUPPLY_PACK_OPTIONS = [1, 5, 10, 20, 50, 100] as const;
export function supplyPackage<T extends {zenCost:number;quantity?:number}>(item:T,packs:number) {
  if (!(SUPPLY_PACK_OPTIONS as readonly number[]).includes(packs)) return;
  return {...item,zenCost:item.zenCost*packs,quantity:(item.quantity??1)*packs};
}
export const provisionPrice = (price:number) => Math.max(830,Math.min(1448,Math.round(price)));
