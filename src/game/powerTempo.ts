import type { HeroClass, MuCharacter, SkillDef } from '../types/game.ts';

export const POWER_COOLDOWN_MS = 2000;
export const RESERVE_ATTRIBUTE = { DK:'str', DW:'ene', ELF:'agi', DL:'vit', MG:'cmd' } as const satisfies Record<HeroClass,'str'|'agi'|'ene'|'vit'|'cmd'>;
export const RESERVE_LABEL = { str:'Fuerza', agi:'Agilidad', ene:'Energía', vit:'Vitalidad',cmd:'Comando' } as const;

export function powerReserve(hero: Pick<MuCharacter,'classType'|'str'|'agi'|'ene'|'vit'|'cmd'>) {
  const attribute = RESERVE_ATTRIBUTE[hero.classType];
  return { label:RESERVE_LABEL[attribute], max:Math.min(140, 36+Math.floor(Math.sqrt(Math.max(0, hero[attribute]))*4)) };
}

export function powerCost(skill: Pick<SkillDef,'mpCost'|'agCost'>) {
  return Math.max(1, Math.ceil((skill.mpCost + skill.agCost)/18));
}

export const powerPoolCost=(skill:Pick<SkillDef,'mpCost'|'agCost'>,key:'mpCost'|'agCost')=>Math.ceil(skill[key]/4);

export type PowerTempo = { heroId:string; at:number; reserve:number; readyAt:Record<string,number> };
export function refreshPowerTempo(previous:PowerTempo | undefined, hero:MuCharacter, now:number): PowerTempo {
  const { max } = powerReserve(hero);
  if (!previous || previous.heroId !== hero.id) return {heroId:hero.id,at:now,reserve:max,readyAt:{}};
  return { ...previous, at:now, reserve:Math.min(max, previous.reserve+Math.max(0,now-previous.at)*max/10000),
    readyAt:Object.fromEntries(Object.entries(previous.readyAt).filter(([,until])=>until>now)) };
}

export function commitPowerTempo(tempo:PowerTempo, powers:readonly SkillDef[]):PowerTempo {
  const cost=powers.reduce((n,s)=>n+powerCost(s),0);
  return { ...tempo, reserve:tempo.reserve-cost, readyAt:{...tempo.readyAt,
    ...Object.fromEntries(powers.map(s=>[s.id,tempo.at+POWER_COOLDOWN_MS]))} };
}
