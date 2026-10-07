import { describe, expect, it } from 'vitest';
import { APPROXIMATE_GRID_UNCERTAINTY_KM, distanceKm, findNearestRegion, quantizeCoordinates } from '../game/geoRadius';
import { parseVibe } from '../game/vibeParser';
import { canonicalPassPayload, SEVEN_DAYS_MS, validatePassPayload, verifyTicketPass } from '../game/ticketPass';
import { clearLocalData, createInitialState, formatRemaining, loadState, saveState, STORAGE_KEY } from '../storage';
import type { SignedTicketPass } from '../types';

class MemoryStorage {
  private readonly values = new Map<string, string>();
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
}

const now = 1_800_000_000_000;
const validPayload: SignedTicketPass['payload'] = {
  version: 1,
  regionId: 'kosciusko',
  issuedAt: now - 1_000,
  expiresAt: now - 1_000 + SEVEN_DAYS_MS,
  nonce: 'offline-test-pass',
};

function toBase64(buffer: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)));
}

describe('geographic Familiar zones', () => {
  it('returns zero distance for the same point', () => {
    expect(distanceKm({ latitude: 30, longitude: -89 }, { latitude: 30, longitude: -89 })).toBe(0);
  });

  it('matches the nearest supported Familiar region', () => {
    expect(findNearestRegion({ latitude: 30.396, longitude: -88.8853 })?.region.id).toBe('biloxi');
  });

  it('rounds fixes before matching and rejects uncertain boundaries', () => {
    const approximate = quantizeCoordinates({ latitude: 30.396, longitude: -88.8853 });
    expect(approximate).toEqual({ latitude: 30.4, longitude: -88.88 });
    expect(findNearestRegion(approximate, APPROXIMATE_GRID_UNCERTAINTY_KM)?.region.id).toBe('biloxi');
    expect(findNearestRegion(approximate, Number.POSITIVE_INFINITY)).toBeNull();
    const overlappingZonesMidpoint = { latitude: 30.3827, longitude: -89.07565 };
    expect(findNearestRegion(overlappingZonesMidpoint, APPROXIMATE_GRID_UNCERTAINTY_KM)).toBeNull();
    const nearBiloxiBoundary = { latitude: 30.396 + 11.5 / 111.195, longitude: -88.8853 };
    expect(findNearestRegion(nearBiloxiBoundary, APPROXIMATE_GRID_UNCERTAINTY_KM)).toBeNull();
  });

  it('does not invent a regional match outside the configured circles', () => {
    expect(findNearestRegion({ latitude: 40.7128, longitude: -74.006 })).toBeNull();
  });
});

describe('local vibe parsing', () => {
  it.each([
    ['king cake parade', 'carnival'],
    ['KING CAKE PARADE', 'carnival'],
    ['late-night art walk', 'festival'],
    ['opera at the hall', 'opera'],
    ['Zamboni on the rink', 'hockey'],
    ['a day with no plans', 'plain'],
  ] as const)('reads "%s" as %s', (text, expected) => {
    expect(parseVibe(text)).toBe(expected);
  });
});

describe('offline seven-day passes', () => {
  it('accepts exactly seven days while the pass is active', () => {
    expect(validatePassPayload(validPayload, now)).toBeNull();
  });

  it('rejects any duration other than exactly seven days', () => {
    expect(validatePassPayload({ ...validPayload, expiresAt: validPayload.expiresAt + 1 }, now)).toContain('exactly seven days');
  });

  it('rejects expired passes and unknown regions', () => {
    expect(validatePassPayload({ ...validPayload, issuedAt: now - SEVEN_DAYS_MS - 1, expiresAt: now - 1 }, now)).toContain('expired');
    expect(validatePassPayload({ ...validPayload, regionId: 'unknown' as SignedTicketPass['payload']['regionId'] }, now)).toContain('unknown region');
    expect(validatePassPayload({ ...validPayload, nonce: 123 as unknown as string }, now)).toContain('identifier is malformed');
  });

  it('requires a configured public key for signed-pass verification', async () => {
    await expect(verifyTicketPass('{"payload":{},"signature":"x"}', '', now)).resolves.toEqual({
      ok: false,
      reason: 'No ticket verification key is configured in this local build.',
    });
    await expect(verifyTicketPass('x'.repeat(8193), 'configured-key', now)).resolves.toEqual({
      ok: false,
      reason: 'The signed pass is larger than the 8 KB limit.',
    });
  });

  it('verifies real Ed25519 signatures and rejects changed signed claims', async () => {
    const keyPair = await crypto.subtle.generateKey({ name: 'Ed25519' } as AlgorithmIdentifier, true, ['sign', 'verify']) as CryptoKeyPair;
    const publicKey = toBase64(await crypto.subtle.exportKey('raw', keyPair.publicKey));
    const signature = await crypto.subtle.sign(
      { name: 'Ed25519' },
      keyPair.privateKey,
      new TextEncoder().encode(canonicalPassPayload(validPayload)),
    );
    const signatureBase64 = toBase64(signature);
    const signedJson = JSON.stringify({ payload: validPayload, signature: signatureBase64 });

    const verified = await verifyTicketPass(signedJson, publicKey, now);
    expect(verified.ok).toBe(true);
    if (verified.ok) expect(verified.pass).toMatchObject({
      regionId: validPayload.regionId,
      issuedAt: validPayload.issuedAt,
      expiresAt: validPayload.expiresAt,
      source: 'signed-ticket',
      signedJson,
    });

    const tampered = JSON.stringify({ payload: { ...validPayload, regionId: 'biloxi' }, signature: signatureBase64 });
    await expect(verifyTicketPass(tampered, publicKey, now)).resolves.toEqual({
      ok: false,
      reason: 'The pass signature could not be verified.',
    });
  });
});

describe('device-local state', () => {
  it('loads a clean starter state and safely round-trips local settings', () => {
    const storage = new MemoryStorage();
    const initial = createInitialState();
    expect(loadState(storage)).toEqual(initial);
    const changed = { ...initial, selectedRegionId: 'biloxi' as const, sliders: { ...initial.sliders, warmth: 73 } };
    expect(saveState(changed, storage)).toBe(true);
    expect(loadState(storage)).toEqual(changed);
  });

  it('discards corrupted or unsupported data instead of crashing', () => {
    const storage = new MemoryStorage();
    storage.setItem(STORAGE_KEY, '{broken');
    expect(loadState(storage)).toEqual(createInitialState());
    storage.setItem(STORAGE_KEY, JSON.stringify({ schemaVersion: 99 }));
    expect(loadState(storage)).toEqual(createInitialState());
  });

  it('requires the signed JSON proof before accepting a cached signed pass', () => {
    const storage = new MemoryStorage();
    const initial = createInitialState();
    const cachedPass = { regionId: 'biloxi', issuedAt: now, expiresAt: now + SEVEN_DAYS_MS, source: 'signed-ticket' };
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...initial, pass: cachedPass }));
    expect(loadState(storage).pass).toBeNull();

    const signedJson = '{"payload":{},"signature":"proof"}';
    storage.setItem(STORAGE_KEY, JSON.stringify({ ...initial, pass: { ...cachedPass, signedJson } }));
    expect(loadState(storage).pass?.signedJson).toBe(signedJson);
  });

  it('degrades safely when accessing browser storage throws', () => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() { throw new Error('Storage is blocked by browser settings.'); },
    });
    try {
      expect(loadState()).toEqual(createInitialState());
      expect(saveState(createInitialState())).toBe(false);
      expect(clearLocalData()).toBe(false);
    } finally {
      if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });

  it('reports when browser storage refuses to erase local data', () => {
    expect(clearLocalData({ removeItem() { throw new Error('Storage is read-only.'); } })).toBe(false);
  });

  it('removes only the app’s local key and formats remaining time', () => {
    const storage = new MemoryStorage();
    saveState(createInitialState(), storage);
    expect(formatRemaining(14 * 60 * 60_000)).toBe('14h 0m 0s');
    expect(clearLocalData(storage)).toBe(true);
    expect(storage.getItem(STORAGE_KEY)).toBeNull();
  });
});
