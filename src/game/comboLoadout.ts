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

// Compact IDs from older saves are read in their original attack/mana order.
export function comboSlots(skills: readonly SkillDef[], ids: readonly string[]): string[] {
  const size = COMBO_ATTACKS + COMBO_SUPPORTS;
  if (ids.length === size && ids.includes('')) {
    const seen = new Set<string>();
    return ids.map((id, index) => {
      const skill = skills.find(s => s.id === id);
      if (!skill || seen.has(id) || Boolean(skill.isBuff) !== (index >= COMBO_ATTACKS)) return '';
      seen.add(id);
      return id;
    });
  }
  const current = comboSkills(skills, ids);
  const attacks = current.filter(s => !s.isBuff).map(s => s.id);
  const supports = current.filter(s => s.isBuff).map(s => s.id);
  return [
    ...Array.from({length:COMBO_ATTACKS}, (_,i) => attacks[i] ?? ''),
    ...Array.from({length:COMBO_SUPPORTS}, (_,i) => supports[i] ?? ''),
  ];
}

export function placeComboSkill(skills: readonly SkillDef[], ids: readonly string[], skill: SkillDef, index: number): string[] {
  const slots = comboSlots(skills, ids);
  if (!Number.isInteger(index) || index < 0 || index >= slots.length ||
      Boolean(skill.isBuff) !== (index >= COMBO_ATTACKS) || !skills.some(s => s.id === skill.id)) return slots;
  const old = slots.indexOf(skill.id);
  if (old !== -1) slots[old] = slots[index];
  slots[index] = skill.id;
  return slots;
}
