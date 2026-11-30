import type { HeroClass } from '../types/game.ts';

export type SupportKind = 'heal' | 'guard' | 'haste' | 'attack' | 'magic';
export const supportSlots: Record<HeroClass, Partial<Record<number,SupportKind>>> = {
  DK:{4:'guard',11:'attack'}, DW:{4:'magic',8:'guard'},
  ELF:{4:'heal',6:'haste'}, DL:{4:'attack',6:'heal'}, MG:{4:'heal',10:'magic'},
};
export const supportDescriptions: Record<SupportKind,string> = {
  heal:'Restaura vida y escudo.', guard:'Reduce el daño recibido durante unos segundos.',
  haste:'Aumenta temporalmente la velocidad al correr.', attack:'Aumenta temporalmente el daño de ataque.',
  magic:'Aumenta temporalmente el daño mágico y recupera PM.',
};
