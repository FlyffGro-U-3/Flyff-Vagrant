import { MU_SKILLS } from '../data/muSkillsAndClasses.ts';
import type { HeroClass } from '../types/game.ts';

export const PARTY_MANA_MS = 60_000;
export function canonicalPartyMana(classType:unknown, skillId:unknown) {
  if (typeof classType !== 'string' || !Object.hasOwn(MU_SKILLS,classType) || typeof skillId !== 'string') return;
  return MU_SKILLS[classType as HeroClass].find(s=>s.id===skillId && s.isBuff && s.support);
}
