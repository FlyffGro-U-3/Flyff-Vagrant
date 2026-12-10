import type { SkillDef } from '../types/game.ts';

export const ATTACK_BURST_HITS = 3;
export const ATTACK_CLIP_LIMIT = .29;

/** Spend resources for each selected power once. Extra strikes split that power's damage. */
export function attackBurst(attacks: readonly SkillDef[], combo: boolean) {
  const selected = attacks.filter(skill=>!skill.isBuff).slice(0,ATTACK_BURST_HITS);
  if (!selected.length) return [];
  const slots = Array.from({length:ATTACK_BURST_HITS},(_,i)=>i%selected.length);
  return slots.map((index,i)=>({
    skill:selected[index],
    multiplier:combo ? 1+index*.08 : 1,
    part:slots.slice(0,i).filter(slot=>slot===index).length,
    parts:slots.filter(slot=>slot===index).length,
  }));
}

export function burstDamageShare(damage: number, part: number, parts: number) {
  return Math.round(damage*(part+1)/parts) - Math.round(damage*part/parts);
}
