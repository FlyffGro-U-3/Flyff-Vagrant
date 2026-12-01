import { canonicalPartyMana, PARTY_MANA_MS } from './partyMana.ts';
import { updateTradeJournal } from './tradeJournal.ts';
import type { MuItem, RoomPeer } from '../types/game.ts';
import { validInviteAsset, validTradeId } from './inviteTrade.ts';

export const MAX_TRADE_ZEN=1_000_000;
export type TradeBasket={items:MuItem[];zen:number};
export type TradeView={id:string;host:string;players:[string,string];baskets:[TradeBasket,TradeBasket];revision:number;ready:string[];phase:'offer'|'prepare'};
export type PartyView={id:string;leader:string;members:string[]};
export type SocialMessage={type:string;[key:string]:unknown};
type Client={peer:RoomPeer;ws:{send:(raw:string)=>void;isOpen:()=>boolean}};
type Invite={id:string;kind:'trade'|'party';from:string;to:string;expires:number};
export type TradeDecision={id:string;host:string;players:[string,string];commit:boolean};
const empty=():TradeBasket=>({items:[],zen:0});
export function validBasket(value:unknown): value is TradeBasket {
  const b=value as TradeBasket|undefined;
  return !!b && Number.isSafeInteger(b.zen) && b.zen>=0 && b.zen<=MAX_TRADE_ZEN &&
    Array.isArray(b.items) && b.items.length<=24 && new Set(b.items.map(i=>i?.id)).size===b.items.length &&
    b.items.every(item=>validInviteAsset({item})) && new TextEncoder().encode(JSON.stringify(b)).byteLength<=24_000;
}

export function createSocialHub() {
  const invites=new Map<string,Invite>(), trades=new Map<string,TradeView>(), parties=new Map<string,PartyView>();
  const timers=new Map<string,ReturnType<typeof setTimeout>>();
  const emit=(peers:Map<string,Client>,peer:string,msg:SocialMessage)=>{
    const ws=peers.get(peer)?.ws;
    if(ws?.isOpen())ws.send(JSON.stringify(msg));
  };
  const matchParty=(peer:string)=>[...parties.values()].find(p=>p.members.includes(peer));
  const shareParty=(peers:Map<string,Client>,p:PartyView)=>p.members.forEach(who=>emit(peers,who,{type:'social:party',party:p}));
  const tradePacket=(peers:Map<string,Client>,t:TradeView)=>t.players.forEach(who=>emit(peers,who,{type:'social:trade',trade:t}));
  const prepared=new Map<string,Set<string>>();
  const timeout=(id:string,ms:number,fn:()=>void)=>{
    clearTimeout(timers.get(id));
    const timer=setTimeout(()=>{timers.delete(id);fn();},ms);
    timers.set(id,timer);
  };
  const settling=new Set<string>();
  const finish=(peers:Map<string,Client>,t:TradeView,commit:boolean)=>{
    if(settling.has(t.id))return;
    settling.add(t.id);
    const base={id:t.id,host:t.host,players:t.players};
    void updateTradeJournal(t.id,t.host,old=>{
      if (old?.commit!==undefined)return old;
      return {...base,deadline:old?.deadline ?? Date.now(),commit:commit && !!old && Date.now()<old.deadline};
    }).then(d=>{
      if(d?.commit!==undefined)t.players.forEach(who=>emit(peers,who,{type:'social:decision',decision:d}));
    }).catch(()=>{
      t.players.forEach(who=>emit(peers,who,{type:'social:notice',text:'TRADE pendiente. Vuelve a una sala del mismo anfitrión para recuperar la decisión.'}));
    }).finally(()=>{
      trades.delete(t.id);prepared.delete(t.id);clearTimeout(timers.get(t.id));timers.delete(t.id);settling.delete(t.id);
    });
  };
  const leaveParty=(peers:Map<string,Client>,peer:string)=>{
    const p=matchParty(peer);
    if(!p)return;
    p.members=p.members.filter(id=>id!==peer);
    emit(peers,peer,{type:'social:party',party:null});
    if(p.members.length<=1){
      parties.delete(p.id);p.members.forEach(who=>emit(peers,who,{type:'social:party',party:null}));
    }else {if(p.leader===peer)p.leader=p.members[0];shareParty(peers,p);}
  };
  const partyMana = new Map<string,Map<string,number>>();
  const sameParty = (first:string,second:string) => !!matchParty(first)?.members.includes(second);
  const activeTrade=(peer:string)=>[...trades.values()].some(t=>t.players.includes(peer));
  function message(peers:Map<string,Client>,host:string,who:string,m:SocialMessage,online=true) {
    if(m.type==='social:mana'){
      const party=matchParty(who), sender=peers.get(who)?.peer;
      const skill=canonicalPartyMana(sender?.classType,m.skillId);
      if(!online || !party || !sender || !skill) return;
      const limits=partyMana.get(who) ?? new Map<string,number>();
      const now=Date.now();
      if((limits.get(skill.id) ?? 0)>now)return;
      limits.set(skill.id,now+PARTY_MANA_MS);partyMana.set(who,limits);
      for(const target of party.members) if(target!==who)
        emit(peers,target,{type:'social:mana',partyId:party.id,from:who,skillId:skill.id});
      return;
    }
    const other=typeof m.target==='string' ? peers.get(m.target) : undefined;
    if(m.type==='social:invite' && other && m.target!==who && (m.kind==='party'||m.kind==='trade')){
      if ([...invites.values()].some(i=>i.from===who&&i.kind===m.kind)) return;
      if(m.kind==='trade' && (activeTrade(who)||activeTrade(other.peer.peerId))) {
        emit(peers,who,{type:'social:notice',text:'Ya hay un intercambio abierto.'});return;
      }
      const i:Invite={id:crypto.randomUUID(),kind:m.kind,from:who,to:other.peer.peerId,expires:Date.now()+10000};
      invites.set(i.id,i);timeout(i.id,10000,()=>invites.delete(i.id));
      emit(peers,i.to,{type:'social:invitation',invite:i,name:peers.get(who)?.peer.name});
      emit(peers,who,{type:'social:notice',text:'Invitación enviada.'});
      return;
    }
    if(m.type==='social:party-leave'){leaveParty(peers,who);return;}
    if(!validTradeId(m.id))return;
    if(m.type==='social:respond'){
      const i=invites.get(m.id);
      if(!i||i.to!==who||i.expires<=Date.now()||!peers.has(i.from))return;
      invites.delete(i.id);clearTimeout(timers.get(i.id));timers.delete(i.id);
      if(m.accept!==true){emit(peers,i.from,{type:'social:notice',text:'Invitación rechazada.'});return;}
      if(i.kind==='party'){
        const current=matchParty(i.from), joined=matchParty(who);
        if(joined || (current && (current.leader!==i.from || current.members.length>=32))){
          emit(peers,who,{type:'social:notice',text:'Sal de tu Party actual o pide al líder que te invite.'});return;
        }
        const p=current ?? {id:i.id,leader:i.from,members:[i.from]};
        p.members.push(who);parties.set(p.id,p);shareParty(peers,p);
      }else{
        if(activeTrade(who)||activeTrade(i.from))return;
        const t:TradeView={id:i.id,host,players:[i.from,who],revision:0,phase:'offer',ready:[],baskets:[empty(),empty()]};
        trades.set(t.id,t);tradePacket(peers,t);
        timeout(t.id,180000,()=>finish(peers,t,false));
      }
      return;
    }
    const t=trades.get(m.id);
    if(m.type==='social:recover'){
      if(t || typeof m.partner!=='string' || m.host!==host || m.partner===who)return;
      const id=m.id, partner=m.partner;
      void updateTradeJournal(id,host,old=>{
        if(!old || !old.players.includes(who) || !old.players.includes(partner))return;
        if(old.commit===undefined && old.deadline<=Date.now())return {...old,commit:false};
        return old;
      }).then(d=>{
        if (d?.commit!==undefined)emit(peers,who,{type:'social:decision',decision:d});
        else emit(peers,who,{type:'social:notice',text:'La decisión TRADE todavía no está disponible. Vuelve a entrar.'});
      }).catch(()=>{});
      return;
    }
    if(!t||!t.players.includes(who)||settling.has(t.id))return;
    if(m.type==='social:cancel'){finish(peers,t,false);return;}
    if(m.revision!==t.revision)return;
    if(t.phase==='offer' && m.type==='social:basket' && validBasket(m.basket)){
      t.baskets[t.players[0]===who?0:1]=m.basket;t.ready=[];t.revision++;tradePacket(peers,t);
    }
    if(t.phase==='offer' && m.type==='social:accept'){
      if(!t.baskets.some(b=>b.zen||b.items.length))return;
      if(!t.ready.includes(who))t.ready.push(who);
      if(t.ready.length===2){
        t.phase='prepare';
        const deadline=Date.now()+15000;
        void updateTradeJournal(t.id,t.host,old=>old??{id:t.id,host:t.host,players:t.players,deadline})
          .then(()=>{
            if(trades.get(t.id)!==t||settling.has(t.id))return;
            timeout(t.id, Math.max(0,deadline-Date.now()),()=>finish(peers,t,false));
            tradePacket(peers,t);
          }).catch(()=>finish(peers,t,false));
      }else tradePacket(peers,t);
    }
    if(t.phase==='prepare' && m.type==='social:prepared'){
      const checked=prepared.get(t.id) ?? new Set<string>();
      checked.add(who);prepared.set(t.id,checked);
      if(checked.size===2)finish(peers,t,true);
    }
  }
  const leave=(peers:Map<string,Client>,who:string)=>{
    for(const i of invites.values())if(i.from===who||i.to===who){invites.delete(i.id);clearTimeout(timers.get(i.id));timers.delete(i.id);}
    for(const t of trades.values())if(t.players.includes(who))finish(peers,t,false);
    leaveParty(peers,who);
    partyMana.delete(who);
  };
  return {message,leave,sameParty};
}
