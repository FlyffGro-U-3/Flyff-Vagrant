import type { ShopItemDef } from "../types/game.ts";
import type { GearBonuses } from "./flyffEconomy.ts";

const pets = [
  ['aibatt','Baby Aibatt',{defensePct:12},'Defensa +12%'],
  ['mushpang','Brote Mushpang',{hpRecoveryPct:4,hp:80},'Regeneración de vida +4% · Vida máxima +80'],
  ['lawolf','Cachorro Lawolf',{physicalAttack:32,accuracyPct:3},'Ataque físico +32 · Precisión +3%'],
  ['nyangnyang','Nyang de Bruma',{magicAttack:34,evasionPct:3},'Ataque mágico +34 · Esquiva +3%'],
  ['peakyturtle','Tortuga Coral',{defensePct:8,blockPct:5},'Defensa +8% · Bloqueo +5%'],
  ['mothbee','Polilla Ámbar',{critPct:5,critDamagePct:8},'Crítico +5% · Daño crítico +8%'],
  ['bang','Mini Bang',{hp:140,reflectPct:3},'Vida máxima +140 · Reflejo +3%'],
  ['boo','Boo Lunar',{allAttack:24,hpPct:4},'Ataque físico y mágico +24 · Vida máxima +4%'],
  ['pukepuke','Puke de Hoja',{accuracyPct:7,ignoreDefensePct:3},'Precisión +7% · Defensa enemiga ignorada +3%'],
  ['nautrepy','Nautrepy Celeste',{evasionPct:4,magicAttack:30},'Esquiva +4% · Ataque mágico +30'],
] as const;
const byName = new Map<string, typeof pets[number]>(pets.map(p=>[p[1],p]));
export const companionModel = (name: string) => {
  const entry = byName.get(name);
  return entry ? 'monstruos/'+entry[0]+'.glb' : undefined;
};
export const companionPortrait = (name: string) => {
  const entry = byName.get(name);
  return entry ? `./flyff-vagrant/ui/pets/${entry[0]}.webp` : undefined;
};
export const companionCatalog: ShopItemDef[] = pets.map(([key,name,gearBonus,excellentOpt],i)=>({
  id:i===0?'shop_pet_angel':'companion-'+key, name, slot:'pet', category:'pet', setName:'Mascotas de Madrigal',
  rarity:'excellent', enhanceLevel:0, minDmg:0, maxDmg:0, defense:0, magicPower:0,
  luck:true, excellentOpt, gearBonus, zenCost:3900, vendorRoles:['pets'],
}));
const wings: Record<string,{gearBonus:GearBonuses;excellentOpt:string}> = {
  'Wing of Spint':{gearBonus:{physicalAttack:24,accuracyPct:4},excellentOpt:'Ataque físico +24 · Precisión +4%'},
  'Wing of Storm':{gearBonus:{magicAttack:24,evasionPct:4},excellentOpt:'Ataque mágico +24 · Esquiva +4%'},
  'Wing of Vortex':{gearBonus:{allAttack:18,critDamagePct:8},excellentOpt:'Ataque físico y mágico +18 · Daño crítico +8%'},
  'Wing of Doom':{gearBonus:{defensePct:7,hp:90},excellentOpt:'Defensa +7% · Vida máxima +90'},
};
export const wingSpecialty = (name: string) => Object.hasOwn(wings,name) ? wings[name] : undefined;
export const companionSpecialty = (name: string) => {
  const entry=byName.get(name);
  return entry && {gearBonus:entry[2],excellentOpt:entry[3]};
};
