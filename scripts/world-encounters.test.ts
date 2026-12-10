import assert from 'node:assert/strict';
import { FLARIS_PREVIEW, PREVIEW_CAMERA_DISTANCE, PREVIEW_HOVER_HEIGHT, flarisArrival } from "../src/game/heroPreview.ts";
import { test } from 'node:test';
import { FramePacer } from "../src/game/FramePacer.ts";
import { CAMP_SIZE, populateRegionalCamps, regionalTemplate, reachableHuntingLand, SpawnGrid } from '../src/game/encounters.ts';
import { CRATER_NPC_SAFE_RADIUS, inProtectedArea } from '../src/game/worldRegions.ts';
import { damageAgainstMonster, MONSTER_POWER_ENERGY, monsterCombatStats } from '../src/game/monsterCombat.ts';
import { flightHeight } from '../src/game/content/WingRig.ts';
import { waterGeometry } from '../src/game/content/WaterSurface.ts';

test('regions have repeatable camps of ten, with global separation and coverage', () => {
  const ids = ['flaris', 'robledal', 'puerto_bruma', 'crater_ceniza'];
  const sites = [{ x: 80, z: 140, model: 'aibatt', name: 'Aibatt', level: 1 }];
  const regions = ids.map((id, i) => ({
    id, count: 100, groupSize:CAMP_SIZE, contains: (x: number, z: number) => (x >= 480 ? 1 : 0) + (z >= 480 ? 2 : 0) === i,
    allows: (x: number, z: number) => z >= 120 && (x < 290 || x > 390),
  }));
  const create = () => populateRegionalCamps(960, regions, sites);
  const camps = create();
  assert.deepEqual(camps, create());
  const centers: { x: number; z: number }[] = [];
  for (const region of regions) {
    const members = camps.get(region.id)!;
    assert.ok(members.length > 40);
    assert.equal(members.length % region.groupSize, 0);
    members.forEach((member, i) => {
      assert.equal(member.camp, Math.floor(i / region.groupSize));
      assert.ok(region.contains(member.x, member.z) && region.allows(member.x, member.z));
      if (i % region.groupSize === 0) centers.push(member);
    });
  }
  assert.ok(camps.get('flaris')!.some(member => member.site?.model === 'aibatt'));
  for (const [i, a] of centers.entries()) for (const b of centers.slice(i + 1)) {
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) >= 100 - 1e-8);
  }
  const grid = new SpawnGrid<{ x: number; z: number }>();
  for (const center of centers) grid.add(center.x, center.z, center);
  const { x, z } = centers[0];
  assert.deepEqual(new Set([...grid.near(x, z, 110)].filter(m => Math.hypot(m.x - x, m.z - z) <= 110)),
    new Set(centers.filter(m => Math.hypot(m.x - x, m.z - z) <= 110)));
});

test('flight covers 2 meters without a discontinuity at the next wingbeat', () => {
  assert.equal(flightHeight(0), flightHeight(1));
  assert.equal(flightHeight(0.5) - flightHeight(0), 2);
  assert.ok(flightHeight(0.75) < flightHeight(0.5));
});

test('regional monster levels rise with distance from the protected capital', () => {
  const choices = [{ level: 1 }, { level: 10 }, { level: 20 }, { level: 25 }];
  assert.equal(regionalTemplate(choices, 0, 90, 90, 1, 25).level, 1);
  assert.equal(regionalTemplate(choices, 0, 840, 90, 1, 25).level, 25);
  assert.ok(regionalTemplate(choices, 0, 465, 90, 1, 25).level > 1);
});

test('water cells share edges and invalid or duplicate cells emit no extra faces', () => {
  const cell = { x: 16, z: 16, height: 80, size: 32, textureId: 2 };
  const data = waterGeometry([cell, cell, { ...cell, x: 48 }, { ...cell, height: -1 }, { ...cell, textureId: 1 }]);
  assert.equal(data.indices?.length, 12);
  const positions = Array.from(data.positions!);
  assert.ok(positions.filter((_,i)=>i%3===1).every(y=>y===80));
  assert.deepEqual(positions.slice(9, 12), positions.slice(12, 15));
  assert.deepEqual(positions.slice(6, 9), positions.slice(15, 18));
});

test('Madrigal has one regional coordinate space and four distinct routes at every capital', async () => {
  const {nearestRegion,capitalPortals} = await import('../src/game/worldRegions.ts');
  const maps = ['flaris','robledal','puerto_bruma','crater_ceniza'].map((id,i)=>({
    id,spawn:[{x:1336,z:1281},{x:520,z:2440},{x:2300,z:2390},{x:2540,z:490}][i],
  }));
  const portals = capitalPortals(maps);
  assert.equal(new Set(portals.map(p=>p.id)).size,16);
  for (const map of maps) {
    const local = portals.filter(p=>p.from.id === map.id);
    assert.equal(local.length,4);
    assert.deepEqual(local.map(p=>p.target.id),maps.map(m=>m.id));
    for (const p of local) {
      assert.equal(nearestRegion(maps,p.x,p.z).id,map.id);
      assert.equal(Math.round(Math.hypot(p.x-map.spawn.x,p.z-map.spawn.z)),24);
    }
  }
  const visits = new Set();
  for (let i=0;i<=100;i++) visits.add(nearestRegion(maps,1336+1204*i/100,1281-791*i/100).id);
  assert.deepEqual([...visits],['flaris','crater_ceniza']);
});

test('Puerto camps avoid land disconnected from arrival and reach both sides of the port', () => {
  const spawn = { x: 500, z: 600 };
  const land = (x: number, _z: number) => x < 800 || x >= 875;
  const ground = reachableHuntingLand(1200, spawn, land, (x, z) => x > 690 && z < 300 ? 100 : 10);
  assert.equal(ground(950, 600), false, 'a dry island is not reachable');
  assert.equal(ground(730, 250), false, 'a sheer rise is not reachable');
  assert.equal(ground(660, 250), true, 'connected land is reachable');
  const allowed = (x: number, z: number) => ground(x, z) && Math.hypot(x - spawn.x, z - spawn.z) > 262;
  const region = { id: 'puerto', count: 100, contains: () => true, allows: allowed };
  const camps = populateRegionalCamps(1200, [region], []).get('puerto')!;
  assert.ok(camps.every(camp => allowed(camp.x, camp.z)));
  assert.ok(camps.some(camp => camp.z < 250) && camps.some(camp => camp.z > 950));
  assert.ok(camps.some(camp => Math.hypot(camp.x - spawn.x, camp.z - spawn.z) < 330));
  assert.ok(camps.length % CAMP_SIZE === 0);
});

test('Cráter protects 100 m from arrival and 20 m from each NPC', () => {
  const zones = [{ x: 2540, z: 490, radius: 100 }, { x: 2420, z: 918, radius: CRATER_NPC_SAFE_RADIUS }];
  assert.ok(inProtectedArea(2640, 490, 0, zones));
  assert.ok(!inProtectedArea(2640.1, 490, 0, zones));
  assert.ok(inProtectedArea(2420, 938, 0, zones));
  assert.ok(!inProtectedArea(2420, 938.1, 0, zones));
  assert.ok(inProtectedArea(2420, 940, 2, zones));
});

test('regional stats advance and a starter cannot do comparable damage to late monsters', () => {
  for (const [low, high] of [[1, 27], [28, 48], [49, 76], [77, 99]]) {
    const early = monsterCombatStats(low), late = monsterCombatStats(high);
    assert.ok(late.maxHp > early.maxHp && late.maxEnergy > early.maxEnergy && late.strength > early.strength);
    assert.ok(early.maxEnergy >= MONSTER_POWER_ENERGY);
  }
  const late = monsterCombatStats(99), boss = monsterCombatStats(99, true);
  assert.ok(boss.maxHp > late.maxHp && boss.strength > late.strength);
  assert.ok(damageAgainstMonster(250, late.defense, 1, 0, 99) < damageAgainstMonster(250, late.defense, 99, 0, 99) / 20);
  assert.ok(damageAgainstMonster(250, late.defense, 30, 2, 99) > damageAgainstMonster(250, late.defense, 30, 0, 99));
});

test('flight follows camera pitch, stays aloft, caps at 500 m and lands gradually', async () => {
  const {flightAltitude} = await import('../src/game/flight.ts');
  let h = 0;
  for (let i=0;i<2000;i++) h=flightAltitude('flight',h,2.4,1,.02);
  assert.equal(h,500);
  assert.equal(flightAltitude('flight',h,1.1,0,.1),500);
  for(let i=0;i<2000;i++) h=flightAltitude('flight',h,.7,1,.02);
  assert.equal(h,4);
  assert.ok(flightAltitude('landing',h,1,1,.05) < h);
  assert.equal(flightAltitude('landing',1,1,1,.1),0);
});

test('level gaps apply after reset and offensive skills respect the class reach',async()=>{
  const {earnsHuntingXp,unlockLevel,combatReach}=await import('../src/game/huntingRules.ts');
  const {MU_SKILLS}=await import('../src/data/muSkillsAndClasses.ts');
  assert(!earnsHuntingXp(11,88));assert(!earnsHuntingXp(22,88));assert(earnsHuntingXp(1,10));assert(!earnsHuntingXp(1,11));
  assert(earnsHuntingXp(88,88));assert(!earnsHuntingXp(88,70));
  assert.deepEqual([unlockLevel.flaris,unlockLevel.robledal,unlockLevel.puerto_bruma,unlockLevel.crater_ceniza],[1,27,48,77]);
  assert.deepEqual(combatReach,{DK:6,DL:6,DW:20,ELF:20,MG:16});
  for(const cls of Object.keys(MU_SKILLS) as (keyof typeof MU_SKILLS)[])
    assert(MU_SKILLS[cls].filter(s=>!s.isBuff).every(s=>s.range===combatReach[cls]));
});

test('extra camps double the hunting groups without moving the original camps or filling protected terrain', () => {
  const regions = ['flaris', 'robledal', 'puerto_bruma', 'crater_ceniza'].map((id, i) => ({
    id, count: 80, groupSize: i === 3 ? 10 : 5,
    contains: (x: number, z: number) => (x >= 480 ? 1 : 0) + (z >= 480 ? 2 : 0) === i,
    allows: (x: number, z: number) => z >= 120 && (x < 290 || x > 390),
  }));
  const original = populateRegionalCamps(960, regions, []);
  const expanded = populateRegionalCamps(960, regions.map((region, i) => ({...region, doubleCamps: i < 3})), []);
  for (const [i, region] of regions.entries()) {
    const base = original.get(region.id)!;
    const next = expanded.get(region.id)!;
    assert.ok(base.length > 0);
    assert.deepEqual(next.slice(0, base.length), base);
    assert.equal(next.length, base.length * (i < 3 ? 2 : 1));
    assert.ok(next.slice(base.length).every(m => m.extra && region.contains(m.x, m.z) && region.allows(m.x, m.z)));
  }
});

test('ground speed ignores Agility and caps stacked temporary speed effects',async()=>{
  const {groundMovementSpeed}=await import('../src/game/huntingRules.ts');
  assert.equal(groundMovementSpeed(14,0),14);
  assert.equal(groundMovementSpeed(14,5),14*1.05);
  assert.equal(groundMovementSpeed(14,1000),groundMovementSpeed(14,10));
});

test('continuous ocean covers the four edges without depending on sector loading',async()=>{
  const {oceanCells,SEA_LEVEL}=await import('../src/game/content/WaterSurface.ts');
  const size=3072, cells=oceanCells(size), sea=waterGeometry(cells);
  assert.equal(sea.positions?.length,48);
  assert.equal(sea.indices?.length,24);
  for (const cell of cells) {
    const r=cell.size/2, d=(cell.depth ?? cell.size)/2;
    assert.ok(cell.x+r<=0 || cell.x-r>=size || cell.z+d<=0 || cell.z-d>=size);
  }
  assert.ok(Math.min(...sea.positions!.filter((_,i)=>i%3!==1))<-950);
  assert.ok(Math.max(...sea.positions!.filter((_,i)=>i%3!==1))>size+950);
  assert.ok(sea.positions!.filter((_,i)=>i%3===1).every(y=>y===SEA_LEVEL));
});

test('display pacing respects 30 and 45 FPS on a jittery 60 Hz display and resumes after suspension', () => {
  for (const fps of [30, 45, 60]) {
    const pacer = new FramePacer();
    const frames = Array.from({ length: 600 }, (_, tick) => tick * 1000 / 60 + Math.sin(tick * 3) * .9)
      .filter(now => pacer.shouldRender(now, fps));
    assert.ok(Math.abs(frames.length - 10 * fps) <= 1, `${fps} FPS: ${frames.length} frames`);
    assert.ok(frames.slice(1).every((now, index) => now - frames[index] < 37));
    assert.equal(pacer.shouldRender(20_000, fps), true);
  }
});

test('character preview stands apart from the Flaris arrival beside an NPC', () => {
  assert.deepEqual(FLARIS_PREVIEW,{x:1328,z:1175});
  assert.equal(PREVIEW_CAMERA_DISTANCE,7);
  assert.equal(PREVIEW_HOVER_HEIGHT,2);
  const npc={id:'flaris-artisan',x:1328,z:1187};
  const spawn=flarisArrival([{id:'first',x:1337,z:1192},npc]);
  assert.equal(Math.hypot(spawn.x-npc.x,spawn.z-npc.z),3);
  assert.notDeepEqual(spawn,FLARIS_PREVIEW);
});

test('coastal sea fills the bay in the Flaris screenshots without replacing native water', async () => {
  const { readFileSync } = await import('node:fs');
  const { buildCoastalSea, isWaterCell, SEA_LEVEL } = await import('../src/game/content/WaterSurface.ts');
  const data = new URL('../public/flyff-vagrant/mundo/', import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('mundo.json',data),'utf8'));
  const raw = readFileSync(new URL('heightmap.f32',data));
  const water = new Set<string>();
  for (const tile of manifest.tiles) for (const cell of tile.water ?? []) {
    if (isWaterCell(cell)) water.add(`${Math.floor(cell.x/32)}:${Math.floor(cell.z/32)}`);
  }
  const native = (x:number,z:number) => water.has(`${Math.floor(x/32)}:${Math.floor(z/32)}`);
  const coast = buildCoastalSea(manifest.sizeMeters,(x,z)=>raw.readFloatLE((z/4*manifest.heightResolution+x/4)*4),native);
  assert.ok(coast.contains(1557,848));
  assert.ok(coast.contains(1540,800));
  assert.ok(!coast.contains(1518,908)); // high shore shown in the first screenshot
  assert.ok(!coast.contains(1328,1175)); // Flaris market
  for (const key of water) {
    const [x,z]=key.split(':').map(Number);
    assert.ok(!coast.contains(x*32+16,z*32+16));
  }
  assert.ok(coast.cells.length>4 && coast.cells.every(cell=>cell.height===SEA_LEVEL));
  const isolated = buildCoastalSea(64,(x,z)=>x>=24&&x<=40&&z>=24&&z<=40?0:50,()=>false);
  assert.ok(!isolated.contains(32,32));
});
