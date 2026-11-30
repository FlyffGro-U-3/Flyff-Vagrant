// Anchor the limit to a schedule rather than to the last vsync. On a 60 Hz
// screen, a 45 FPS limit alternates intervals instead of falling to 30 FPS.
export class FramePacer {
  private deadline?: number;
  private lastTick?: number;

  reset(): void {
    this.deadline = this.lastTick = undefined;
  }

  shouldRender(now: number, fps: number): boolean {
    const interval = 1000 / fps;
    const previousTick = this.lastTick;
    this.lastTick = now;
    if (this.deadline === undefined || previousTick === undefined || now - previousTick > 250) {
      this.deadline = now + interval;
      return true;
    }
    if (now + Math.min(8, (now - previousTick) / 2) < this.deadline) return false;
    this.deadline = Math.max(now, this.deadline + interval);
    return true;
  }
}
