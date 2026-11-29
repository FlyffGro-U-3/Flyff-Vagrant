import type { TradeDecision } from './social.ts';
type Entry = Omit<TradeDecision,'commit'> & { commit?:boolean; deadline:number };

const memory = new Map<string,Entry>();
let opening: Promise<IDBDatabase>|undefined;

function database() {
  return opening ??= new Promise<IDBDatabase>((resolve,reject)=>{
    const request=indexedDB.open('FlyffTradeDecisions',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('deals');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>{opening=undefined;reject(request.error);};
  });
}

// Read and write under a single IndexedDB transaction: another tab hosting the
// same character cannot cancel an exchange between its prepare and commit.
export async function updateTradeJournal(id:string,host:string,update:(old?:Entry)=>Entry|undefined) {
  const key=host+':'+id;
  if(typeof indexedDB==='undefined'){
    const next=update(memory.get(key));
    if(next)memory.set(key,next);
    return next;
  }
  const db=await database();
  return new Promise<Entry|undefined>((resolve,reject)=>{
    const tx=db.transaction('deals','readwrite');
    const store=tx.objectStore('deals');
    let next:Entry|undefined;
    const r=store.get(key);
    r.onsuccess=()=>{
      try {
        next=update(r.result as Entry|undefined);
        if(next)store.put(next,key);
      } catch { tx.abort(); }
    };
    tx.oncomplete=()=>resolve(next);
    tx.onabort=()=>reject(tx.error??Error('No se pudo guardar la decisión TRADE.'));
    tx.onerror=()=>reject(tx.error);
  });
}
