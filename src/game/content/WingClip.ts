import { Quaternion } from '@babylonjs/core';
import source from '../../../public/flyff-vagrant/animaciones/alas.json' with { type: 'json' };

const clips: Record<string, {times: number[]; tracks: Record<string, number[]>}> = source;
const from = Quaternion.Identity(), to = Quaternion.Identity();

export type WingClipName = 'IdleAlas' | 'Despegue' | 'Vuelo' | 'Flotar';
export const TAKEOFF_DURATION = source.Despegue.times.at(-1)!;

export class WingClipFrame {
  private index = 0;
  private fraction = 0;
  private clip = clips.IdleAlas;
  set(name: WingClipName, time: number) {
    this.clip = clips[name];
    const times = this.clip.times;
    const duration = times[times.length - 1];
    const t = name === 'Despegue' ? Math.min(time, duration) : time % duration;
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
    const values = this.clip.tracks[name + '.rotation'];
    Quaternion.FromArrayToRef(values, this.index * 4, from);
    Quaternion.FromArrayToRef(values, (this.index + 1) * 4, to);
    Quaternion.SlerpToRef(from, to, this.fraction, result);
  }

  height(name: 'root' | 'hips') {
    const values = this.clip.tracks[name + '.translation'];
    const i = this.index * 3 + 1;
    return values[i] + (values[i+3] - values[i]) * this.fraction;
  }

  // Remove the demo's lift trajectory. The game owns world altitude and
  // collision; retain the small up/down motion relative to each clip's poses.
  visualLift(name: WingClipName) {
    if (name !== 'Despegue') return this.height('root') - (name === 'Vuelo' ? 1.25 : name === 'Flotar' ? 1.05 : 0);
    return 0;
  }
}
