import { MU_MAPS } from '../src/data/muWorldData';
import { companionPortrait } from '../src/data/companionGear';
import { wingCraftNames, wingCraftOffer } from '../src/data/wingCraft';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { armamentClasses, classIdentity } from '../src/data/classIdentity';
import { armorModelFile, collectionIcon, itemModelFile, itemPortraitFile, previewModelFile } from '../src/data/itemVisualAssets';
import { itemFits, stowForceMasterShield } from '../src/data/equipmentRules';
import { alignClassEquipment } from '../src/data/madrigalEquipment';
import { getStarterItemsForMuClass, MU_SKILLS } from '../src/data/muSkillsAndClasses';
import { EVENT_SETS, SHOP_SETS } from '../src/data/legendarySets';
import { npcStock } from '../src/data/npcCommerce';
import { walletArt } from '../src/data/walletArt';
import { createSkillBuffEffect, decodeDuelToken, encodeDuelToken } from '../src/game/combatAndProgression';
import { restoreManaTechnique } from '../src/data/skillSupport';
import { rollFlyffDrops } from '../src/data/flyffEconomy';
import { ITEM_BY_ID } from '../src/data/itemCatalog';
import authoredSkills from '../src/data/finalJobSkills.json' with {type:'json'};
import type { MuCharacter } from '../src/types/game';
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
    assert.ok(weapons.length===10);
    for (const item of weapons) {
      const allowed = armamentClasses(itemModelFile(item));
      assert.ok(allowed?.includes(cls),item.name);
    }
    const sets = [...SHOP_SETS,...EVENT_SETS].filter(set=>set.cls===cls);
    assert.equal(sets.length,20);
    for (const set of sets) {
      const weapon = set.pieces.find(item=>item.slot==='weapon')!;
      assert.deepEqual(armamentClasses(itemModelFile(weapon)),[cls],weapon.name);
      const armor = set.pieces.find(item=>item.slot==='armor')!;
      for (const sex of ['male','female'] as const) assert.ok(exists(armorModelFile(armor,sex)),armor.name);
    }
  }
});

test('each blacksmith class has its own sets, weapons, shields and jewelry portraits', () => {
  const blacksmith = {role:'blacksmith'} as NpcDef;
  const names = new Set<string>();
  for (const cls of classes) {
    const sets=SHOP_SETS.filter(set=>set.cls===cls);
    assert.equal(sets.length,10);
    const shop=npcStock(blacksmith,{classType:cls,sex:'female'},1);
    const jewelry=shop.filter(item=>['pendant','ring1','ring2'].includes(item.slot));
    assert.equal(shop.filter(item=>item.slot==='weapon').length,10);
    assert.equal(shop.filter(item=>item.slot==='shield').length,cls==='DL'?0:10);
    assert.equal(jewelry.length,30);
    for (const item of jewelry) {
      const portrait=itemPortraitFile(item,'female');
      assert.ok(portrait?.endsWith('.webp') && exists(portrait),item.name);
      names.add(portrait);
    }
    assert.ok(shop.every(item=>sets.some(set=>set.name===item.setName)));
  }
  assert.equal(names.size,150);
});

test('shop, invasions and field rewards use separate collections and valid item artwork', () => {
  const shopWeapons = new Set(SHOP_SETS.map(set=>itemModelFile(set.pieces.find(i=>i.slot==='weapon')!)));
  const eventWeapons = new Set(EVENT_SETS.map(set=>itemModelFile(set.pieces.find(i=>i.slot==='weapon')!)));
  assert.equal(shopWeapons.size,50);
  assert.equal(eventWeapons.size,50);
  assert.equal(shopWeapons.intersection(eventWeapons).size,0);
  for (const file of [...shopWeapons,...eventWeapons]) assert.ok(exists(file),file);
  const jewelry = [...SHOP_SETS,...EVENT_SETS].flatMap(set=>set.pieces.filter(i=>i.category==='jewelry'));
  const models = jewelry.map(item=>itemModelFile(item));
  assert.equal(new Set(models).size,300);
  for (const model of models) {
    assert.ok(exists(model),model);
    assert.ok(exists(collectionIcon(model)),model);
  }
  assert.ok(ITEM_BY_ID.get('ascension-stellar-artisan-set-dl-0-weapon')?.dropExclusive);
  const dropped = new Set<string>();
  let state=1097;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);
  for (const level of [3,27,48,78,99]) for(let i=0;i<2000;i++) {
    for(const id of rollFlyffDrops({id:'fixture',name:'Fixture',level},random)) dropped.add(id);
  }
  for (const id of dropped) assert.ok(!ITEM_BY_ID.get(id)?.legend,`Common drop leaked: ${id}`);
  for (const slot of ['weapon','armor','pendant','ring1','ring2']) {
    assert.ok([...dropped].some(id=>ITEM_BY_ID.get(id)?.slot===slot),slot);
  }
});

test('every collection piece has an image and Force Master retires shields without losing them', () => {
  for (const set of [...SHOP_SETS,...EVENT_SETS]) {
    const shield = set.pieces.find(item=>item.slot==='shield');
    assert.equal(Boolean(shield),set.cls!=='DL');
    for (const sex of ['male','female'] as const) {
      for (const item of set.pieces) assert.ok(exists(itemPortraitFile(item,sex)),item.name+' '+sex);
      const suit = armorModelFile(set.pieces.find(item=>item.slot==='armor')!,sex)!;
      assert.ok(exists('ui/conjuntos/'+suit.split('/').pop()!.replace('.glb','.webp')),suit);
    }
  }
  const legacy = {...getStarterItemsForMuClass('h','Prueba','DK').find(i=>i.slot==='shield')!,
    improve:undefined,enhanceLevel:7,durability:31,isEquipped:true};
  assert.equal(itemFits({classType:'DL',sex:'male'},legacy),false);
  assert.deepEqual(stowForceMasterShield(legacy,'DL'),{...legacy,isEquipped:false});
  assert.equal(stowForceMasterShield(legacy,'DK'),legacy);
  assert.ok(!getStarterItemsForMuClass('h','Prueba','DL').some(i=>i.slot==='shield'));
  assert.ok(ITEM_BY_ID.get('invasion-artisan-set-dl-0-shield')?.dropExclusive);
});

test('all ten mana techniques behave differently and original power clips stay inside their class', () => {
  const signature = new Set<string>();
  const owners = new Map<string,HeroClass>();
  const hero = { hp:50,maxHp:200,sd:60,maxSd:200,mp:40,maxMp:200,ag:35,maxAg:200 } as MuCharacter;
  for (const cls of classes) {
    for (const f of ['male','female']) {
      const raw = readFileSync(new URL(`../public/flyff-vagrant/personajes/${cls}/${cls}_${f}.glb`,import.meta.url));
      const doc = JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString());
      for (const [idx,spec] of authoredSkills[cls].entries()) {
        assert.equal(doc.animations.find((a:{name:string})=>a.name==='power_'+idx)?.extras.motion,spec.motion);
        assert.ok(!owners.has(spec.motion) || owners.get(spec.motion)===cls,spec.motion);
        owners.set(spec.motion,cls);
      }
    }
    for (const skill of MU_SKILLS[cls].filter(s=>s.isBuff)) {
      const effect = createSkillBuffEffect(skill,1);
      assert.equal(effect.remainingSec,60);
      signature.add(JSON.stringify([effect.bonus,restoreManaTechnique(hero,skill,1)]));
    }
  }
  assert.equal(signature.size,10);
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

test('all vendor offers in every region have a portrait and an available 3D asset', () => {
  const offers = new Map<string, ShopItemDef>();
  for (const sex of ['male','female'] as const) {
    offers.clear();
    for (const map of MU_MAPS) for (const npc of map.npcs) {
      for (const cls of classes) {
        for (const item of npcStock(npc,{sex,classType:cls},1)) offers.set(item.id,item);
      }
    }
    for (const set of SHOP_SETS) for (const item of set.pieces) offers.set(item.id,item);
    for (const [variant] of wingCraftNames.entries()) {
      const wing = wingCraftOffer(variant)!;
      offers.set(wing.id,wing);
    }
    for (const item of offers.values()) {
      const pet = item.slot==='pet' && companionPortrait(item.name);
      assert.ok(exists(pet ? pet.replace('./flyff-vagrant/','') : itemPortraitFile(item,sex)),item.name);
      assert.ok(exists(previewModelFile(item,sex)),item.name);
    }
  }
  assert.deepEqual([walletArt.bless.label,walletArt.soul.label,walletArt.life.label],['Bless','Soul','Life']);
});

test('equipment light ramps from +6 through the requested percentages and caps at +13', async () => {
  const { gearGlowStrength, GEAR_GLOW_LEVELS } = await import('../src/data/equipmentEffects');
  assert.deepEqual(GEAR_GLOW_LEVELS.map(gearGlowStrength), [.2,.3,.4,.5,.6,.7,.8,1]);
  assert.equal(gearGlowStrength(5),0);
  assert.equal(gearGlowStrength(15),1);
  assert.equal(gearGlowStrength(NaN),0);
});
