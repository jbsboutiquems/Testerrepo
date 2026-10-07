export type RegionId = 'biloxi' | 'kosciusko' | 'orange-grove' | 'gulfport' | 'hattiesburg';
export type TabId = 'field' | 'familiar' | 'ballot' | 'mirror';
export type VibeKind = 'carnival' | 'festival' | 'opera' | 'baseball' | 'football' | 'hockey' | 'plain';

export interface RegionProfile {
  id: RegionId;
  city: string;
  state: string;
  creature: string;
  epithet: string;
  voice: string;
  coordinates: { latitude: number; longitude: number };
  radiusKm: number;
  colors: { accent: string; secondary: string; surface: string };
  greeting: string;
  prompt: string;
}

export interface FamiliarSliders {
  mischief: number;
  warmth: number;
  swamp: number;
}

export interface LocalSuggestion {
  id: string;
  name: string;
  archetype: string;
  regionId: RegionId;
  votes: number;
  voted: boolean;
  createdAt: number;
}

export interface LocalPass {
  regionId: RegionId;
  issuedAt: number;
  expiresAt: number;
  source: 'signed-ticket' | 'preview';
  signedJson?: string;
}

export interface AppState {
  schemaVersion: 1;
  selectedRegionId: RegionId | null;
  avatarDataUrl: string | null;
  sliders: FamiliarSliders;
  pass: LocalPass | null;
  suggestions: LocalSuggestion[];
}

export interface SignedTicketPass {
  payload: {
    version: 1;
    regionId: RegionId;
    issuedAt: number;
    expiresAt: number;
    nonce: string;
  };
  signature: string;
}
