import type { GameMode, GhostSample } from '../types/game';

const GHOST_PREFIX = 'frostflip_ghost_v1_';

function ghostKey(mode: GameMode, levelId: number): string {
  return mode === 'endless' ? `${GHOST_PREFIX}endless` : `${GHOST_PREFIX}lv_${levelId}`;
}

export function loadGhostRun(mode: GameMode, levelId: number): GhostSample[] | null {
  try {
    const raw = window.localStorage.getItem(ghostKey(mode, levelId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GhostSample[];
    return Array.isArray(parsed) && parsed.length > 2 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveGhostRunIfBest(
  mode: GameMode,
  levelId: number,
  samples: GhostSample[],
): void {
  if (samples.length < 4) return;
  try {
    const existing = loadGhostRun(mode, levelId);
    const newDist = samples[samples.length - 1].z;
    const newTime = samples[samples.length - 1].t;
    if (existing) {
      const oldDist = existing[existing.length - 1].z;
      const oldTime = existing[existing.length - 1].t;
      if (mode === 'endless' && newDist <= oldDist) return;
      if (mode === 'level' && oldDist >= newDist - 5 && newTime >= oldTime) return;
    }
    window.localStorage.setItem(ghostKey(mode, levelId), JSON.stringify(samples));
  } catch {
    // Ignore storage limits.
  }
}

export function sampleGhostPosition(
  samples: GhostSample[],
  t: number,
): { x: number; y: number; z: number } | null {
  if (samples.length === 0) return null;
  if (t <= samples[0].t) return samples[0];
  const last = samples[samples.length - 1];
  if (t >= last.t) return null; // Ghost finished / disappeared

  let lo = 0;
  let hi = samples.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t <= t) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[hi];
  const span = Math.max(0.0001, b.t - a.t);
  const alpha = Math.max(0, Math.min(1, (t - a.t) / span));
  return {
    x: a.x + (b.x - a.x) * alpha,
    y: a.y + (b.y - a.y) * alpha,
    z: a.z + (b.z - a.z) * alpha,
  };
}
