import type { SkillDef } from '../types/game.ts';

export const COMBO_ATTACKS = 3;
export const COMBO_SUPPORTS = 2;
export const MANA_DURATION_SECONDS = 60;

export function comboSkills(skills: readonly SkillDef[], ids: readonly string[]): SkillDef[] {
  const attacks: SkillDef[] = [], supports: SkillDef[] = [];
  for (const id of new Set(ids)) {
    const skill = skills.find(s => s.id === id);
    if (!skill) continue;
    const group = skill.isBuff ? supports : attacks;
    if (group.length < (skill.isBuff ? COMBO_SUPPORTS : COMBO_ATTACKS)) group.push(skill);
  }
  return [...attacks, ...supports];
}

export function dropComboSkill(skills: readonly SkillDef[], ids: readonly string[], incoming: SkillDef): string[] {
  const current = comboSkills(skills, ids);
  if (current.some(s => s.id === incoming.id)) return current.map(s => s.id);
  const group = current.filter(s => !!s.isBuff === !!incoming.isBuff);
  const limit = incoming.isBuff ? COMBO_SUPPORTS : COMBO_ATTACKS;
  const kept = group.length >= limit ? current.filter(s => s !== group[0]) : current;
  return comboSkills(skills, [...kept.map(s => s.id), incoming.id]).map(s => s.id);
}
