import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { armamentClasses, classIdentity } from '../src/data/classIdentity';
import { armorModelFile, itemModelFile } from '../src/data/itemVisualAssets';
import { alignClassEquipment } from '../src/data/madrigalEquipment';
import { getStarterItemsForMuClass } from '../src/data/muSkillsAndClasses';
import { EVENT_SETS, SHOP_SETS } from '../src/data/legendarySets';
import { npcStock } from '../src/data/npcCommerce';
import { walletArt } from '../src/data/walletArt';
import { decodeDuelToken, encodeDuelToken } from '../src/game/combatAndProgression';
import type { HeroClass, MuItem, NpcDef } from '../src/types/game';

const classes = Object.keys(classIdentity) as HeroClass[];
const exists = (path?:string) => path && existsSync(new URL('../public/flyff-vagrant/'+path,import.meta.url));

test('every starter kit uses a distinct class outfit and a matching weapon in both variants', () => {
  for (const sex of ['male','female'] as const) {
    const outfits = new Set<string>();
    for (const cls of classes) {
      const starter = getStarterItemsForMuClass('hero','Prueba',cls,sex);
      const weapon = starter.find(item=>item.slot==='weapon')!;
      const file = itemModelFile(weapon);
      assert.ok(exists(file),weapon.name);
      assert.deepEqual(armamentClasses(file),[cls],weapon.name);
      const armor = armorModelFile(starter.find(item=>item.slot==='armor')!,sex)!;
      assert.ok(exists(armor),armor);
      outfits.add(armor);
    }
    assert.equal(outfits.size,classes.length);
  }
});

test('the starter refresh preserves forge state and does not relabel another Pike or Silk item', () => {
  const legacy = {
    ...getStarterItemsForMuClass('hero','Prueba','DL','female')[0],name:'Seal Wand',setName:'Silk',
    enhanceLevel:9,durability:41,lifeOptions:['hp'],isEquipped:false,
  } as MuItem;
  const aligned = alignClassEquipment(legacy,'DL');
  assert.deepEqual(aligned,{...legacy,name:'Overam Knuckle',setName:'Aprendiz Force Master'});
  assert.equal(alignClassEquipment(aligned,'DL'),aligned);
  const purchased = {...legacy,id:'shop-42',boughtFromNpc:true} as MuItem;
  assert.equal(alignClassEquipment(purchased,'DL'),purchased);
  const reward = {...legacy,id:'event-42',name:'Cetro Force Master del Alba · Madrigal · Ascensión'};
  assert.deepEqual(alignClassEquipment(reward,'DL'),{...reward,name:'Guantelete Force Master del Alba · Madrigal · Ascensión'});
  const elemental = {...legacy,id:'shop-43',name:'Báculo elemental Bruma Viajera · Madrigal'};
  assert.equal(alignClassEquipment(elemental,'MG'),elemental);
});

test('equipped previews, the blacksmith, and all event sets agree on class weapon models', () => {
  const blacksmith = {role:'blacksmith'} as NpcDef;
  for (const cls of classes) {
    const shop = npcStock(blacksmith,{classType:cls,sex:'male'},1);
    const weapons = shop.filter(item=>item.slot==='weapon');
    assert.ok(weapons.length>=6);
    for (const item of weapons) {
      const allowed = armamentClasses(itemModelFile(item));
      assert.ok(allowed?.includes(cls),item.name);
    }
    const sets = [...SHOP_SETS,...EVENT_SETS].filter(set=>set.cls===cls);
    assert.equal(sets.length,18);
    for (const set of sets) {
      const weapon = set.pieces.find(item=>item.slot==='weapon')!;
      assert.deepEqual(armamentClasses(itemModelFile(weapon)),[cls],weapon.name);
      const armor = set.pieces.find(item=>item.slot==='armor')!;
      for (const sex of ['male','female'] as const) assert.ok(exists(armorModelFile(armor,sex)),armor.name);
    }
  }
});

test('the wallet uses Madrigal artwork and previous offline duel codes still open', () => {
  for (const entry of Object.values(walletArt)) {
    assert.ok(exists(entry.model),entry.model);
    assert.ok(exists(entry.icon),entry.icon);
  }
  const challenge = { challengerName:'Madrigal', classType:'ELF' } as Parameters<typeof encodeDuelToken>[0];
  const token = encodeDuelToken(challenge);
  assert.match(token,/^FVDUEL1:/);
  assert.deepEqual(decodeDuelToken(token),challenge);
  assert.deepEqual(decodeDuelToken(token.replace(/^FVDUEL1:/,'MUDUEL1:')),challenge);
});
