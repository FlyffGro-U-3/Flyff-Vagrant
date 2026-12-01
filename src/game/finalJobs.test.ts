import { commitPowerTempo, powerCost, powerReserve, refreshPowerTempo, POWER_COOLDOWN_MS } from "./powerTempo";
import { comboSkills, dropComboSkill } from "./comboLoadout";
import test from 'node:test';
import assert from 'node:assert/strict';
import { TEN_CHARACTER_TABLES, createSkillBuffEffect } from './combatAndProgression';
import { getDefaultComboConfig, MU_SKILLS } from '../data/muSkillsAndClasses';
import type { HeroClass, MuCharacter } from '../types/game';

test('all 10 character variants exist, each has 12 unique skills + 5-skill combo, and are competitively balanced', () => {
  assert.equal(TEN_CHARACTER_TABLES.length, 10);
  const scores = TEN_CHARACTER_TABLES.map((t) => t.competitivePowerScore);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  assert.ok(maxScore - minScore <= 10, `Spread too large: ${minScore}..${maxScore}`);
  for (const profile of TEN_CHARACTER_TABLES) {
    assert.equal(profile.skills.length, 12);
    const uniqueSkillIds = new Set(profile.skills.map((s) => s.skillId));
    assert.equal(uniqueSkillIds.size, 12);
    assert.ok(profile.basicAttackName.length > 3);
    assert.ok(profile.weapons.length >= 3);
    assert.ok(profile.armorPieces.armor && profile.armorPieces.boots && profile.armorPieces.shield);
    assert.ok(profile.jewelry.pendant && profile.jewelry.ring1 && profile.jewelry.ring2 && profile.jewelry.pet);
  }
  for (const cls of ['DK', 'DW', 'ELF', 'DL', 'MG'] as HeroClass[]) {
    const combo = getDefaultComboConfig(cls);
    assert.equal(combo.comboSkillIds.length, 5);
    assert.equal(new Set(combo.comboSkillIds).size, 5);
  }
});

test('loadouts keep three attacks and two supports and replace only the oldest power in a full category', () => {
  for (const cls of ['DK', 'DW', 'ELF', 'DL', 'MG'] as HeroClass[]) {
    const skills = MU_SKILLS[cls];
    const cfg = getDefaultComboConfig(cls);
    const initial = comboSkills(skills, cfg.comboSkillIds);
    assert.equal(initial.filter(s => !s.isBuff).length, 3);
    assert.equal(initial.filter(s => s.isBuff).length, 2);
    const fresh = skills.find(s => !s.isBuff && !initial.includes(s))!;
    const newIds = dropComboSkill(skills, [...cfg.comboSkillIds, 'other-character', cfg.comboSkillIds[1]], fresh);
    assert.deepEqual(newIds, [initial[1].id, initial[2].id, fresh.id, initial[3].id, initial[4].id]);
    assert.deepEqual(dropComboSkill(skills,newIds,fresh),newIds);
    assert.deepEqual(comboSkills(skills,[]),[]);
    assert.ok(skills.every(s => s.cooldownSec === 2));
    for (const support of skills.filter(s => s.isBuff)) assert.equal(createSkillBuffEffect(support,100).remainingSec,60);
  }
});

test('class reserves regenerate and each cast blocks that power for exactly two seconds', () => {
  for (const [classType,label] of [['DK','Fuerza'],['DW','Energía'],['ELF','Agilidad'],['DL','Vitalidad'],['MG','Comando']] as const) {
    const hero = {id:classType,classType,str:30,agi:30,ene:30,vit:30,cmd:30} as MuCharacter;
    const reserve = powerReserve(hero);
    assert.equal(reserve.label,label);
    const [attack,other] = MU_SKILLS[classType].filter(s=>!s.isBuff);
    const initial = refreshPowerTempo(undefined,hero,100);
    const used = commitPowerTempo(initial,[attack]);
    assert.equal(used.reserve,reserve.max-powerCost(attack));
    assert.equal(used.readyAt[attack.id], 100+POWER_COOLDOWN_MS);
    assert.equal(used.readyAt[other.id], undefined);
    assert.ok(refreshPowerTempo(used,hero,2099).readyAt[attack.id]);
    assert.equal(refreshPowerTempo(used,hero,2100).readyAt[attack.id],undefined);
    assert.equal(refreshPowerTempo(used,hero,10100).reserve,reserve.max);
    assert.deepEqual(refreshPowerTempo(used,{...hero,id:'other-hero'},200).readyAt,{});
  }
});
