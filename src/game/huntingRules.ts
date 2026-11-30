import type { HeroClass, MapId } from '../types/game';

export const unlockLevel: Record<MapId,number> = { flaris:1, robledal:27, puerto_bruma:48, crater_ceniza:77, lorencia:1,noria:27,devias:48,atlans:48,losttower:77,icarus:77 };
export const combatReach: Record<HeroClass,number> = {DK:6,DL:6,DW:20,ELF:20,MG:16};
export function earnsHuntingXp(hero:number, monster:number) { return Math.abs(hero-monster)<10; }

/** Attribute points affect combat only. Temporary movement effects are capped separately. */
export function groundMovementSpeed(base: number, speedBonus: number) {
  return base * (1 + Math.min(10, Math.max(-60,speedBonus))/100);
}
