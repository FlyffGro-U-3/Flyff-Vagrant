import { refreshLegend } from './legendarySets.ts';
import { classIdentity } from './classIdentity.ts';
import { canonicalArtisanName } from './artisanEquipment.ts';
import { stowForceMasterShield } from './equipmentRules.ts';
import type {HeroClass, MuItem, ItemSlot} from '../types/game.ts';
import library from '../../public/flyff-vagrant/equipo.json' with {type:'json'};
import market from '../../public/flyff-vagrant/market-assets.json' with {type:'json'};

const oldWeapons: Record<HeroClass,string> = {DK:'Wooden Sword',DW:'Seal Wand',ELF:'Woodness Bow',DL:'Seal Wand',MG:'Long Sword'};
const oldPieces: Partial<Record<ItemSlot,string>> = {armor:'Suit',helm:'Helmet',gloves:'Gauntlet',boots:'Boots',pants:'Leggings'};
const pieces: Partial<Record<ItemSlot,string>> = {armor:'Pechera',helm:'Yelmo',gloves:'Guantes',boots:'Botas',pants:'Pantalón'};
const starterIds: Partial<Record<ItemSlot,string>> = {weapon:'wpn',shield:'shd',helm:'helm',armor:'armor',pants:'pants',gloves:'gloves',boots:'boots'};
const nativeNames = new Set(Object.keys(market.items));
export function madrigalPiece(slot: ItemSlot, cls:HeroClass, _sex:'male'|'female') {
  const { title, weapon } = classIdentity[cls];
  const setName = 'Aprendiz '+title;
  const name = slot==='weapon' ? weapon : slot==='shield' ? 'Green Shield' : pieces[slot]+' de '+setName;
  return {setName,name};
}

// Identify the original kit by its stable item ID and old catalog name. Bought
// or dropped Pike/Silk pieces may look identical, but should retain their data.
export function alignClassEquipment(item:MuItem, cls:HeroClass):MuItem {
  const legacySet = item.setName === 'Pike' || item.setName === 'Silk';
  const legacyName = item.slot === 'weapon' ? oldWeapons[cls] : item.slot === 'shield' ? 'Green Shield' :
    item.setName+' '+oldPieces[item.slot];
  if (legacySet && starterIds[item.slot] && item.id === item.charId+'-'+starterIds[item.slot] && item.name === legacyName) {
    return {...item,...madrigalPiece(item.slot,cls,'male')};
  }
  const name = canonicalArtisanName(item.name);
  return name === item.name ? item : {...item,name};
}

export function restoreEquipment(item:MuItem,cls:HeroClass,sex:'male'|'female'):MuItem {
  item = stowForceMasterShield(alignClassEquipment(item,cls),cls);
  if (item.legend || item.slot==='pet' || item.slot==='wings') {
    const upgraded = refreshLegend(item);
    if (upgraded !== item || item.legend) return upgraded;
  }
  if (item.slot==='pet' && item.setName!=='Mascotas de Madrigal') return {...item,name:'Baby Aibatt',setName:'Mascotas de Flaris',excellentOpt:'Protección: defensa +12%'};
  if (nativeNames.has(item.name) || ['Wing of Spint','Wing of Storm','Wing of Vortex','Wing of Doom'].includes(item.name)) return item;
  const rewrite=(s:string)=>s.replace(/Lorencia/g,'Darkon').replace(/^(.*?)(DK|DW|ELF|DL|MG) (del |de la |de las )/,(_,prefix,cls:HeroClass,tail)=>prefix+({DK:'Slayer',DW:'Mentalist',ELF:'Crackshooter',DL:'Force Master',MG:'Arcanist'})[cls]+' '+tail);
  if (/ · (Madrigal|Lorencia)$/.test(item.name)) return {...item,name:rewrite(item.name),setName:rewrite(item.setName)};
  if (item.slot==='wings' && (/OpenMU|\bMU\b|Wings? of|Cape of|Mantle of/i.test(item.name))) {
    const name = ['Wing of Spint','Wing of Storm','Wing of Vortex','Wing of Doom'][item.enhanceLevel>=13?3:item.enhanceLevel>=10?2:item.enhanceLevel>=8?1:0];
    return refreshLegend({...item,name,setName:'Madrigal'});
  }
  if ((item.slot==='shield'||item.slot==='weapon'||pieces[item.slot]) &&
      (item.name in library.weapons || item.setName in library.sets || /Lorencia|Dragon|Legendary|Volcano|Dark Master|Great Dragon|Divine|Grand Soul/.test(item.setName))) {
    return {...item,...madrigalPiece(item.slot,cls,sex)};
  }
  return item;
}
