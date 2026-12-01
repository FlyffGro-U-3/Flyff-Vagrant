export const FLARIS_PREVIEW = {x:1328,z:1175} as const;
export const PREVIEW_CAMERA_DISTANCE = 7;
export const PREVIEW_HOVER_HEIGHT = 2;
export function flarisArrival(npcs:readonly {id:string;x:number;z:number}[]) {
  const npc = npcs.find(n=>n.id==='flaris-artisan') ?? npcs[0];
  return npc ? {x:npc.x,z:npc.z-3} : {x:1328,z:1184};
}
