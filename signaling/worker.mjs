import { DurableObject } from 'cloudflare:workers';
import { CODE, MAX_BODY, signal } from './protocol.mjs';

export class FlyffSignal extends DurableObject {
  async fetch(request) {
    const body = await request.json();
    const result = await this.ctx.storage.transaction(async tx => {
      const result = signal(await tx.get('room'), body);
      if (result.changed) {
        if (result.room) await tx.put('room', result.room);
        else await tx.delete('room');
      }
      return result;
    });
    if (result.room && await this.ctx.storage.getAlarm() === null)
      await this.ctx.storage.setAlarm(result.room.expires);
    return Response.json(result.data, { status:result.status });
  }
  async alarm() {
    await this.ctx.storage.transaction(async tx => {
      const room = await tx.get('room');
      if (room?.expires > Date.now()) await tx.setAlarm(room.expires);
      else await tx.delete('room');
    });
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const allowed = String(env.GAME_ORIGINS ?? '').split(',').map(x=>x.trim());
    if (origin && !allowed.includes(origin)) return new Response(null,{status:403});
    const cors = { 'Vary':'Origin', 'Cache-Control':'no-store', 'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type', ...(origin ? { 'Access-Control-Allow-Origin':origin } : {}) };
    if (new URL(request.url).pathname !== '/api/invite/signal') return new Response(null,{status:404,headers:cors});
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:cors});
    if (request.method !== 'POST') return new Response(null,{status:405,headers:cors});
    try {
      if (Number(request.headers.get('Content-Length')) > MAX_BODY) return new Response(null,{status:413,headers:cors});
      const reader = request.body?.getReader();
      const decoder = new TextDecoder();
      let raw = '', size = 0;
      if (reader) while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY) { await reader.cancel(); return new Response(null,{status:413,headers:cors}); }
        raw += decoder.decode(value,{stream:true});
      }
      const body = JSON.parse(raw+decoder.decode());
      if (typeof body?.code !== 'string' || !CODE.test(body.code)) throw Error('Código inválido.');
      if (['create','reserve'].includes(body.action)) {
        const key = request.headers.get('CF-Connecting-IP') || 'local';
        const {success}=await env.ADMISSIONS.limit({key});
        if (!success) return Response.json({error:'Demasiadas solicitudes. Espera un minuto.'},{status:429,headers:cors});
      }
      const object = env.ROOMS.get(env.ROOMS.idFromName(body.code));
      const response = await object.fetch('https://internal/signal',{method:'POST',body:JSON.stringify(body)});
      const data = await response.json();
      if (response.ok && ['create','reserve'].includes(body.action) && env.TURN_KEY_ID && env.TURN_API_TOKEN) {
        try {
          const turn = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+encodeURIComponent(env.TURN_KEY_ID)+'/credentials/generate-ice-servers',{
            method:'POST',headers:{Authorization:'Bearer '+env.TURN_API_TOKEN,'Content-Type':'application/json'},
            body:JSON.stringify({ttl:21600}),signal:AbortSignal.timeout(5000),
          });
          if (turn.ok) data.iceServers = (await turn.json()).iceServers;
          else data.turnUnavailable = true;
        } catch { data.turnUnavailable = true; }
      }
      return Response.json(data,{status:response.status,headers:cors});
    } catch (error) {
      if (error instanceof SyntaxError || error?.message === 'Código inválido.')
        return Response.json({error:'Mensaje inválido.'},{status:400,headers:cors});
      return Response.json({error:'El puente de invitaciones no está disponible.'},{status:503,headers:cors});
    }
  },
};
