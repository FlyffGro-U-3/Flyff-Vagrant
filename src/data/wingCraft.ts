import type { MuCharacter, MuItem } from '../types/game.ts';

export const wingCraftCost = { soul:932, bless:643, life:433, zen:1_000_000 } as const;
export const wingCraftNames = ['Wing of Spint', 'Wing of Storm', 'Wing of Vortex', 'Wing of Doom'] as const;

export function canSacrificeForWing(item: MuItem, charId: string) {
  return item.charId === charId && !item.isEquipped && item.slot !== 'consumable';
}

export function isWingForgeCatalyst(item: MuItem, charId: string) {
  // Earlier purchases stored legendary vendor equipment with this tag.
  return canSacrificeForWing(item, charId) && item.enhanceLevel === 13 &&
    (item.boughtFromNpc === true || item.legend === 'npc');
}

export function canCraftWing(character: MuCharacter, sacrifice: MuItem | undefined, catalyst: MuItem | undefined) {
  return !!sacrifice && !!catalyst && sacrifice.id !== catalyst.id &&
    canSacrificeForWing(sacrifice, character.id) && isWingForgeCatalyst(catalyst, character.id) &&
    character.soul >= wingCraftCost.soul && character.bless >= wingCraftCost.bless &&
    character.life >= wingCraftCost.life && character.zen >= wingCraftCost.zen;
}
