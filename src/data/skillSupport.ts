import type { ActiveEffect, HeroClass, MuCharacter, SkillDef } from '../types/game.ts';

export type SupportKind = 'heal' | 'guard' | 'haste' | 'attack' | 'magic';
export const supportSlots: Record<HeroClass, Partial<Record<number,SupportKind>>> = {
  DK:{4:'guard',11:'attack'}, DW:{4:'magic',8:'guard'},
  ELF:{4:'heal',6:'haste'}, DL:{4:'attack',6:'heal'}, MG:{4:'heal',10:'magic'},
};
export const supportDescriptions: Record<SupportKind,string> = {
  heal:'Restaura vida y escudo.', guard:'Reduce el daño recibido durante 60 segundos.',
  haste:'Aumenta temporalmente la velocidad al correr.', attack:'Aumenta temporalmente el daño de ataque.',
  magic:'Aumenta temporalmente el daño mágico y recupera PM.',
};

type Technique = {
  description: string;
  scales?: ActiveEffect['bonus'];
  hp?: number;
  sd?: number;
  mp?: number;
  ag?: number;
};

export const supportTechniques: Readonly<Record<string,Technique>> = {
  Protection:{description:'Refuerza la guardia de espada y reduce el daño recibido.',scales:{guard:1}},
  Berserk:{description:'Aumenta el ataque físico y agiliza los pasos en combate.',scales:{attack:1,speed:.22}},
  'Mental Sign':{description:'Concentra la energía psíquica: potencia magia y recupera PM.',scales:{magic:1},mp:.10},
  'Crucio Spell':{description:'Forma una barrera psíquica y refuerza los hechizos.',scales:{guard:.73,magic:.31}},
  'Heal Rain':{description:'Una lluvia curativa restaura vida y recompone el escudo.',hp:55,sd:48},
  'Fast Shot':{description:'Aligera los pasos y devuelve parte de la reserva de acción.',scales:{speed:.85},ag:.12},
  'Beef Up':{description:'Afirma la postura de puño, aumentando ataque físico y guardia.',scales:{attack:.78,guard:.44}},
  Heal:{description:'Una cura concentrada recupera más vida y una porción de escudo.',hp:78,sd:24},
  'Water Master':{description:'El agua restaura vida y PM y añade protección elemental.',hp:42,mp:.06,scales:{guard:.28}},
  'Fire Master':{description:'El fuego potencia la magia y el ataque físico elemental.',scales:{magic:1.05,attack:.38}},
};

export function restoreManaTechnique(hero:MuCharacter, skill:SkillDef, rank:number):MuCharacter {
  const tech = supportTechniques[skill.name];
  if (!tech) return hero;
  return {...hero,
    hp:tech.hp ? Math.min(hero.maxHp,hero.hp+tech.hp+rank*2) : hero.hp,
    sd:tech.sd ? Math.min(hero.maxSd,hero.sd+tech.sd) : hero.sd,
    mp:tech.mp ? Math.min(hero.maxMp,hero.mp+Math.round(hero.maxMp*(tech.mp+rank/1000))) : hero.mp,
    ag:tech.ag ? Math.min(hero.maxAg,hero.ag+Math.round(hero.maxAg*tech.ag)) : hero.ag,
  };
}
