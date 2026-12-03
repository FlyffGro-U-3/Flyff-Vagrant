import { useEffect, useRef, useState } from 'react';
import { listRooms, type RoomListing, type RoomAccess } from '../services/peerRoom';
import { ArrowLeft, Globe, Handshake, Radio, Users, X } from 'lucide-react';
import type { MuItem, RoomState } from '../types/game';
import { assetName, type InviteTransfer, type InviteOffer } from '../services/inviteTrade';

interface Props {
  inviteLink:{code:string;network:string|null}; open:boolean; items:MuItem[]; localPeerId:string; roomState:RoomState|null; statusMessage:string|null;
  offers:InviteTransfer[]; pending:InviteOffer[]; messages:{name:string;text:string}[];
  onClose:()=>void; onCreateRoom:(offline:boolean,listed:boolean,password?:string,discoverLocal?:boolean)=>Promise<void>; onJoinRoom:(code:string,access?:RoomAccess)=>Promise<void>;
  renderSocial:(mode:'trade'|'party')=>React.ReactNode; partySize?:number;
  onOffer:(code:string,password?:string)=>Promise<string>; onAnswer:(offer:string)=>Promise<string>; onConnect:(answer:string)=>Promise<void>;
  onTrade:(peerId:string,item?:MuItem,zen?:number)=>void; onRetry:(offer:InviteOffer)=>void;
  onDecide:(offer:InviteTransfer,accept:boolean)=>void; onChat:(text:string)=>void; onEndRoom:()=>void;
}

export function SyncLinkDrawer(props:Props) {
  const {open,items,roomState,localPeerId,statusMessage,onClose,onCreateRoom,onJoinRoom,onEndRoom}=props;
  const [code,setCode]=useState('');
  useEffect(()=>{
    if (/^\d{24}$/.test(props.inviteLink.code)) {
      setCode(props.inviteLink.code);
      setView('join');
      setJoinMethod(props.inviteLink.network==='manual'?'manual':props.inviteLink.network==='local'?'local':'online');
    }
  },[props.inviteLink]);
  const [itemId,setItemId]=useState(''), [zen,setZen]=useState(''), [target,setTarget]=useState(''),[chat,setChat]=useState('');
  const [view,setView]=useState<'home'|'create'|'online'|'offline'|'rooms'|'join'|'trade'|'party'>('home'), [signalIn,setSignalIn]=useState(''),[signalOut,setSignalOut]=useState('');
  const [rooms,setRooms]=useState<RoomListing[]>([]);
  const [roomChoice,setRoomChoice]=useState<RoomListing>();
  const [directoryStatus,setDirectoryStatus]=useState({online:false,local:false});
  const [pendingRooms,setPendingRooms]=useState({online:false,local:false});
  const loadingRooms=pendingRooms.online||pendingRooms.local;
  const [refresh,setRefresh]=useState(0);
  const [joinMethod,setJoinMethod]=useState<'online'|'local'|'manual'>('online');
  const [password,setPassword]=useState(''),[listed,setListed]=useState(true);
  const offline=joinMethod==='manual';
  const social=view==='trade'||view==='party';
  const creating=view==='online'||view==='offline';
  const connected=!!roomState;
  useEffect(()=>{
    if(!open || view!=='rooms' || roomState)return;
    let live=true;
    setPendingRooms({online:true,local:true});
    for(const local of [false,true]) {
      const key=local?'local':'online';
      void listRooms(local).then(({entries,version,local:enabled})=>{
        if(!live)return;
        setRooms(old=>[...old.filter(r=>r.local!==local),...entries]);
        setDirectoryStatus(old=>({...old,[key]:local?enabled:version===2}));
      }).catch(()=>{
        if(!live)return;
        setRooms(old=>old.filter(r=>r.local!==local));
        setDirectoryStatus(old=>({...old,[key]:false}));
      }).finally(()=>{if(live)setPendingRooms(old=>({...old,[key]:false}));});
    }
    return ()=>{live=false;};
  },[open,view,refresh,roomState]);
  const [manualError,setManualError]=useState('');
  const [copied,setCopied]=useState(''), [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(statusMessage?.startsWith('Contraseña de sala incorrecta') && offline) {
      setSignalOut('');setSignalIn('');setPassword('');
    }
  },[statusMessage,offline]);
  useEffect(()=>{
    if(connected){setView('home');setPassword('');setSignalIn('');setSignalOut('');}
  },[connected]);

  const wasOpen=useRef(open);
  useEffect(()=>{
    if(wasOpen.current && !open && !busy && !signalOut) {
      setView('home');setPassword('');setRoomChoice(undefined);
    }
    wasOpen.current=open;
  },[open,busy,signalOut]);
  if(!open) return null;
  const bag=items.filter(i=>!i.isEquipped), item=bag.find(i=>i.id===itemId);
  const players=roomState?.peers.filter(p=>p.peerId!==localPeerId) ?? [];
  const liveTarget=players.some(p=>p.peerId===target) ? target : players[0]?.peerId;
  const fields='block w-full rounded bg-stone-800 p-2';
  const submit=async (action:()=>Promise<void>)=>{
    setBusy(true);setManualError('');
    try{await action();}catch(e){setManualError(e instanceof Error?e.message:'No se pudo conectar.');}finally{setBusy(false);}
  };
  const end=()=>{onEndRoom();setView('home');setRoomChoice(undefined);setPassword('');setSignalIn('');setSignalOut('');setCopied('');};
  const moveTo=(next:typeof view)=>{setView(next);setRoomChoice(undefined);setPassword('');setManualError('');setCopied('');};
  const connect=(event:React.FormEvent)=>{
    event.preventDefault();
    if(code.length!==24)return;
    void submit(async()=>{if(offline)setSignalOut(await props.onOffer(code,password));else await onJoinRoom(code,{local:joinMethod==='local',password});});
  };
  const copy=async(value:string)=>{
    try {await navigator.clipboard.writeText(value);setCopied('Copiado.');}
    catch {setCopied('Selecciona el código para copiarlo manualmente.');}
  };
  const shareSignal=async(text:string)=>{
    try {
      if (navigator.share) await navigator.share({title:'Flyff · conexión Wi-Fi',text});
      else await copy(text);
    } catch(e) { if (!(e instanceof DOMException && e.name==='AbortError')) await copy(text); }
  };
  const url=new URL(location.origin+location.pathname);
  const host=roomState && roomState.hostPeerId===localPeerId;
  const privateCode=host ? (roomState.invitationCode ?? roomState.code) : '';
  if(roomState){
    if(privateCode)url.searchParams.set('sala',privateCode);
    if(roomState.manual)url.searchParams.set('red',roomState.localDirectory?'local':'manual');
  }
  return <div className="fixed inset-0 z-40 grid place-items-center bg-black/60 p-4">
    <section role="dialog" aria-label="System" className="w-full max-w-lg max-h-[90dvh] overflow-auto space-y-4 rounded-xl border border-sky-800 bg-slate-950/95 p-5 text-stone-100 shadow-2xl">
      <header className="flex justify-between gap-2">
        <div className="flex items-center gap-2 text-sky-200"><Radio className="size-5"/><h2 className="font-bold">System</h2></div>
        <div className="flex gap-3">
          {view!=='home' && <button type="button" aria-label="Volver a System" disabled={busy||(!roomState && !!signalOut)}
            className="inline-flex items-center gap-1 text-sm disabled:opacity-40" onClick={()=>moveTo('home')}><ArrowLeft className="size-4"/>Volver</button>}
          <button type="button" aria-label="Cerrar System" onClick={onClose}><X/></button>
        </div>
      </header>
      {view==='home' && <nav className="grid grid-cols-2 gap-2" aria-label="Opciones de System">
        {([
          ['rooms',Globe,'Salas Públicas'],['create',Radio,'Crear Sala'],['trade',Handshake,'TRADE'],['party',Users,'Party'],
        ] as const).map(([next,Icon,label])=><button type="button" key={next} onClick={()=>moveTo(next)}
          className="realm-button min-h-12 p-2 flex flex-wrap items-center justify-center gap-2">
          <Icon className="size-5 text-sky-300" aria-hidden="true"/>{label}
          {next==='party' && props.partySize && <span className="text-xs text-sky-300">{props.partySize}/32</span>}
        </button>)}
        {!roomState && <button type="button" className="col-span-2 py-1 text-sm text-sky-200 underline" onClick={()=>moveTo('join')}>Unirme con código</button>}
      </nav>}
      {social && props.renderSocial(view)}
      {roomState && !social && view!=='home' && <p className="text-sm">Estás en la sala de {roomState.hostName}. Vuelve a System para salir o cerrarla.</p>}
      {!roomState && !social && <>
        {(view==='create'||creating) && <section aria-label="Crear Sala" className="space-y-3 rounded border border-sky-900 p-3">
          <h3 className="font-bold text-sky-200">Crear Sala</h3>
          <p className="text-sm">Tu dispositivo aloja la partida para hasta 31 invitados. Déjala abierta mientras juegan.</p>
          <nav className="grid grid-cols-2 gap-2" aria-label="Tipo de sala">
            <button type="button" disabled={busy} aria-pressed={view==='online'} className="realm-button p-2 aria-pressed:border-sky-400" onClick={()=>moveTo('online')}>Crear sala Online</button>
            <button type="button" disabled={busy} aria-pressed={view==='offline'} className="realm-button p-2 aria-pressed:border-sky-400" onClick={()=>moveTo('offline')}>Crear sala Offline</button>
          </nav>
          {creating && <form className="space-y-2 border-t border-sky-900 pt-3" onSubmit={e=>{
            e.preventDefault();const local=view==='offline';
            void submit(()=>onCreateRoom(local,listed,password,local && listed));
          }}>
            <h4 className="font-bold">{view==='offline'?'Sala Offline · Wi-Fi':'Sala Online · Internet'}</h4>
            <label className="block"><input type="checkbox" checked={listed} onChange={e=>setListed(e.target.checked)}/> Mostrar en Salas Públicas{view==='offline'?' si hay servidor Wi-Fi':''}</label>
            <label className="block">Contraseña de sala (opcional)
              <input className={fields} type="password" autoComplete="new-password" maxLength={64} value={password} onChange={e=>setPassword(e.target.value)}/></label>
            <p className="text-xs text-stone-300">{view==='offline'
              ? 'Sin servidor Wi-Fi, comparte el código y la solicitud de conexión. Si configuraste contraseña, envíala por separado.'
              : listed?'La contraseña protege la entrada por la lista. El código y el enlace dan acceso directo.':'Comparte el código con tus invitados y, si configuraste una contraseña, envíala por separado.'}</p>
            <button className="realm-button p-2" disabled={busy}>Crear sala</button>
          </form>}
        </section>}
        {view==='rooms' && <section aria-label="Salas Públicas" className="space-y-3 rounded border border-amber-800 p-3">
          <header className="flex justify-between gap-2"><h3 className="font-bold text-amber-200">Salas Públicas</h3><button type="button" disabled={loadingRooms||busy} onClick={()=>setRefresh(n=>n+1)}>Actualizar lista</button></header>
          {([false,true] as const).map(local=>{
            const pending=pendingRooms[local?'local':'online'];
            const matches=rooms.filter(r=>r.local===local);
            return <div key={String(local)} className="space-y-1 border-b border-amber-900/60 pb-2">
              <h4 className="text-amber-200">{local?'Offline · Wi-Fi':'Online'}</h4>
              {pending ? <p role="status">Buscando salas…</p> : matches.map(r=><button key={r.id} className="realm-button block w-full p-2 text-left" disabled={busy}
                onClick={()=>{setRoomChoice(r);setPassword('');setManualError('');}}>{r.name} · {r.locked?'Con contraseña':'Abierta'}</button>)}
              {!pending && !matches.length && <p className="text-sm text-stone-300">{local
                ? directoryStatus.local ? 'No hay salas en este servidor de red local.' : 'Abre el servidor de tu red Wi-Fi para ver sus salas, o usa una invitación manual.'
                : directoryStatus.online ? 'No hay salas online publicadas.' : 'El directorio online no está disponible. Puedes usar un código.'}</p>}
            </div>;
          })}
          <button type="button" className="text-sm text-sky-200 underline" onClick={()=>moveTo('join')}>Usar código de invitación</button>
          {roomChoice && !pendingRooms[roomChoice.local?'local':'online'] && <form className="space-y-2" onSubmit={e=>{
            e.preventDefault();void submit(()=>onJoinRoom('',{id:roomChoice.id,local:roomChoice.local,password:roomChoice.locked?password:undefined}));
          }}>
            <p>Entrar a la sala de <strong>{roomChoice.name}</strong></p>
            {roomChoice.locked && <label className="block">Contraseña de la sala<input className={fields} type="password" autoComplete="off" maxLength={64} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
            <button className="realm-button p-2" disabled={busy}>Entrar a esta sala</button>
          </form>}
        </section>}
        {view==='join' && <>
        <form onSubmit={connect} className="space-y-2">
          <label className="block">Tipo de invitación<select className={fields} value={joinMethod} disabled={busy||!!signalOut}
            onChange={e=>{setJoinMethod(e.target.value as typeof joinMethod);setPassword('');}}>
            <option value="online">Online</option>
            <option value="local">Offline · Servidor Wi-Fi</option>
            <option value="manual">Offline · Solicitud Wi-Fi</option>
          </select></label>
          {offline && <p className="text-sm">Conecta ambos dispositivos a la misma Wi-Fi. Envía la solicitud y pega la respuesta del anfitrión.</p>}
          <label className="block">Código de invitación (24 dígitos)<input className={fields} inputMode="numeric" maxLength={24} disabled={busy||!!signalOut} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
          <label className="block">Contraseña de sala (si el anfitrión la puso)<input className={fields} type="password" autoComplete="off" maxLength={64} disabled={busy||!!signalOut} value={password} onChange={e=>setPassword(e.target.value)}/></label>
          <button className="realm-button p-2 disabled:opacity-40" disabled={busy||!!signalOut||code.length!==24}>{offline?'Generar solicitud sin Internet':'Entrar con código'}</button>
          {(busy||!!signalOut) && <button type="button" className="ml-3" onClick={end}>Cancelar conexión</button>}
        </form>
        {offline && signalOut && <div className="space-y-2">
          <p>Comparte estos datos con el anfitrión y espera su respuesta. Ambos deben usar la misma red Wi-Fi.</p>
          <textarea readOnly aria-label="Solicitud del invitado" className={fields} value={signalOut}/>
          <button className="realm-button px-2" onClick={()=>void copy(signalOut)}>Copiar solicitud</button> <button onClick={()=>void shareSignal(signalOut)}>Compartir solicitud</button>
          <label className="block">Respuesta del anfitrión<textarea className={fields} maxLength={64000} value={signalIn} onChange={e=>setSignalIn(e.target.value)}/></label>
          <button disabled={busy||!signalIn.trim()} className="realm-button px-2" onClick={()=>void submit(()=>props.onConnect(signalIn))}>Conectar sin Internet</button>
        </div>}
        </>}
      </>}
      {roomState && view==='home' && <>
        <p>{roomState.hostName} · {roomState.peers.length}/32 {players.length>0 && '· EXP ×2'}</p>
        {host && <><p>{roomState.localDirectory?'Red local: aparece en Salas para jugadores en esta misma dirección.':'Código de invitación (24 dígitos)'}</p>
        <code className="block break-all select-all text-lg text-amber-200">{privateCode}</code></>}
        <div className="flex flex-wrap gap-2">
          {host && <><button className="realm-button px-2" onClick={()=>void copy(privateCode)}>Copiar código</button>
          <button className="realm-button px-2" onClick={()=>void copy(url.href)}>Copiar enlace</button></>}
          <button className="realm-button px-2" onClick={end}>{roomState.hostPeerId===localPeerId?'Cerrar sala':'Salir del grupo'}</button>
        </div>
        {roomState.manual && !roomState.localDirectory && roomState.hostPeerId===localPeerId && <div className="space-y-2">
          <p>Envía el código. Pega la solicitud de cada invitado y compártele su propia respuesta.</p>
          <label className="block">Solicitud del invitado<textarea className={fields} maxLength={64000} value={signalIn} onChange={e=>{setSignalIn(e.target.value);setSignalOut('');}}/></label>
          <button disabled={busy||!signalIn.trim()||!!signalOut} className="realm-button px-2" onClick={()=>void submit(async()=>setSignalOut(await props.onAnswer(signalIn)))}>Generar respuesta</button>
          {signalOut && <><textarea readOnly aria-label="Respuesta para el invitado" className={fields} value={signalOut}/><button className="realm-button px-2" onClick={()=>void copy(signalOut)}>Copiar respuesta</button> <button onClick={()=>void shareSignal(signalOut)}>Compartir respuesta</button></>}
        </div>}
      </>}
      {players.length>0 && view==='trade' && <>
          <form className="space-y-2 border-t border-amber-800 py-2" onSubmit={e=>{e.preventDefault();if(liveTarget) props.onTrade(liveTarget,item,item?undefined:Number(zen));}}>
            <label className="block">Invitado<select className={fields} value={liveTarget} onChange={e=>setTarget(e.target.value)}>
              {players.map(p=><option key={p.peerId} value={p.peerId}>{p.name}</option>)}
            </select></label>
            <label className="block">Objeto o Penya<select className={fields} value={item?.id||''} onChange={e=>setItemId(e.target.value)}>
              <option value="">Penya</option>{bag.map(i=><option key={i.id} value={i.id}>{assetName({item:i})}</option>)}
            </select></label>
            {!item && <label className="block">Cantidad de Penya<input className={fields} type="number" min="1" max="1000000000000" value={zen} onChange={e=>setZen(e.target.value)} required/></label>}
            <button className="realm-button px-2">Proponer transferencia</button>
          </form>
          <ul className="space-y-2">{props.offers.map(o=><li key={o.tradeId} className="border border-amber-800 rounded p-2">
            <p>{o.fromPeerName} ofrece {assetName(o)}</p>
            <button className="realm-button px-2" onClick={()=>props.onDecide(o,true)}>Aceptar</button>{' '}
            <button onClick={()=>props.onDecide(o,false)}>Rechazar</button>
          </li>)}</ul>
      </>}
      {players.length>0 && view==='home' && <form className="space-y-2 border-t border-amber-800 py-2" onSubmit={e=>{e.preventDefault();if(chat.trim()){props.onChat(chat);setChat('');}}}>
            <ol className="max-h-28 overflow-auto" aria-live="polite">{props.messages.map((m,i)=><li key={i}><strong>{m.name}</strong>: {m.text}</li>)}</ol>
            <label className="block">Chat de sala<input className={fields} maxLength={240} value={chat} onChange={e=>setChat(e.target.value)}/></label>
            <button className="realm-button px-2" disabled={!chat.trim()}>Enviar mensaje</button>
          </form>
      }
      {view==='trade' && props.pending.length>0 && <section className="space-y-2 border-t border-amber-800 pt-3"><h3>Transferencias pendientes de recibo</h3>
        <p>Los bienes quedan apartados hasta que el destinatario confirma el guardado. Si se perdió la conexión, vuelvan a entrar y reintenta.</p>
        {props.pending.map(o=><div key={o.tradeId}>{assetName(o)}{' '}
          <button className="realm-button px-2 disabled:opacity-40" disabled={!players.some(p=>p.peerId===o.targetPeerId)} onClick={()=>props.onRetry(o)}>Reintentar</button>
        </div>)}</section>}
      {copied && <p role="status">{copied}</p>}
      {manualError && <p role="alert">{manualError}</p>}
      {statusMessage && <p role="status">{statusMessage}</p>}
    </section>
  </div>;
}
