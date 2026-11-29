import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud } from 'lucide-react';
import { globalChat, type GlobalMessage } from '../services/peerRoom';

export function GlobalChat({sender,name,onMessage,onRoomSend,onlineRoom,editing}:{editing:boolean;sender:string;name:string;onlineRoom:boolean;onMessage:(row:GlobalMessage)=>void;onRoomSend?:(text:string)=>void}) {
  const [open,setOpen]=useState(false), [local,setLocal]=useState(!navigator.onLine);
  const [text,setText]=useState(''),[error,setError]=useState(''),[feed,setFeed]=useState<GlobalMessage[]>([]);
  const seen=useRef(new Set<string>());
  const started=useRef(Date.now());
  const writing=useRef(false);
  const [busy,setBusy]=useState(false);
  const receive=useCallback((rows:GlobalMessage[])=>{
    for(const row of rows) if(!seen.current.has(row.id) && row.at>=started.current) onMessage(row);
    seen.current=new Set(rows.map(row=>row.id));
    setFeed(rows);
  },[onMessage]);
  useEffect(()=>{
    if(local || (!open && !onlineRoom))return;
    let stopped=false, fetching=false;
    const read=async()=>{
      if(!navigator.onLine || document.hidden || fetching)return;
      fetching=true;
      try {const rows=await globalChat();if(!stopped)receive(rows);} catch(e) {if(open&&!stopped)setError(String(e));}
      finally {fetching=false;}
    };
    void read();
    const timer=setInterval(()=>void read(),open?8000:15000);
    return()=>{stopped=true;clearInterval(timer);};
  },[local,open,onlineRoom,receive]);
  const send=async()=>{
    const value=text.trim();
    if(!value || writing.current)return;
    if(local&&onRoomSend){onRoomSend(value);setText('');return;}
    writing.current=true;setBusy(true);setError('');
    try {receive(await globalChat({sender,name,text:value}));setText('');}
    catch(e){setError(e instanceof Error?e.message:'El chat no está disponible.');}
    finally{writing.current=false;setBusy(false);}
  };
  return <>
    <button aria-label="Chat global" aria-expanded={open && !editing} className="realm-button grid min-h-10 min-w-10 place-items-center text-sky-200" onClick={()=>setOpen(v=>!v)}><Cloud size={16}/></button>
    {open && !editing && createPortal(<section role="dialog" aria-label="Chat global" className="fixed right-2 top-[30%] z-40 w-72 max-w-[94vw] space-y-2 rounded border border-sky-700 bg-slate-950 p-3">
      <header className="flex justify-between"><strong>Chat global</strong><button onClick={()=>setOpen(false)}>Cerrar</button></header>
      {onRoomSend && <label className="text-xs"><input type="checkbox" checked={local} onChange={e=>{setLocal(e.target.checked);setError('');}}/> Enviar solo a la sala</label>}
      {!local && <ul className="max-h-[28dvh] overflow-auto text-xs">{feed.slice(-15).map(row=><li className="break-words" key={row.id}><b>{row.name}:</b> {row.text}</li>)}</ul>}
      {error && <p role="status" className="text-xs text-rose-200">{error}</p>}
      <form className="flex gap-1" onSubmit={e=>{e.preventDefault();void send();}}>
        <input className="min-w-0 flex-1 bg-slate-900 p-2" aria-label="Mensaje" maxLength={240} value={text} onChange={e=>setText(e.target.value)}/>
        <button className="realm-button p-2" disabled={busy||!text.trim()}>Enviar</button>
      </form>
    </section>, document.body)}
  </>;
}
