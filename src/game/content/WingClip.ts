import { Quaternion } from '@babylonjs/core';
import source from '../../../public/flyff-vagrant/animaciones/alas.json' with { type: 'json' };

export type WingClipName = keyof typeof source;
const clips: Record<WingClipName,{times:number[];tracks:Record<string,number>}> = source;
const identity = Quaternion.Identity(), from = Quaternion.Identity(), to = Quaternion.Identity();
let samples:Float32Array;
let loading:Promise<void> | undefined;
export function loadReferenceClips() {
  return loading ??= fetch('./flyff-vagrant/animaciones/movimientos-fbb80a56.f32').then(async response=>{
    if(!response.ok) throw Error('No se pudieron cargar las animaciones');
    samples=new Float32Array(await response.arrayBuffer());
  }).catch(error=>{loading=undefined;throw error;});
}
const cruiseHeight:Partial<Record<WingClipName,number>>={Vuelo:1.25,AleteoVuelo:1.25,VueloRapido:1.35,Flotar:1.05,AleteoFlotar:1.05};
export const clipDuration=(name:WingClipName)=>clips[name].times.at(-1)!;
export const TAKEOFF_DURATION = clipDuration('TransicionTierraVuelo')+clipDuration('Despegue')+clipDuration('AleteoDespegue');

export class WingClipFrame {
  private index = 0;
  private fraction = 0;
  private clip = clips.IdleAlasTierra;
  set(name: WingClipName, time: number) {
    this.clip = clips[name];
    const times = this.clip.times;
    const duration = times[times.length - 1];
    const t = Math.max(0, Math.min(time, duration));
    let lo = 0, hi = times.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (t < times[mid]) hi = mid;
      else lo = mid;
    }
    this.index = lo;
    this.fraction = (t - times[lo]) / (times[hi] - times[lo]);
  }

  rotation(name: string, result: Quaternion) {
    // The reference has shoulder and tip tracks; interpolate the extra feather joints of the game rigs.
    const middle = /^wing_([LR])_(mid|lower)$/.exec(name);
    if (middle) {
      this.rotation('wing_'+middle[1]+'_tip', result);
      Quaternion.SlerpToRef(identity, result, middle[2] === 'mid' ? .42 : .26, result);
      return;
    }
    const mapped=name.replace(/^wing_([LR])_tip$/, 'wing_tip_$1');
    const offset=this.clip.tracks[mapped+'.rotation'];
    if(offset===undefined) { result.set(0,0,0,1); return; }
    Quaternion.FromArrayToRef(samples, offset + this.index * 4, from);
    Quaternion.FromArrayToRef(samples, offset + (this.index + 1) * 4, to);
    Quaternion.SlerpToRef(from, to, this.fraction, result);
  }

  translation(name: 'root' | 'hips', axis:0|1|2) {
    const offset = this.clip.tracks[name + '.translation'];
    const i = offset + this.index * 3 + axis;
    return samples[i] + (samples[i+3] - samples[i]) * this.fraction;
  }

  // Remove the demo's lift trajectory. The game owns world altitude and
  // collision; retain the small up/down motion relative to each clip's poses.
  visualLift(name: WingClipName) {
    const base = cruiseHeight[name];
    if (base !== undefined) return this.translation('root',1) - base;
    // Translation from airborne transitions is already handled by flight physics.
    if (/^(TransicionTierraVuelo|Despegue|AleteoDespegue|Descenso|AterrizajeAlas|DescenderRecoger)/.test(name)) return 0;
    return this.translation('root',1);
  }
}
