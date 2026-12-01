import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FLYFF_ECONOMY_CATALOG, equippedGearBonuses, rollFlyffDrops } from '../src/data/flyffEconomy.ts';
import type { MuItem } from '../src/types/game.ts';

const items = new Map(FLYFF_ECONOMY_CATALOG.map(item => [item.id, item]));
const samples = (...values: number[]) => () => values.shift() ?? .99;

test('regional level cap and multi-billion Penya prices survive the Flyff catalog', () => {
  const doom = items.get('flyff_doom')!;
  assert.equal(doom.zenCost, 5_000_000_000);
  assert.equal(doom.sourceLevel, 120);
  assert.equal(doom.requiredLevel, 99);
  assert.equal(items.get('flyff_historic')?.zenCost, 475_000_000);
  assert.equal(items.get('flyff_zeroth')?.maxDmg, 264);
  assert.equal(items.get('flyff_nox_f_armor')?.zenCost, 150_000_000);
  for (const item of items.values()) {
    assert.ok(item.requiredLevel! >= 1 && item.requiredLevel! <= 99);
    if (item.dropExclusive) assert.deepEqual(item.vendorRoles, []);
  }
});

test('normal enemies cannot drop competitive or exclusive gear even with a configured pool', () => {
  const normal = { id: 'aibatt', name: 'Aibatt', level: 1, drops: ['flyff_doom', 'flyff_crystal'] };
  const forcedRolls = rollFlyffDrops(normal, () => 0);
  assert.deepEqual(forcedRolls, ['flyff_hp_small', 'flyff_wooden']);
  assert.deepEqual(rollFlyffDrops({ ...normal, level: 61 }, () => 0),
    ['flyff_hp_large', 'flyff_bastard', 'flyff_element_card']);
});

test('giants guarantee a piece, and unique drops are boss specific with an independent rate', () => {
  const khan = { id: 'beast_overlord_khan', name: 'Beast Overlord Khan', level: 80, isBoss: true };
  assert.deepEqual(rollFlyffDrops(khan, () => .99), ['flyff_kaleonizer']);
  assert.deepEqual(rollFlyffDrops(khan, samples(0, .99, .99, .00049)), ['flyff_bastard', 'flyff_crystal']);
  assert.deepEqual(rollFlyffDrops(khan, samples(0, .99, .99, .0005)), ['flyff_bastard']);
  assert.deepEqual(rollFlyffDrops({ ...khan, id: 'other', name: 'Otro' }, () => .99), ['flyff_kaleonizer']);
  assert.deepEqual(rollFlyffDrops({ ...khan, isBoss: false }, () => .99), []);
});

test('set bonuses require four distinct, equipped, intact pieces from the same set', () => {
  const pieces = [...items.values()].filter(item => item.setName === 'Blain').map(item => ({
    ...item, isEquipped: true, durability: 100, charId: 'hero', acquiredAt: '', originalOwner: 'Hero',
  } satisfies MuItem));
  assert.deepEqual(equippedGearBonuses(pieces), { hpPct: 15, defensePct: 15, blockPct: 15 });
  assert.deepEqual(equippedGearBonuses([...pieces.slice(0, 3), pieces[0]]), {});
  assert.deepEqual(equippedGearBonuses(pieces.map((item, i) => ({ ...item, durability: i === 0 ? 0 : 100 }))), {});
});

test('jewels have one shared roll per kill and respect disabled loot', () => {
  const m = {id:'a',name:'A',level:1};
  assert.deepEqual(rollFlyffDrops(m, samples(.99,.99,.19999,.7)), ['life']);
  assert.deepEqual(rollFlyffDrops(m, samples(.99,.99,.2)), []);
  assert.deepEqual(rollFlyffDrops({...m,drops:[]}, () => 0), []);
});

test('forge charges all ingredients and handles both sides of the success boundary', async () => {
  const {forge} = await import('../src/data/jewelForge.ts');
  const wallet = {bless:5, soul:5, life:4, harmony:1};
  for (let n=0;n<9;n++) {
    const item = {...items.get('flyff_wooden')!, enhanceLevel:n} as MuItem;
    const jewel = n<6?'bless':'soul';
    assert.equal(forge(item,wallet,n<6?'soul':'bless'),null);
    assert.equal(forge(item,wallet,jewel,()=>.49999)?.level,n+1);
    assert.equal(forge(item,wallet,jewel,()=>.5)?.level,Math.max(0,n-1));
    assert.equal(forge(item,wallet,jewel,()=>.89999)?.level,Math.max(0,n-1));
    assert.equal(forge(item,wallet,jewel,()=>.9)?.level,n);
  }
  for (let n=9;n<13;n++) {
    const item = {...items.get('flyff_wooden')!, enhanceLevel:n} as MuItem;
    assert.deepEqual(forge(item,wallet,'soul',()=>.29999)?.cost,{bless:n-7,soul:n-7,life:n-8,harmony:0});
    assert.equal(forge(item,wallet,'soul',()=>.29999)?.level,n+1);
    const chance=n===12?.4:.45;
    assert.equal(forge(item,wallet,'soul',()=>chance)?.level,n-1);
    assert.equal(forge(item,wallet,'soul',()=>.99)?.level,n);
    assert.equal(forge(item,{...wallet,life:n-9},'soul'),null);
  }
  const item = items.get('flyff_wooden')! as MuItem;
  const life = forge(item,wallet,'life',samples(0,.99,0,0,0))!;
  assert.equal(new Set(life.options).size,3);
  assert.equal(forge({...item,lifeOptions:life.options},wallet,'life',()=>.9)?.options.length,2);
});

test('the four capitals have separate shops and Flaris merchants use the requested coordinates', async () => {
  const {default:config} = await import('../ADMIN/npcs.json',{with:{type:'json'}});
  const roles = ['blacksmith','chaos_goblin','jewels','pets','potion'];
  for (const name of ['flaris','robledal','puerto','ceniza']) {
    assert.deepEqual(config.npcs.filter(n=>n.mapId===name).map(n=>n.role).sort(),roles);
  }
  const flaris = config.npcs.filter(n=>n.mapId==='flaris');
  assert.deepEqual(flaris.map(n=>[n.role,n.x,n.z]), [
    ['blacksmith',1337,1192],['pets',1319,1192],['potion',1334,1202],
    ['chaos_goblin',1325,1204],['jewels',1328,1187],
  ]);
});

test('new wings require two distinct owned and unequipped items, a +13 from a shop, and the exact materials', async () => {
  const {canCraftWing} = await import('../src/data/wingCraft.ts');
  const hero = {id:'owner',soul:932,bless:643,life:433,zen:1_000_000} as import('../src/types/game.ts').MuCharacter;
  const gear = {id:'a',charId:hero.id,slot:'armor',isEquipped:false,enhanceLevel:0} as import('../src/types/game.ts').MuItem;
  const catalyst = {...gear,id:'b',enhanceLevel:13,boughtFromNpc:true as const};
  assert.equal(canCraftWing(hero,gear,catalyst),true);
  assert.equal(canCraftWing(hero,catalyst,catalyst),false);
  assert.equal(canCraftWing(hero,gear,{...catalyst,enhanceLevel:12}),false);
  assert.equal(canCraftWing(hero,gear,{...catalyst,boughtFromNpc:undefined,legend:'event'}),false);
  assert.equal(canCraftWing(hero,gear,{...catalyst,charId:'other'}),false);
  assert.equal(canCraftWing(hero,{...gear,isEquipped:true},catalyst),false);
  for (const key of ['soul','bless','life','zen'] as const) {
    assert.equal(canCraftWing({...hero,[key]:hero[key]-1},gear,catalyst),false);
  }
});

test('the four crafted wings start at +0 and use Bless, Soul and mixed jewels up to +13 only', async()=>{
  const {wingCraftOffer,wingCraftNames}=await import('../src/data/wingCraft.ts');
  const {forge}=await import('../src/data/jewelForge.ts');
  const wallet={bless:100,soul:100,life:100,harmony:100};
  for(const [variant,name] of wingCraftNames.entries()) {
    const def=wingCraftOffer(variant)!;
    assert.equal(def.name,name);
    assert.equal(def.enhanceLevel,0);
    let item={...def,id:'forged',charId:'hero',isEquipped:false} as MuItem;
    for(let level=0;level<13;level++){
      const result=forge(item,wallet,level<6?'bless':'soul',()=>0)!;
      assert.equal(result.level,level+1);
      if(level>=9)assert(result.cost.life>0 && result.cost.bless>0 && result.cost.soul>0);
      item={...item,enhanceLevel:result.level};
    }
    assert.equal(forge(item,wallet,'soul'),null);
    assert.equal(forge(item,wallet,'harmony'),null);
  }
  assert.equal(wingCraftOffer(4),undefined);
});
