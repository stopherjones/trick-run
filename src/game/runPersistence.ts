import { POWER_CATALOG, RESTRICTION_CATALOG } from './catalog';
import type { RunState } from './types';

const RUN_KEY = 'trick-run:run:v1';
const BEST_KEY = 'trick-run:best:v1';
const LEGACY_RUN_KEY = 'wingtricks:run:v2';
const LEGACY_BEST_KEY = 'wingtricks:best:v1';
const FORMAT_VERSION = 2;

function storage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

// JSON cannot hold functions (RestrictionDef.evaluate) or full power objects,
// so those are stored as ID references and rebuilt on load.
function serializeRun(run: RunState): string {
  return JSON.stringify({ v: FORMAT_VERSION, run }, (_key, value) => {
    if (value && typeof value === 'object') {
      if (typeof value.evaluate === 'function') {
        return { __restriction: value.id };
      }
      if ('effect' in value && 'shortLabel' in value && 'id' in value) {
        return { __power: value.id };
      }
    }
    return value;
  });
}

function parseRun(raw: string): RunState | null {
  const parsed = JSON.parse(raw, (_key, value) => {
    if (value && typeof value === 'object') {
      if ('__restriction' in value) {
        const found = RESTRICTION_CATALOG.find(
          (r) => r.id === value.__restriction
        );
        if (!found) throw new Error('unknown restriction');
        return found;
      }
      if ('__power' in value) {
        const found = POWER_CATALOG.find((p) => p.id === value.__power);
        if (!found) throw new Error('unknown power');
        return found;
      }
    }
    return value;
  });
  if (!parsed || parsed.v !== FORMAT_VERSION || !parsed.run) return null;
  return parsed.run as RunState;
}

/** Returns the saved run, or null if none or it can't be rebuilt. */
export function loadSavedRun(): RunState | null {
  try {
    const store = storage();
    const raw =
      store?.getItem(RUN_KEY) ?? store?.getItem(LEGACY_RUN_KEY) ?? null;
    if (!raw) return null;
    const run = parseRun(raw);
    if (!run || run.runOver) return null;
    return run;
  } catch {
    return null;
  }
}

export function saveRun(run: RunState): void {
  try {
    const store = storage();
    if (!store) return;
    if (run.runOver) {
      store.removeItem(RUN_KEY);
      return;
    }
    store.setItem(RUN_KEY, serializeRun(run));
  } catch {
    // Quota or private-mode errors: the game still works without saving.
  }
}

export function loadBestHandsCleared(): number {
  try {
    const store = storage();
    const raw =
      store?.getItem(BEST_KEY) ?? store?.getItem(LEGACY_BEST_KEY) ?? null;
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
  } catch {
    return 0;
  }
}

export function saveBestHandsCleared(value: number): void {
  try {
    const store = storage();
    if (!store) return;
    store.setItem(BEST_KEY, String(Math.max(0, Math.floor(value))));
  } catch {
    // Storage unavailable: skip saving best run.
  }
}
