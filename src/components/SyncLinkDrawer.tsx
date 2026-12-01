import { useEffect, useState } from 'react';
import { listRooms, type RoomListing, type RoomAccess } from '../services/peerRoom';
import { X } from 'lucide-react';
import type { MuItem, RoomState } from '../types/game';
import { assetName, type InviteTransfer, type InviteOffer } from '../services/inviteTrade';

interface Props {
  inviteLink:{code:string;network:string|null}; open:boolean; items:MuItem[]; localPeerId:string; roomState:RoomState|null; statusMessage:string|null;
  offers:InviteTransfer[]; pending:InviteOffer[]; messages:{name:string;text:string}[];
  onClose:()=>void; onCreateRoom:(offline:boolean,listed:boolean,password?:string,discoverLocal?:boolean)=>Promise<void>; onJoinRoom:(code:string,access?:RoomAccess)=>Promise<void>;
  onOffer:(code:string)=>Promise<string>; onAnswer:(offer:string)=>Promise<string>; onConnect:(answer:string)=>Promise<void>;
  onTrade:(peerId:string,item?:MuItem,zen?:number)=>void; onRetry:(offer:InviteOffer)=>void;
  onDecide:(offer:InviteTransfer,accept:boolean)=>void; onChat:(text:string)=>void; onEndRoom:()=>void;
}

export function SyncLinkDrawer(props:Props) {
  const {open,items,roomState,localPeerId,statusMessage,onClose,onCreateRoom,onJoinRoom,onEndRoom}=props;
  const [code,setCode]=useState('');
  useEffect(()=>{
    if (/^\d{24}$/.test(props.inviteLink.code)) {
      setCode(props.inviteLink.code);
      setView(props.inviteLink.network==='manual'?'manual':'home');
    }
  },[props.inviteLink]);
  const [itemId,setItemId]=useState(''), [zen,setZen]=useState(''), [target,setTarget]=useState(''),[chat,setChat]=useState('');
  const [view,setView]=useState<'home'|'online'|'rooms'|'manual'>('home'), [signalIn,setSignalIn]=useState(''),[signalOut,setSignalOut]=useState('');
  const [rooms,setRooms]=useState<RoomListing[]>([]);
  const [roomChoice,setRoomChoice]=useState<RoomListing>();
  const [directoryStatus,setDirectoryStatus]=useState({online:false,local:false});
  const [loadingRooms,setLoadingRooms]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const [password,setPassword]=useState(''),[listed,setListed]=useState(true);
  const offline=view==='manual';
  useEffect(()=>{
    if(!open || view!=='rooms' || roomState)return;
    let live=true;
    setLoadingRooms(true);
    void Promise.allSettled([listRooms(),listRooms(true)]).then(([online,local])=>{
      if(!live)return;
      setLoadingRooms(false);
      setDirectoryStatus({online:online.status==='fulfilled' && online.value.version===2,
        local:local.status==='fulfilled' && local.value.local});
      setRooms([...(online.status==='fulfilled'?online.value.entries:[]),...(local.status==='fulfilled'?local.value.entries:[])]);
    });
    return ()=>{live=false;};
  },[open,view,refresh,roomState]);
  const [manualError,setManualError]=useState('');
  const [copied,setCopied]=useState(''), [busy,setBusy]=useState(false);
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
  const moveTo=(next:typeof view)=>{setView(next);setRoomChoice(undefined);setPassword('');setManualError('');};
  const connect=(event:React.FormEvent)=>{
    event.preventDefault();
    if(code.length!==24)return;
    void submit(async()=>{if(offline)setSignalOut(await props.onOffer(code));else await onJoinRoom(code,props.inviteLink.network==='local' && props.inviteLink.code===code ? {local:true} : undefined);});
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
    <section role="dialog" aria-label="Invitar" className="w-full max-w-md max-h-[90dvh] overflow-auto space-y-4 rounded-xl border border-amber-700 bg-stone-900 p-5 text-stone-100">
      <header className="flex justify-between"><h2 className="font-bold text-amber-200">INVITAR</h2><button aria-label="Cerrar" onClick={onClose}><X/></button></header>
      {!roomState ? <>
        <p>Tu dispositivo aloja la partida para hasta 31 invitados. Déjala abierta mientras juegan.</p>
        <nav className="flex flex-wrap gap-2" aria-label="Opciones de invitación">
          <button disabled={busy||!!signalOut} className="realm-button p-2" onClick={()=>void submit(()=>onCreateRoom(true,false,'',true))}>Crear servidor Offline</button>
          <button disabled={busy||!!signalOut} className="realm-button p-2" aria-pressed={view==='online'} onClick={()=>moveTo('online')}>Crear servidor Online</button>
          <button disabled={busy||!!signalOut} className="realm-button p-2" aria-pressed={view==='rooms'} onClick={()=>moveTo('rooms')}>Salas</button>
        </nav>
        {view==='online' && <form className="space-y-2 rounded border border-amber-900 p-3" onSubmit={e=>{
          e.preventDefault();void submit(()=>onCreateRoom(false,listed,listed?password:''));
        }}>
          <label className="block"><input type="checkbox" checked={listed} onChange={e=>setListed(e.target.checked)}/> Mostrar en Salas con el nombre de mi personaje</label>
          {listed && <label className="block">Contraseña de sala (opcional)<input className={fields} type="password" autoComplete="new-password" maxLength={64} value={password} onChange={e=>setPassword(e.target.value)}/></label>}
          <p className="text-sm text-stone-300">El código y el enlace permiten entrar directamente. Compártelos solo con tus invitados.</p>
          <button className="realm-button p-2" disabled={busy}>Publicar servidor</button>
        </form>}
        {view==='rooms' && <section aria-label="Salas" className="space-y-3 rounded border border-amber-800 p-3">
          <header className="flex justify-between gap-2"><h3 className="font-bold text-amber-200">Salas</h3><button type="button" disabled={loadingRooms||busy} onClick={()=>setRefresh(n=>n+1)}>Actualizar lista</button></header>
          {loadingRooms ? <p role="status">Buscando salas…</p> : ([false,true] as const).map(local=>{
            const matches=rooms.filter(r=>r.local===local);
            return <div key={String(local)} className="space-y-1 border-b border-amber-900/60 pb-2">
              <h4 className="text-amber-200">{local?'Red local · Wi-Fi':'Online'}</h4>
              {matches.map(r=><button key={r.id} className="realm-button block w-full p-2 text-left" disabled={busy}
                onClick={()=>{setRoomChoice(r);setPassword('');setManualError('');}}>{r.name} · {r.locked?'Con contraseña':'Abierta'}</button>)}
              {!matches.length && <p className="text-sm text-stone-300">{local
                ? directoryStatus.local ? 'No hay salas en este servidor de red local.' : 'Abre el servidor de tu red Wi-Fi para ver sus salas, o usa una invitación manual.'
                : directoryStatus.online ? 'No hay salas online publicadas.' : 'El directorio online no está disponible. Puedes usar un código.'}</p>}
            </div>;
          })}
          {!loadingRooms && roomChoice && <form className="space-y-2" onSubmit={e=>{
            e.preventDefault();void submit(()=>onJoinRoom('',{id:roomChoice.id,local:roomChoice.local,password:roomChoice.locked?password:undefined}));
          }}>
            <p>Entrar a la sala de <strong>{roomChoice.name}</strong></p>
            {roomChoice.locked && <label className="block">Contraseña de la sala<input className={fields} type="password" autoComplete="off" maxLength={64} required value={password} onChange={e=>setPassword(e.target.value)}/></label>}
            <button className="realm-button p-2" disabled={busy}>Entrar a esta sala</button>
          </form>}
        </section>}
        <button className="text-sm text-amber-200 underline" disabled={busy||!!signalOut} onClick={()=>moveTo(offline?'home':'manual')}>{offline?'Usar código por Internet':'Unirme sin Internet con solicitud'}</button>
        {offline && <p>Conecta ambos dispositivos a la misma Wi-Fi. Envía tu solicitud y pega la respuesta del anfitrión. Bluetooth puede compartir el texto; la partida usa Wi-Fi.</p>}
        <form onSubmit={connect} className="space-y-2">
          <label className="block">Código de invitación (24 dígitos)<input className={fields} inputMode="numeric" maxLength={24} disabled={busy||!!signalOut} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
          <button className="realm-button p-2 disabled:opacity-40" disabled={busy||!!signalOut||code.length!==24}>{offline?'Generar solicitud sin Internet':'Unirse con código'}</button>
          {(busy||!!signalOut) && <button type="button" className="ml-3" onClick={end}>Cancelar conexión</button>}
        </form>
        {offline && signalOut && <div className="space-y-2">
          <p>Comparte estos datos con el anfitrión y espera su respuesta. Ambos deben usar la misma red Wi-Fi.</p>
          <textarea readOnly aria-label="Solicitud del invitado" className={fields} value={signalOut}/>
          <button className="realm-button px-2" onClick={()=>void copy(signalOut)}>Copiar solicitud</button> <button onClick={()=>void shareSignal(signalOut)}>Compartir solicitud</button>
          <label className="block">Respuesta del anfitrión<textarea className={fields} maxLength={64000} value={signalIn} onChange={e=>setSignalIn(e.target.value)}/></label>
          <button disabled={busy||!signalIn.trim()} className="realm-button px-2" onClick={()=>void submit(()=>props.onConnect(signalIn))}>Conectar sin Internet</button>
        </div>}
      </> : <>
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
        {players.length>0 && <>
          <form className="space-y-2 border-t border-amber-800 py-2" onSubmit={e=>{e.preventDefault();if(liveTarget) props.onTrade(liveTarget,item,item?undefined:Number(zen));}}>
            <label className="block">Invitado<select className={fields} value={liveTarget} onChange={e=>setTarget(e.target.value)}>
              {players.map(p=><option key={p.peerId} value={p.peerId}>{p.name}</option>)}
            </select></label>
            <label className="block">Objeto o Zen<select className={fields} value={item?.id||''} onChange={e=>setItemId(e.target.value)}>
              <option value="">Zen</option>{bag.map(i=><option key={i.id} value={i.id}>{assetName({item:i})}</option>)}
            </select></label>
            {!item && <label className="block">Cantidad de Zen<input className={fields} type="number" min="1" max="1000000000000" value={zen} onChange={e=>setZen(e.target.value)} required/></label>}
            <button className="realm-button px-2">Proponer transferencia</button>
          </form>
          <ul className="space-y-2">{props.offers.map(o=><li key={o.tradeId} className="border border-amber-800 rounded p-2">
            <p>{o.fromPeerName} ofrece {assetName(o)}</p>
            <button className="realm-button px-2" onClick={()=>props.onDecide(o,true)}>Aceptar</button>{' '}
            <button onClick={()=>props.onDecide(o,false)}>Rechazar</button>
          </li>)}</ul>
          <form className="space-y-2 border-t border-amber-800 py-2" onSubmit={e=>{e.preventDefault();if(chat.trim()){props.onChat(chat);setChat('');}}}>
            <ol className="max-h-28 overflow-auto" aria-live="polite">{props.messages.map((m,i)=><li key={i}><strong>{m.name}</strong>: {m.text}</li>)}</ol>
            <label className="block">Chat de sala<input className={fields} maxLength={240} value={chat} onChange={e=>setChat(e.target.value)}/></label>
            <button className="realm-button px-2" disabled={!chat.trim()}>Enviar mensaje</button>
          </form>
        </>}
      </>}
      {props.pending.length>0 && <section className="space-y-2 border-t border-amber-800 pt-3"><h3>Transferencias pendientes de recibo</h3>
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
