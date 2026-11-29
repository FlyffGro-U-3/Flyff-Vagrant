// Ignore taps received during a write and its feedback window. Never queue them.
export function exclusiveAction(cooldown = 450, now = Date.now) {
  let active = false, next = 0;
  return async <T>(write: () => Promise<T>) => {
    if (active || now() < next) return;
    active = true;
    try { return await write(); }
    finally { next = now()+cooldown; active = false; }
  };
}
