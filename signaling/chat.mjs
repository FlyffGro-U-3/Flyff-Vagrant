export const CHAT_TTL = 15 * 60 * 1000;
export function globalPost(body) {
  if (!body || typeof body.sender!=='string' || !/^[a-f0-9]{32}$/.test(body.sender) ||
      typeof body.name!=='string' || typeof body.text!=='string') return null;
  const name=body.name.trim(), text=body.text.trim();
  if(!name || name.length>32 || !text || text.length>240) return null;
  return {sender:body.sender,name,text};
}
export function updateGlobalFeed(previous, post, now) {
  const messages=previous.filter(m=>m.at+CHAT_TTL>now);
  if(!post) return {messages};
  if(messages.some(m=>m.sender===post.sender && m.at+3000>now)) return {messages,limited:true};
  return {messages:[...messages,{...post,at:now,id:crypto.randomUUID()}].slice(-80)};
}
