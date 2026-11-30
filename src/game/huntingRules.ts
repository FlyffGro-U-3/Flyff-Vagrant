import type { HeroClass, MapId } from '../types/game';

export const unlockLevel: Record<MapId,number> = { flaris:1, robledal:27, puerto_bruma:48, crater_ceniza:77, lorencia:1,noria:27,devias:48,atlans:48,losttower:77,icarus:77 };
export const combatReach: Record<HeroClass,number> = {DK:6,DL:6,DW:20,ELF:20,MG:16};
export function earnsHuntingXp(hero:number, monster:number) { return Math.abs(hero-monster)<10; }

/** Only movement is tempered; Agility still contributes its full value to stats. */
export function agilityMovementMultiplier(agility: number): number {
  const points = Number.isFinite(agility) ? Math.max(0, agility) : 0;
  return 1 + 0.5 * (points / (180 + points));
}
