import { FAMILIARS } from './buddy';
import type { AppState, FamiliarSliders, LocalPass, LocalSuggestion, RegionId } from './types';

export const STORAGE_KEY = 'offscript.lifeos.v1';

export const DEFAULT_SLIDERS: FamiliarSliders = { mischief: 68, warmth: 55, swamp: 82 };

function getDefaultStorage(): Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

export function createInitialState(): AppState {
  return {
    schemaVersion: 1,
    selectedRegionId: null,
    avatarDataUrl: null,
    sliders: { ...DEFAULT_SLIDERS },
    pass: null,
    suggestions: [],
  };
}

function isRegionId(value: unknown): value is RegionId {
  return typeof value === 'string' && FAMILIARS.some((region) => region.id === value);
}

function sanitizeSuggestion(value: unknown): LocalSuggestion | null {
  if (!value || typeof value !== 'object') return null;
  const suggestion = value as Partial<LocalSuggestion>;
  if (
    typeof suggestion.id !== 'string' ||
    typeof suggestion.name !== 'string' ||
    typeof suggestion.archetype !== 'string' ||
    !isRegionId(suggestion.regionId) ||
    !Number.isFinite(suggestion.votes) ||
    typeof suggestion.voted !== 'boolean' ||
    !Number.isFinite(suggestion.createdAt)
  ) return null;
  return {
    id: suggestion.id,
    name: suggestion.name.slice(0, 40),
    archetype: suggestion.archetype.slice(0, 140),
    regionId: suggestion.regionId,
    votes: Math.max(0, Math.floor(suggestion.votes as number)),
    voted: suggestion.voted,
    createdAt: suggestion.createdAt as number,
  };
}

function sanitizePass(value: unknown): LocalPass | null {
  if (!value || typeof value !== 'object') return null;
  const pass = value as Partial<LocalPass>;
  if (
    !isRegionId(pass.regionId) ||
    !Number.isFinite(pass.issuedAt) ||
    !Number.isFinite(pass.expiresAt) ||
    (pass.source !== 'signed-ticket' && pass.source !== 'preview') ||
    (pass.source === 'signed-ticket' && (typeof pass.signedJson !== 'string' || pass.signedJson.length > 8192))
  ) return null;
  return {
    regionId: pass.regionId,
    issuedAt: pass.issuedAt as number,
    expiresAt: pass.expiresAt as number,
    source: pass.source,
    ...(pass.source === 'signed-ticket' ? { signedJson: pass.signedJson } : {}),
  };
}

function sanitizeState(value: unknown): AppState {
  const initial = createInitialState();
  if (!value || typeof value !== 'object') return initial;
  const stored = value as Partial<AppState>;
  if (stored.schemaVersion !== 1) return initial;

  const sliders = stored.sliders as Partial<FamiliarSliders> | undefined;
  const validSlider = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : fallback;
  const suggestions = Array.isArray(stored.suggestions)
    ? stored.suggestions.map(sanitizeSuggestion).filter((item): item is LocalSuggestion => item !== null).slice(0, 250)
    : [];
  const avatarDataUrl = typeof stored.avatarDataUrl === 'string' && stored.avatarDataUrl.startsWith('data:image/')
    ? stored.avatarDataUrl
    : null;

  return {
    schemaVersion: 1,
    selectedRegionId: isRegionId(stored.selectedRegionId) ? stored.selectedRegionId : null,
    avatarDataUrl,
    sliders: {
      mischief: validSlider(sliders?.mischief, DEFAULT_SLIDERS.mischief),
      warmth: validSlider(sliders?.warmth, DEFAULT_SLIDERS.warmth),
      swamp: validSlider(sliders?.swamp, DEFAULT_SLIDERS.swamp),
    },
    pass: sanitizePass(stored.pass),
    suggestions,
  };
}

export function loadState(storage: Pick<Storage, 'getItem'> | undefined = getDefaultStorage()): AppState {
  if (!storage) return createInitialState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    return raw ? sanitizeState(JSON.parse(raw) as unknown) : createInitialState();
  } catch {
    return createInitialState();
  }
}

export function saveState(state: AppState, storage: Pick<Storage, 'setItem'> | undefined = getDefaultStorage()): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearLocalData(storage: Pick<Storage, 'removeItem'> | undefined = getDefaultStorage()): boolean {
  try {
    if (!storage) return false;
    storage?.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

export function isPassActive(pass: LocalPass | null, now = Date.now()): boolean {
  return Boolean(pass && pass.expiresAt > now);
}

export function formatRemaining(milliseconds: number): string {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return days > 0
    ? `${days}d ${hours}h ${minutes}m`
    : hours > 0
      ? `${hours}h ${minutes}m ${seconds}s`
      : `${minutes}m ${seconds}s`;
}
