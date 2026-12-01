import { createRoomHub, type RoomConnection } from './roomHub';
import { CODE, roomCode } from '../../signaling/protocol.mjs';

const configuredOrigin = import.meta.env.VITE_INVITE_SIGNAL_URL?.trim();
function getSignalUrl(local=false) {
  try {
    const origin=new URL((!local && configuredOrigin) || location.origin);
    if(origin.username || origin.password || origin.search || origin.hash || origin.pathname!=='/' ||
        !['http:','https:'].includes(origin.protocol) ||
        (!local && configuredOrigin && origin.protocol!=='https:' && !import.meta.env.DEV))
      throw Error();
    return new URL('/api/invite/signal',origin);
  } catch { throw Error('Configura el origen HTTPS completo del puente de invitaciones.'); }
}
export type RoomListing = {id:string;name:string;locked:boolean;local:boolean};
export type RoomAccess = {id?:string;password?:string;local:boolean};
export async function listRooms(local=false) {
  const response=await fetch(new URL('/api/invite/rooms',getSignalUrl(local)),{cache:'no-store',signal:AbortSignal.timeout(8500)});
  const data=await response.json().catch(()=>null);
  if(!response.ok || !Array.isArray(data?.rooms)) throw Error('El directorio no está disponible.');
  const entries:RoomListing[]=Array.isArray(data.directory) ? data.directory.filter((r:RoomListing)=>
    typeof r?.id==='string' && /^[a-f0-9]{32}$/.test(r.id) && typeof r.name==='string' && typeof r.locked==='boolean'
    && !!r.local===local).map((r:RoomListing)=>({...r,local})) : [];
  return {entries,version:data.roomDirectoryVersion,local:data.localDiscovery===true};
}
export type GlobalMessage={id:string;sender:string;name:string;text:string;at:number};
export async function globalChat(post?:{sender:string;name:string;text:string}):Promise<GlobalMessage[]> {
  const response=await fetch(new URL('/api/chat/global',getSignalUrl()),{
    cache:'no-store',signal:AbortSignal.timeout(5000),
    ...(post?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(post)}:{}),
  });
  const data=await response.json().catch(()=>null);
  if(!response.ok || !Array.isArray(data?.messages))throw Error(data?.error ?? 'El chat global aún no está disponible en el puente.');
  return data.messages;
}
type Packet = { type: string; [key: string]: unknown };
type SignalReply = { host?:string; directoryId?:string; ticket?:string; answer?:RTCSessionDescriptionInit; iceServers?:RTCIceServer[];
  offers?:Array<{ticket:string;offer:RTCSessionDescriptionInit}>;
};
const delay = (ms:number, signal:AbortSignal) => new Promise<void>((resolve,reject)=>{
  signal.throwIfAborted();
  const done=()=>{ clearTimeout(timer); signal.removeEventListener('abort',cancel); };
  const cancel=()=>{ done();reject(signal.reason); };
  const timer=setTimeout(()=>{ done();resolve(); },ms);
  signal.addEventListener('abort',cancel,{once:true});
});

export class PeerRoom {
  private readonly stop = new AbortController();
  private readonly connections = new Set<RTCPeerConnection>();
  private guestChannel?: RTCDataChannel;
  private localReceive?: (raw:string)=>void;
  private localClose?: ()=>void;
  private host = '';
  private code = '';
  private local = false;
  private directoryId?:string;
  private viaDirectory = false;
  private ticket = '';
  private iceServers: RTCIceServer[] = !configuredOrigin
    ? [] : [{ urls:'stun:stun.l.google.com:19302' }];
  private hub?: ReturnType<typeof createRoomHub>;
  private manualPacket?: Packet;
  private entryPassword = '';
  private manualPeer?: RTCPeerConnection;
  private heartbeat?: ReturnType<typeof setInterval>;

  constructor(private message:(raw:string)=>void, private ended:(message:string)=>void, private lookupMob?: NonNullable<Parameters<typeof createRoomHub>[0]>['lookupMob']) {}

  private async signal(action:string, payload:Record<string,unknown>={}, closing=false): Promise<SignalReply> {
    const signalUrl=getSignalUrl(this.local);
    let response:Response;
    try {
      const timeout=AbortSignal.timeout(8500);
      response=await fetch(signalUrl,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',credentials:'omit',
        signal:closing ? timeout : AbortSignal.any([timeout,this.stop.signal]),
        body:JSON.stringify({action,code:this.code,directoryId:this.viaDirectory?this.directoryId:undefined,...payload})});
    } catch (e) {
      if (this.stop.signal.aborted && !closing) throw e;
      throw new Error('No se pudo contactar al puente de invitaciones. Comprueba Internet y la configuración del juego.');
    }
    const data=await response.json().catch(()=>null);
    if (!response.ok || !data) throw Error(data?.error || 'El puente de invitaciones no está configurado en esta publicación.');
    return data;
  }

  async create(packet:Packet, offline=false, listed=false, password='', discoverLocal=false) {
    if (!globalThis.RTCPeerConnection) throw Error('Tu navegador no permite salas WebRTC.');
    this.code=roomCode();
    if(password.length>64)throw Error('Usa una contraseña de hasta 64 caracteres.');
    if (offline) this.iceServers=[];
    if (offline && discoverLocal) {
      try { this.local=(await listRooms(true)).local; } catch { /* use manual sharing */ }
    }
    if((offline && !this.local) || (!offline && !listed))this.entryPassword=password;
    if (!offline || this.local) {
      const name=(packet.peer as {name:string}).name;
      const advertised=listed || this.local;
      if (!offline && advertised && (await listRooms()).version!==2)
        throw Error('El anfitrión del sitio debe actualizar el puente para publicar salas con nombre.');
      const created=await this.signal('create',{listed:advertised,publish:advertised,name,password:advertised?password:undefined,local:this.local});
      if (!created.host) throw Error('El puente no confirmó la sala.');
      this.host=created.host;
      if(advertised && !/^[a-f0-9]{32}$/.test(created.directoryId ?? ''))
        throw Error('El puente no confirmó el acceso por lista.');
      this.directoryId=created.directoryId;
      if (this.stop.signal.aborted) {
        void this.signal('close',{host:this.host},true).catch(()=>{});
        this.stop.signal.throwIfAborted();
      }
      this.iceServers=created.iceServers ?? this.iceServers;
    }
    this.hub=createRoomHub({code:this.directoryId??this.code, transport:'wifi', confirmedTrades:true,lookupMob:this.lookupMob,manual:offline,localDirectory:this.local});
    this.hub.attach({
      send:raw=>{
        if(this.directoryId && raw.startsWith('{"type":"room:state"')) {
          const packet=JSON.parse(raw);
          this.message(JSON.stringify({...packet,room:{...packet.room,invitationCode:this.code}}));
        } else this.message(raw);
      },
      isOpen:()=>!this.stop.signal.aborted,
      onMessage:handler=>{this.localReceive=handler;},
      onClose:handler=>{this.localClose=handler;},
    });
    this.send(packet);
    if (this.host) void this.poll();
  }

  private async poll() {
    while (!this.stop.signal.aborted) {
      try {
        const {offers=[]}=await this.signal('poll',{host:this.host});
        for (const {ticket,offer} of offers) {
          if (this.connections.size>=31) continue;
          if ([...this.connections].some(pc=>this.negotiations.get(pc)===ticket)) continue;
          // Negotiate independent offers concurrently, with at most 31 current/pending peers.
          void this.accept(ticket,offer);
        }
      } catch {
        // The signaling bridge is not required once peers are connected.
      }
      await delay(1500,this.stop.signal).catch(()=>{});
    }
  }

  private negotiations = new WeakMap<RTCPeerConnection,string>();
  private abandoned = new WeakMap<RTCPeerConnection,()=>void>();
  private newPeer():RTCPeerConnection {
    const pc=new RTCPeerConnection({iceServers:this.iceServers});
    this.connections.add(pc);
    pc.addEventListener('connectionstatechange',()=>{
      if (pc.connectionState==='failed') this.drop(pc);
    });
    return pc;
  }

  private drop(pc:RTCPeerConnection) {
    if (!this.connections.delete(pc)) return;
    this.abandoned.get(pc)?.();
    pc.close();
  }

  private async description(pc:RTCPeerConnection) {
    const stop=AbortSignal.any([this.stop.signal,AbortSignal.timeout(10000)]);
    while (pc.iceGatheringState!=='complete') {
      if (pc.connectionState==='closed') throw Error('Se cerró la conexión.');
      try { await delay(100,stop); } catch { break; }
    }
    this.stop.signal.throwIfAborted();
    if (!pc.localDescription) throw Error('No se pudo preparar WebRTC.');
    return pc.localDescription.toJSON();
  }

  private attachGuest(pc:RTCPeerConnection, channel:RTCDataChannel) {
    if (!this.hub || channel.label!=='flyff-room' || channel.ordered!==true || channel.maxRetransmits!==null || channel.maxPacketLifeTime!==null) {this.drop(pc);return;}
    let onClose=()=>{};
    this.abandoned.set(pc,()=>onClose());
    channel.addEventListener('close',()=>this.drop(pc));
    const admission=setTimeout(()=>this.drop(pc),8000);
    this.hub.attach({
      send:raw=>{ if (channel.readyState==='open') {
        if (raw.startsWith('{"type":"peer:moved"') && channel.bufferedAmount>128_000) return;
        if (channel.bufferedAmount>1_000_000) {this.drop(pc);return;}
        channel.send(raw);
      } },
      isOpen:()=>channel.readyState==='open',
      onMessage:handler=>channel.addEventListener('message',e=>{
        if (typeof e.data !== 'string' || e.data.length>64_000) return;
        let packet:Packet;
        try { packet=JSON.parse(e.data); } catch { return; }
        if (packet?.type==='room:join') {
          clearTimeout(admission);
          const {roomPassword,...entry}=packet;
          if(this.entryPassword && roomPassword!==this.entryPassword) {
            channel.send(JSON.stringify({type:'room:error',message:this.host?'Contraseña de sala incorrecta.':'Contraseña de sala incorrecta. Genera una nueva solicitud.'}));
            setTimeout(()=>this.drop(pc),250);
            return;
          }
          if(this.directoryId && (packet.code===this.code || packet.code===this.directoryId)) {
            handler(JSON.stringify({...entry,code:this.directoryId}));
          } else handler(JSON.stringify(entry));
          return;
        }
        if (packet?.type==='room:ping') {
          if(channel.readyState==='open') channel.send('{"type":"room:pong"}');
          return;
        }
        handler(e.data);
      }),
      onClose:handler=>{onClose=()=>{clearTimeout(admission);handler();};},
    },false);
  }

  private async accept(ticket:string,offer:RTCSessionDescriptionInit) {
    let pc:RTCPeerConnection|undefined;
    try {
      pc=this.newPeer();
      this.negotiations.set(pc,ticket);
      const established=pc;
      pc.ondatachannel=e=>this.attachGuest(established,e.channel);
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer());
      await this.signal('answer',{host:this.host,ticket,answer:await this.description(pc)});
      this.requireAdmission(established,26000);
    } catch { if (pc) this.drop(pc); }
  }

  private requireAdmission(pc:RTCPeerConnection,ms:number) {
    const expire=setTimeout(()=>{if(!this.abandoned.has(pc))this.drop(pc);},ms);
    const stop=()=>clearTimeout(expire);
    this.stop.signal.addEventListener('abort',stop,{once:true});
    pc.addEventListener('connectionstatechange',()=>{
      if(pc.connectionState==='failed'||pc.connectionState==='closed'||pc.connectionState==='connected') {
        stop();this.stop.signal.removeEventListener('abort',stop);
      }
    });
  }

  private encode(description:RTCSessionDescriptionInit) {
    return btoa(JSON.stringify({version:1,code:this.code,description}));
  }
  private decode(input:string,type:'offer'|'answer'):RTCSessionDescriptionInit {
    try {
      if(input.length>64000) throw Error();
      const blob=JSON.parse(atob(input.trim()));
      if (blob.version!==1 || blob.code!==this.code || blob.description?.type!==type ||
          typeof blob.description?.sdp!=='string' || !blob.description.sdp.startsWith('v=0')) throw Error();
      return {type,sdp:blob.description.sdp};
    } catch { throw Error('Datos de conexión inválidos o de otro servidor.'); }
  }

  private setupGuest(pc:RTCPeerConnection) {
    const channel=this.guestChannel=pc.createDataChannel('flyff-room',{ordered:true});
    let lastResponse=Date.now();
    channel.onmessage=e=>{
      if(typeof e.data!=='string' || e.data.length>64_000) return;
      lastResponse=Date.now();
      if(e.data!=='{"type":"room:pong"}')this.message(e.data);
    };
    channel.onopen=()=>{
      lastResponse=Date.now();
      this.heartbeat=setInterval(()=>{
        if(Date.now()-lastResponse>23000) {this.drop(pc);return;}
        this.send({type:'room:ping'});
      },3500);
    };
    this.abandoned.set(pc,()=>{if(!this.stop.signal.aborted)this.ended('Se perdió la conexión con el anfitrión. Sigues en tu dispositivo.');});
    channel.onclose=()=>this.drop(pc);
    return channel;
  }

  async prepareManual(code:string,packet:Packet,password='') {
    if (!CODE.test(code)) throw Error('Ingresa un código de 24 dígitos.');
    if (!globalThis.RTCPeerConnection) throw Error('Tu navegador no permite salas WebRTC.');
    if(password.length>64)throw Error('Usa una contraseña de hasta 64 caracteres.');
    this.code=code;this.iceServers=[];
    this.manualPacket={...packet,roomPassword:password||undefined};
    const pc=this.manualPeer=this.newPeer();
    this.setupGuest(pc);
    await pc.setLocalDescription(await pc.createOffer());
    return this.encode(await this.description(pc));
  }

  async answerManual(input:string) {
    if (!this.hub || this.host || this.connections.size>=31) throw Error('Este servidor no admite otra conexión sin Internet.');
    const offer=this.decode(input,'offer');
    const pc=this.newPeer();
    try {
      pc.ondatachannel=e=>this.attachGuest(pc,e.channel);
      await pc.setRemoteDescription(offer);
      await pc.setLocalDescription(await pc.createAnswer());
      const answer=this.encode(await this.description(pc));
      this.requireAdmission(pc,120000);
      return answer;
    } catch (error) { this.drop(pc);throw error; }
  }

  async completeManual(input:string) {
    const pc=this.manualPeer,packet=this.manualPacket,channel=this.guestChannel;
    if(!pc || !packet || !channel) throw Error('Genera primero tus datos de conexión.');
    await pc.setRemoteDescription(this.decode(input,'answer'));
    const until=Date.now()+12500;
    while (Date.now()<until && channel.readyState==='connecting') await delay(80,this.stop.signal);
    if(channel.readyState!=='open') throw Error('No se pudo conectar. Comprueba que ambos teléfonos están en la misma red y genera otra solicitud.');
    this.manualPacket=undefined;this.manualPeer=undefined;
    this.send(packet);
  }

  async join(code:string,packet:Packet,access?:RoomAccess) {
    if (!access?.id && !CODE.test(code)) throw Error('Ingresa un código de 24 dígitos.');
    if (!globalThis.RTCPeerConnection) throw Error('Tu navegador no permite salas WebRTC.');
    this.code=code;
    this.local=access?.local===true;
    if(this.local)this.iceServers=[];
    this.directoryId=access?.id;
    this.viaDirectory=!!access?.id;
    const {ticket,iceServers}=await this.signal('reserve',access?.id?{password:access.password}:undefined);
    if(this.directoryId)packet={...packet,code:this.directoryId};
    else if(access?.password)packet={...packet,roomPassword:access.password};
    if (!ticket) throw Error('El puente no devolvió una conexión.');
    this.ticket=ticket;
    this.iceServers=iceServers ?? this.iceServers;
    const pc=this.newPeer();
    const channel=this.setupGuest(pc);
    await pc.setLocalDescription(await pc.createOffer());
    await this.signal('offer',{ticket,offer:await this.description(pc)});
    const deadline=Date.now()+32_000;
    while (Date.now()<deadline) {
      const {answer}=await this.signal('result',{ticket});
      if (answer) {
        await pc.setRemoteDescription(answer);
        while (Date.now()<deadline && channel.readyState==='connecting') await delay(100,this.stop.signal);
        if (channel.readyState==='open') {
          this.send(packet);
          void this.release();
          return;
        }
        break;
      }
      await delay(800,this.stop.signal);
    }
    throw Error(this.local ? 'Comprueba que ambos usen la misma red Wi-Fi y que el anfitrión siga en el juego.' : 'No se pudo abrir el canal. Verifica que el anfitrión siga en el juego y que el puente tenga TURN para redes restrictivas.');
  }

  send(packet:Packet) {
    const raw=JSON.stringify(packet);
    if (raw.length>64_000) return;
    if (this.localReceive) this.localReceive(raw);
    else if (this.guestChannel?.readyState==='open') {
      if (packet.type==='peer:update' && this.guestChannel.bufferedAmount>128_000) return;
      if (this.guestChannel.bufferedAmount>1_000_000) {
        this.ended('La conexión de la sala dejó de responder.');
        return;
      }
      this.guestChannel.send(raw);
    }
  }

  private async release() {
    const ticket=this.ticket; this.ticket='';
    if(ticket) await this.signal('release',{ticket},true).catch(()=>{});
  }

  close(graceful=false) {
    if (this.stop.signal.aborted) return;
    this.stop.abort();
    this.entryPassword='';this.manualPacket=undefined;
    clearInterval(this.heartbeat);
    this.localClose?.();
    const closePeers=()=>{for(const pc of this.connections)this.drop(pc);};
    if(graceful) setTimeout(closePeers,400);
    else closePeers();
    void this.release();
    if (this.host) void this.signal('close',{host:this.host},true).catch(()=>{});
  }
}
