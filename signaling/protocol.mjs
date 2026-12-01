// Shared by the development server and the per-room Cloudflare Durable Object.
export const CODE = /^\d{24}$/;
export const TOKEN = /^[a-f\d]{32}$/;
export const roomCode = () => {
  let code = '';
  while (code.length < 24) {
    for (const n of crypto.getRandomValues(new Uint8Array(32))) {
      if (n < 250) code += String(n % 10);
      if (code.length === 24) return code;
    }
  }
  return code;
};
const token = () => crypto.randomUUID().replaceAll('-', '');
export const MAX_BODY = 48 * 1024;
const HOST_TTL = 90_000, NEGOTIATION_TTL = 60_000;
const desc = (data, type) => data?.type === type && typeof data.sdp === 'string' &&
  data.sdp.startsWith('v=0') && data.sdp.length <= 16 * 1024;

export const roomDirectoryVersion = 2;
export const roomDirectoryEntry = (room) => room?.listed && room.directoryId
  ? {id:room.directoryId,name:room.name,locked:!!room.passwordKey} : null;

// Direct codes stay private. Public joins use a separate ID and a password check.
export async function prepareRoomAction(body) {
  if (!['create','reserve'].includes(body.action)) return body;
  const {password,...request}=body;
  if (password!==undefined && (typeof password!=='string' || password.length>64)) throw new RangeError('Usa una contraseña de hasta 64 caracteres.');
  const directoryId=body.action==='create'
    ? (body.listed===true && body.publish===true ? token() : undefined)
    : body.directoryId;
  if (password && !TOKEN.test(directoryId ?? '')) throw new RangeError('La publicación de salas necesita un puente actualizado.');
  // Salt with the private invitation code, unique to this room.
  const passwordKey=password ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',
    new TextEncoder().encode(body.code+':'+password))),byte=>byte.toString(16).padStart(2,'0')).join('') : '';
  return {...request,directoryId,passwordKey};
}

export function signal(state, body, now = Date.now()) {
  let room = state?.expires > now ? state : null;
  let changed=Boolean(state && !room);
  const reply = (status, data) => ({ room, status, data, changed });
  const fail = (status, error) => reply(status, { error });
  if (room?.pending.some(p=>p.expires<=now)) {
    changed=true;room.pending=room.pending.filter(p=>p.expires>now);
  }
  if (body.action === 'create') {
    if (room) return fail(409, 'El código ya existe.');
    const named=typeof body.name==='string' && body.name.trim() && TOKEN.test(body.directoryId ?? '');
    const listed=body.listed===true;
    if (listed && body.directoryId!==undefined && !named) return fail(400,'Falta el nombre del anfitrión.');
    changed=true;room = { listed, host: token(), expires: now + HOST_TTL, pending: [],
      ...(listed && named ? {directoryId:body.directoryId,name:body.name.trim().slice(0,32),passwordKey:body.passwordKey} : {}) };
    return reply(201, { host: room.host, ...(room.directoryId ? {directoryId:room.directoryId} : {}) });
  }
  if (!room) return fail(404, 'La invitación no existe o el anfitrión se desconectó.');
  if (body.action === 'reserve') {
    if (body.directoryId !== undefined) {
      if (!room.listed || room.directoryId!==body.directoryId) return fail(404,'La sala ya no está en la lista.');
      if (room.passwordKey && room.passwordKey!==body.passwordKey) return fail(403,'Contraseña de sala incorrecta.');
    }
    if (room.pending.length >= 31) return fail(409, 'Hay demasiadas conexiones en curso.');
    const id = token();
    changed=true;room.pending.push({ id, expires: now + NEGOTIATION_TTL });
    return reply(201, { ticket: id });
  }
  if (['poll','answer','close'].includes(body.action)) {
    if (room.host !== body.host) return fail(403, 'Solo el anfitrión puede realizar esta acción.');
    if (body.action === 'close') { changed=true;room = null; return reply(200, { ok:true }); }
    if(room.expires-now<60000){changed=true;room.expires=now+HOST_TTL;}
    if (body.action === 'poll') return reply(200, {
      offers: room.pending.filter(p => p.offer && !p.answer).map(p => ({ ticket:p.id, offer:p.offer })),
    });
  }
  const p = room.pending.find(p => p.id === body.ticket);
  if (!p) return fail(404, 'La conexión inicial caducó. Intenta unirte otra vez.');
  if (body.action === 'offer' && !p.offer && desc(body.offer,'offer')) p.offer = body.offer;
  else if (body.action === 'answer' && p.offer && !p.answer && desc(body.answer,'answer')) p.answer = body.answer;
  else if (body.action === 'result') return reply(200, { answer:p.answer ?? null });
  else if (body.action === 'release') room.pending = room.pending.filter(x=>x!==p);
  else return fail(400, 'Mensaje de señalización inválido.');
  changed=true;return reply(200, { ok:true });
}
