import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import { test } from 'node:test';
import { SHOP_SETS, EVENT_SETS, EVENT_SET_ITEMS, drawEventPieces, setSlots, jewelPrices } from '../src/data/legendarySets.ts';
import { createSocialHub, validBasket } from '../src/services/social.ts';
import { exclusiveAction } from '../src/services/exclusiveAction.ts';
import { createRoomHub, type RoomConnection } from '../src/services/roomHub.ts';
import { globalPost, updateGlobalFeed } from '../signaling/chat.mjs';
import { canEquip } from '../src/data/equipmentRules.ts';
import { MU_SKILLS } from '../src/data/muSkillsAndClasses.ts';
import type { RoomPeer, MuCharacter } from '../src/types/game.ts';

test('50 distinct sale sets and 50 exclusive event sets with all slots for each class', () => {
  assert.equal(SHOP_SETS.length,50);
  assert.equal(EVENT_SETS.length,50);
  assert.equal(new Set([...SHOP_SETS,...EVENT_SETS].map(s=>s.name)).size,100);
  for(const [sets,origin,options] of [[SHOP_SETS,'npc',6],[EVENT_SETS,'event',8]] as const){
    for(const set of sets){
      assert.deepEqual(set.pieces.map(i=>i.slot),[...setSlots(set.cls)]);
      assert(set.pieces.every(i=>i.setName===set.name && i.legend===origin && i.enhanceLevel===0 && i.excellentOpt.split(' · ').length===options));
      const cost=set.pieces.reduce((n,p)=>n+p.zenCost,0);
      if(origin==='npc')assert(cost>=(set.cls==='DL'?3_276_000:3_600_000) && cost<=9_000_000);
      else assert(set.pieces.every(p=>p.dropExclusive && p.vendorRoles.length===0));
    }
  }
  assert.equal(EVENT_SET_ITEMS.length,490);
  const low=drawEventPieces(()=>0), high=drawEventPieces(()=>.99);
  assert.equal(new Set(low).size,3);
  assert.equal(new Set(high).size,5);
  assert([...low,...high].every(id=>EVENT_SET_ITEMS.some(i=>i.id===id)));
  assert.equal(new Set(EVENT_SET_ITEMS.map(i=>i.id)).size,490);
  const byId = new Map(EVENT_SET_ITEMS.map(i=>[i.id,i]));
  let state = 121183;
  const rng = () => ((state = (Math.imul(state,1664525) + 1013904223) >>> 0) / 2**32);
  const seen = new Set<string>();
  for (let i=0;i<1600;i++) {
    const drop=drawEventPieces(rng);
    drop.forEach(id=>seen.add(id));
    assert.equal(new Set(drop.map(id=>byId.get(id)?.setName)).size,drop.length);
  }
  assert.equal(seen.size,490);
  assert.deepEqual(Object.values(jewelPrices),[6823,7933,6283]);
  const hero={classType:'MG',sex:'female',level:99,str:2500,agi:2500,vit:2500,ene:2500,cmd:2500} as MuCharacter;
  const dk=SHOP_SETS[0].pieces;
  assert(canEquip(hero,{...dk[0],classFilter:['DK'],sexFilter:'male'}));
  assert(!canEquip(hero,dk.find(i=>i.slot==='weapon')!));
  assert(!canEquip({...hero,str:220,agi:220,vit:220,ene:220,cmd:220},SHOP_SETS[5].pieces[0]));
});

test('rapid busy taps and taps during the result cooldown never queue writes', async () => {
  let now=1000, writes=0, done!:()=>void;
  const gate=exclusiveAction(450,()=>now);
  const first=gate(async()=>{writes++;await new Promise<void>(r=>{done=r;});});
  for(let i=0;i<30;i++)await gate(async()=>{writes++;});
  done();await first;
  now+=449;await gate(async()=>{writes++;});
  assert.equal(writes,1);
  now++;await gate(async()=>{writes++;});
  assert.equal(writes,2);
});

test('trade requires both current accepts and holds, and reconnect recovers its decision', async () => {
  const hub=createSocialHub();
  const history=new Map<string,any[]>();
  const peers=new Map(['a','b','c'].map(peerId=>{
    const rows:any[]=[];history.set(peerId,rows);
    return [peerId,{peer:{peerId,name:peerId} as RoomPeer,ws:{isOpen:()=>true,send:(raw:string)=>rows.push(JSON.parse(raw))}}] as const;
  }));
  const send=(id:string,type:string,extra:object)=>hub.message(peers,'a',id,{type:'social:'+type,...extra});
  const latest=(id:string,type:string)=>history.get(id)?.findLast(x=>x.type==='social:'+type);
  send('a','invite',{target:'b',kind:'trade'});
  const id=latest('b','invitation').invite.id;
  send('c','respond',{id,accept:true});assert(!latest('a','trade'));
  send('b','respond',{id,accept:true});
  assert(!validBasket({items:[],zen:1_000_001}));
  send('a','basket',{id,revision:0,basket:{items:[],zen:1_000_000}});
  send('a','accept',{id,revision:1});
  send('b','basket',{id,revision:1,basket:{items:[],zen:20}});
  send('b','accept',{id,revision:1});
  assert.deepEqual(latest('a','trade').trade.ready,[]);
  send('a','accept',{id,revision:2});send('b','accept',{id,revision:2});await flush();
  assert.equal(latest('b','trade').trade.phase,'prepare');
  send('a','prepared',{id,revision:2});send('c','prepared',{id,revision:2});
  assert(!latest('a','decision'));
  send('b','prepared',{id,revision:2});await flush();
  assert.equal(latest('a','decision').decision.commit,true);
  const newHub=createSocialHub();
  newHub.message(peers,'a','b',{type:'social:recover',id,host:'a',partner:'a'});await flush();
  assert.equal(history.get('b')?.filter(e=>e.type==='social:decision').length,2);
  send('a','invite',{target:'b',kind:'trade'});
  const cancelled=latest('b','invitation').invite.id;
  send('b','respond',{id:cancelled,accept:true});
  hub.leave(peers,'b');await flush();
  assert.equal(latest('a','decision').decision.commit,false);
});

test('event final blow pays one player, and first nearby pickup claims each drop once', () => {
  const hub=createRoomHub({lookupMob:()=>({hp:100,maxHp:100,respawnMs:4000,x:100,z:100}),confirmedTrades:true,code:'0'.repeat(24)});
  function player(peerId:string,x:number,create=false){
    let recv:(raw:string)=>void;
    const rows:any[]=[];
    const ws:RoomConnection={isOpen:()=>true,send:raw=>rows.push(JSON.parse(raw)),onClose:()=>{},onMessage:handler=>{recv=handler;}};
    hub.attach(ws,create);
    const send=(type:string,msg:object)=>recv(JSON.stringify({type,...msg}));
    send(create?'room:create':'room:join',{code:'0'.repeat(24),peer:{peerId,name:peerId,x,z:100,rotY:0,classType:'DK',worldRevision:'x',currentMapId:'flaris'}});
    return {rows,send};
  }
  const host=player('h',100,true), winner=player('w',100), distant=player('d',150);
  winner.send('mob:hit',{id:'event-flaris-red-1-1790000000000',damage:100,maxHp:100});
  const state=winner.rows.at(-1);
  assert.equal(state.eventKill,'w');assert.equal(state.reward,true);assert.equal(host.rows.at(-1).reward,false);
  assert(state.drops.length>=3 && state.drops.length<=5);
  distant.send('event:claim',{id:state.drops[0].id});assert.notEqual(host.rows.at(-1).type,'event:claimed');
  host.send('event:claim',{id:state.drops[0].id});winner.send('event:claim',{id:state.drops[0].id});
  assert.equal(winner.rows.at(-1).winner,'h');
  assert.equal(host.rows.filter(m=>m.type==='event:claimed').length,1);
});

test('global chat trims inputs and limits repeated sends', () => {
  const post=globalPost({sender:'1'.repeat(32), name:'  Novato  ', text:' Hola '});
  assert.equal(post.text,'Hola');
  assert.equal(globalPost({sender:'x',name:'Z',text:'Hola'}),null);
  assert.equal(globalPost({sender:'1'.repeat(32),name:'Z',text:'X'.repeat(241)}),null);
  const {messages}=updateGlobalFeed([],post,100);
  assert(updateGlobalFeed(messages,post,101).limited);
  assert.equal(updateGlobalFeed(messages,null,16*60*1000).messages.length,0);
});

test('party invitations require consent and keep membership up to 32', () => {
  const hub=createSocialHub();
  const events=new Map<string,any[]>();
  const peers=new Map(Array.from({length:33},(_,i)=>{
    const peerId='peer'+i, rows:any[]=[];events.set(peerId,rows);
    return [peerId,{peer:{peerId,name:peerId} as RoomPeer,ws:{isOpen:()=>true,send:(raw:string)=>rows.push(JSON.parse(raw))}}] as const;
  }));
  for(let i=1;i<=32;i++){
    const target='peer'+i;
    hub.message(peers,'peer0','peer0',{type:'social:invite',kind:'party',target});
    const id=events.get(target)?.at(-1).invite.id;
    hub.message(peers,'peer0',target,{type:'social:respond',id,accept:true});
  }
  assert.equal(events.get('peer0')?.findLast(m=>m.type==='social:party').party.members.length,32);
  assert(!events.get('peer32')?.some(m=>m.type==='social:party'));
  hub.leave(peers,'peer0');
  assert.equal(events.get('peer1')?.at(-1).party.leader,'peer1');
});

test('published bonuses and prices match the equipment delivered, without changing common loot', async()=>{
  const {vendorEquipment,refreshLegend}=await import('../src/data/legendarySets.ts');
  for(const [sets,count] of [[SHOP_SETS,6],[EVENT_SETS,8]] as const) for(const set of sets) for(const p of set.pieces){
    const effects=Object.values(p.gearBonus);
    assert.equal(effects.length,count);
    const shown=p.excellentOpt.split(' · ').map(opt=>Number(opt.match(/\+(\d+)%?$/)?.[1]));
    assert.deepEqual(shown,effects);
    assert.deepEqual(refreshLegend({...p,id:'owned',enhanceLevel:9,excellentOpt:'antigua'} as any).gearBonus,p.gearBonus);
  }
  const raw={...SHOP_SETS[0].pieces[0],legend:undefined,zenCost:1300,rarity:'normal'} as const;
  const offer=vendorEquipment(raw);
  assert.equal(offer.zenCost,3900);assert.equal(offer.legend,'npc');
  assert.equal(raw.zenCost,1300);assert.equal(raw.legend,undefined);
  assert.equal(vendorEquipment({...raw,slot:'consumable'}).zenCost,1300);
});

test('shared mana reaches only online Party members, uses the caster class and rejects repeats', () => {
  const hub=createSocialHub();
  const events=new Map<string,any[]>();
  const peers=new Map(['caster','partner','outsider'].map(peerId=>{
    const rows:any[]=[];events.set(peerId,rows);
    const peer={peerId,name:peerId,classType:'DW',currentMapId:peerId==='partner'?'robledal':'flaris'} as RoomPeer;
    return [peerId,{peer,ws:{isOpen:()=>true,send:(raw:string)=>rows.push(JSON.parse(raw))}}] as const;
  }));
  hub.message(peers,'caster','caster',{type:'social:invite',kind:'party',target:'partner'});
  const id=events.get('partner')?.at(-1).invite.id;
  hub.message(peers,'caster','partner',{type:'social:respond',id,accept:true});
  const support=MU_SKILLS.DW.find(s=>s.isBuff)!;
  const attack=MU_SKILLS.DW.find(s=>!s.isBuff)!;
  const foreign=MU_SKILLS.DK.find(s=>s.isBuff)!;
  const send=(who:string,skillId:string,online=true)=>hub.message(peers,'caster',who,{type:'social:mana',skillId,potency:9999},online);
  send('outsider',support.id);
  send('caster',support.id,false);
  send('caster',attack.id);
  send('caster',foreign.id);
  assert.equal(events.get('partner')?.filter(e=>e.type==='social:mana').length,0);
  send('caster',support.id);
  send('caster',support.id);
  const received=events.get('partner')?.filter(e=>e.type==='social:mana');
  assert.deepEqual(received,[{type:'social:mana',partyId:events.get('partner')?.find(e=>e.type==='social:party').party.id,from:'caster',skillId:support.id}]);
  assert.equal(events.get('caster')?.filter(e=>e.type==='social:mana').length,0);
  assert.equal(events.get('outsider')?.filter(e=>e.type==='social:mana').length,0);
});

test('only Party members on the encounter map share hunting XP beyond nearby range', () => {
  const code='0'.repeat(24);
  const hub=createRoomHub({confirmedTrades:true,code});
  const player=(peerId:string,currentMapId:string,create=false)=>{
    let recv!:(msg:string)=>void;
    const events:any[]=[];
    const ws:RoomConnection={isOpen:()=>true,send:raw=>events.push(JSON.parse(raw)),onClose:()=>{},onMessage:handler=>{recv=handler;}};
    hub.attach(ws,create);
    const send=(type:string,msg:object)=>recv(JSON.stringify({type,...msg}));
    send(create?'room:create':'room:join',{code,peer:{peerId,name:peerId,x:create?100:250,z:100,rotY:0,
      classType:'DW',worldRevision:'x',currentMapId}});
    return {send,events};
  };
  const host=player('host','flaris',true), party=player('party','flaris'), other=player('other','robledal'), outsider=player('outsider','flaris');
  for(const [id,viewer] of [['party',party],['other',other]] as const) {
    host.send('social:invite',{target:id,kind:'party'});
    viewer.send('social:respond',{id:viewer.events.findLast(e=>e.type==='social:invitation').invite.id,accept:true});
  }
  host.send('mob:hit',{id:'mob-flaris-1',damage:100,maxHp:100});
  assert.equal(party.events.at(-1).partyXp,true);
  assert.equal(other.events.at(-1).partyXp,false);
  assert.equal(outsider.events.at(-1).partyXp,false);
  host.send('mob:hit',{id:'mob-flaris-1',damage:100,maxHp:100});
  assert.equal(party.events.filter(e=>e.type==='mob:state').length,1);
});
