import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { FAMILIAR_BY_ID, FAMILIARS, getFamiliar } from './buddy';
import { TICKET_PUBLIC_KEY } from './config';
import { AmberCard } from './components/AmberCard';
import { AvatarPicker } from './components/AvatarPicker';
import { FamiliarBallot } from './components/FamiliarBallot';
import { FamiliarCreator } from './components/FamiliarCreator';
import { PassPanel } from './components/PassPanel';
import { APPROXIMATE_GRID_UNCERTAINTY_KM, describeDistance, findNearestRegion, quantizeCoordinates } from './game/geoRadius';
import { verifyTicketPass } from './game/ticketPass';
import { parseVibe, vibeLabel } from './game/vibeParser';
import { clearLocalData, createInitialState, formatRemaining, isPassActive, loadState, saveState } from './storage';
import type { AppState, LocalPass, RegionId, TabId } from './types';

const TABS: Array<{ id: TabId; label: string; symbol: string }> = [
  { id: 'field', label: 'The Field', symbol: '⌖' },
  { id: 'familiar', label: 'Your Familiar', symbol: '✳' },
  { id: 'ballot', label: 'Ballot Box', symbol: '↑' },
  { id: 'mirror', label: 'Tone Mirror', symbol: '◌' },
];

function isGremlinHours(date: Date): boolean {
  return date.getHours() >= 0 && date.getHours() < 5;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadState());
  const [tab, setTab] = useState<TabId>('field');
  const [clock, setClock] = useState(() => Date.now());
  const [locationMessage, setLocationMessage] = useState('');
  const [locationError, setLocationError] = useState(false);
  const [vibeInput, setVibeInput] = useState('');
  const [storageWarning, setStorageWarning] = useState(false);
  const [notice, setNotice] = useState('');
  const [signedPassVerified, setSignedPassVerified] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(() => setClock(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    setStorageWarning(!saveState(state));
  }, [state]);

  useEffect(() => {
    const pass = state.pass;
    if (pass?.source !== 'signed-ticket') {
      setSignedPassVerified(false);
      return;
    }

    let cancelled = false;
    setSignedPassVerified(false);
    if (!pass.signedJson) {
      setNotice('Saved signed pass has no verification proof and cannot be used.');
      return () => { cancelled = true; };
    }

    void verifyTicketPass(pass.signedJson, TICKET_PUBLIC_KEY).then((result) => {
      if (cancelled) return;
      const matchesStoredClaims = result.ok &&
        result.pass.regionId === pass.regionId &&
        result.pass.issuedAt === pass.issuedAt &&
        result.pass.expiresAt === pass.expiresAt;
      if (matchesStoredClaims) {
        setSignedPassVerified(true);
        return;
      }
      if (!TICKET_PUBLIC_KEY.trim()) {
        setNotice('This signed pass stays inactive until a local verification key is configured.');
        return;
      }
      setState((current) => current.pass === pass ? { ...current, pass: null } : current);
      setNotice('Saved signed pass failed verification and was removed.');
    });

    return () => { cancelled = true; };
  }, [state.pass]);

  useEffect(() => {
    if (state.pass && !isPassActive(state.pass, clock)) {
      setState((current) => current.pass && !isPassActive(current.pass, clock) ? { ...current, pass: null } : current);
      setNotice('Road pass expired. Back to the free location layer.');
    }
  }, [clock, state.pass]);

  const activePass = isPassActive(state.pass, clock) &&
    (state.pass?.source !== 'signed-ticket' || signedPassVerified) ? state.pass : null;
  const regionId = activePass?.regionId ?? state.selectedRegionId;
  const familiar = getFamiliar(regionId);
  const mogwai = useMemo(() => isGremlinHours(new Date(clock)), [clock]);
  const passRemaining = activePass ? formatRemaining(Math.max(0, activePass.expiresAt - clock)) : '';
  const appStyle = { '--accent': familiar.colors.accent, '--secondary': familiar.colors.secondary, '--region-surface': familiar.colors.surface } as CSSProperties;
  const vibe = parseVibe(vibeInput);

  function patchState(patch: Partial<AppState>) {
    setState((current) => ({ ...current, ...patch }));
  }

  function chooseRegion(id: RegionId) {
    if (activePass) {
      setNotice('A road pass temporarily pins its destination. It ends when the timer runs out.');
      return;
    }
    patchState({ selectedRegionId: id });
    setNotice('Demo region changed. GPS coordinates are never kept.');
    setLocationMessage('');
  }

  function applyCoordinates(latitude: number, longitude: number, accuracyMeters = 0) {
    const approximate = quantizeCoordinates({ latitude, longitude });
    const reportedAccuracyKm = Number.isFinite(accuracyMeters) && accuracyMeters >= 0
      ? accuracyMeters / 1000
      : Number.POSITIVE_INFINITY;
    const match = findNearestRegion(approximate, APPROXIMATE_GRID_UNCERTAINTY_KM + reportedAccuracyKm);
    if (!match) {
      setLocationError(true);
      setLocationMessage('The rounded fix was outside a Familiar zone or too close to a boundary to choose safely. Location data was discarded; pick a demo region if you know where you are.');
      return;
    }
    patchState({ selectedRegionId: match.region.id });
    setLocationMessage(`${match.region.city} approximate zone selected — ${describeDistance(match.distanceKm)} from the rounded fix. Precise coordinates were rounded to a ~2 km grid and discarded.`);
  }

  function requestWebLocation() {
    if (!navigator.geolocation) {
      setLocationError(true);
      setLocationMessage('This browser does not offer location access. Choose a demo region instead.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => applyCoordinates(coords.latitude, coords.longitude, coords.accuracy),
      (error) => {
        setLocationError(true);
        const messages: Record<number, string> = {
          1: 'Location permission was declined. Nothing breaks; choose a demo region instead.',
          2: 'Location could not be determined. Try again or choose a demo region.',
          3: 'Location took too long. Try again when it suits you.',
        };
        setLocationMessage(messages[error.code] ?? 'Location is unavailable. Choose a demo region instead.');
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 60_000 },
    );
  }

  async function requestLocation() {
    setLocationMessage('');
    setLocationError(false);
    if (!Capacitor.isNativePlatform()) {
      requestWebLocation();
      return;
    }
    try {
      const permissions = await Geolocation.requestPermissions({ permissions: ['coarseLocation'] });
      if (permissions.coarseLocation !== 'granted') {
        setLocationError(true);
        setLocationMessage('Approximate location permission was declined. Nothing breaks; choose a demo region instead.');
        return;
      }
      const position = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10_000 });
      applyCoordinates(position.coords.latitude, position.coords.longitude, position.coords.accuracy);
    } catch {
      setLocationError(true);
      setLocationMessage('Approximate location is unavailable. Try again or choose a demo region instead.');
    }
  }

  function activatePass(pass: LocalPass) {
    patchState({ pass });
    setNotice(pass.source === 'preview' ? 'Local preview pass started. No purchase or remote service involved.' : 'Signed pass verified locally.');
    setTab('field');
  }

  function forgetEverything() {
    if (!window.confirm('Erase your avatar, Familiar settings, local passes, and ballot from this device?')) return;
    const persistedDataCleared = clearLocalData();
    setState(createInitialState());
    setNotice(persistedDataCleared
      ? 'Local data erased. The blank starter state is ready.'
      : 'The app cleared its in-memory state, but browser storage refused deletion. Remove this site’s stored data in browser settings to ensure it is erased.');
  }

  const bannerMessage = activePass
    ? `[ ROAD TRIP ENDS IN: ${passRemaining} ]`
    : 'PAY FOR PRIVACY AND THINGS. NEVER FOR PLAY.';

  return (
    <main className={`app-shell${mogwai ? ' mogwai-hours' : ''}`} style={appStyle}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <button className="brand" type="button" onClick={() => setTab('field')} aria-label="Off*Script home">
          <span className="brand-mark">O*</span>
          <span className="brand-copy"><strong>OFF*SCRIPT</strong><small>LIFE OS · FIELD TEST</small></span>
        </button>
        <div className="topbar-right">
          <span className="local-badge"><i aria-hidden="true" />LOCAL ONLY</span>
          <span className="date-label">{new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' }).format(clock)}</span>
        </div>
      </header>

      <nav className="main-nav" aria-label="Main navigation">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-item${tab === item.id ? ' is-active' : ''}`}
            onClick={() => setTab(item.id)}
            aria-current={tab === item.id ? 'page' : undefined}
          >
            <span aria-hidden="true">{item.symbol}</span><span>{item.label}</span>
          </button>
        ))}
        <span className="nav-spacer" />
        <span className="nav-note">No streaks. No hustle sermon.</span>
      </nav>

      <section className="masthead">
        <div className="masthead-copy">
          <span className="eyebrow">THE 2027 CHAOS YEAR · ISSUE 001</span>
          <h1>Go outside.<br /><em>Be a little strange.</em></h1>
          <p>A location game for detours, weird little creatures, and doing absolutely nothing for the algorithm.</p>
        </div>
        <div className="masthead-art" aria-hidden="true">
          <div className="sun-disc" />
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <span className="art-star star-one">✳</span><span className="art-star star-two">✳</span>
          <span className="art-sticker">NOT A<br />PRODUCTIVITY<br />APP</span>
          <span className="art-caption">FIELD NOTES / 01</span>
        </div>
        <div className="masthead-index">VOL.<br /><strong>01</strong><br />NO. 27</div>
      </section>

      <div className={`ticker${activePass ? ' ticker-pass' : ''}`}>
        <span>{bannerMessage}</span>
        <span aria-hidden="true">✳</span>
        <span>{activePass ? (activePass.source === 'preview' ? 'LOCAL PREVIEW PASS · NOT A VERIFIED TICKET' : 'SIGNED OFFLINE PASS · NO NETWORK CHECK') : 'THE SWAMP IS NOT A CAREER COACH'}</span>
        {mogwai && <span className="mogwai-label">MOGWAI HOURS · BE GENTLE WITH YOURSELF</span>}
      </div>

      {notice && <div className="notice" role="status"><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Dismiss notice">×</button></div>}
      {storageWarning && <div className="notice notice-warning" role="alert"><span>Browser storage is unavailable or full. Changes may not survive closing this tab.</span></div>}

      <div id="main-content" className="content-wrap">
        {tab === 'field' && (
          <div className="field-layout">
            <section className="panel field-panel">
              <div className="panel-heading">
                <div><span className="eyebrow">YOUR NEAREST NONSENSE</span><h2>{regionId ? `${familiar.city}, ${familiar.state}` : 'Pick a patch of ground.'}</h2>
                  <p>{regionId ? familiar.greeting : 'Choose a demo region or allow one approximate zone check. The app rounds the fix to a ~2 km grid before matching.'}</p>
                </div>
                <span className="field-index">MAP<br /><strong>01</strong></span>
              </div>
              <div className={`field-map${regionId ? ' has-region' : ''}`} style={{ backgroundColor: familiar.colors.surface }}>
                <div className="map-grid" />
                <div className="map-path path-a" /><div className="map-path path-b" />
                <div className="map-pin pin-one">✳</div><div className="map-pin pin-two">·</div>
                <div className="map-coordinate">{regionId ? 'MS · ZONE ACTIVE' : 'MS · NOT TRACKING'}</div>
                <div className="map-compass">N<br /><span>↑</span></div>
                <div className="map-caption">OFF THE USUAL ROUTE<br />SCALE: VIBES ONLY</div>
                {familiar.id === 'kosciusko' && <img className="map-familiar" src="/assets/gyzmeaux.png" alt="" />}
              </div>
              <div className="location-controls">
                <button className="button button-lime" type="button" onClick={requestLocation} disabled={Boolean(activePass)}>
                  <span aria-hidden="true">⌖</span> Check nearby zone
                </button>
                <label className="select-wrap">
                  <span className="field-label">Or pick a local demo region</span>
                  <select value={state.selectedRegionId ?? ''} disabled={Boolean(activePass)} onChange={(event) => event.currentTarget.value && chooseRegion(event.currentTarget.value as RegionId)}>
                    <option value="">Choose a Familiar zone…</option>
                    {FAMILIARS.map((region) => <option value={region.id} key={region.id}>{region.city} — {region.creature}</option>)}
                  </select>
                </label>
                {activePass && <p className="field-help">The road pass pins {FAMILIAR_BY_ID[activePass.regionId].city} until its timer ends.</p>}
                {locationMessage && <p className={`location-message${locationError ? ' error' : ''}`} role="status">{locationMessage}</p>}
                <p className="privacy-note compact"><span aria-hidden="true">◉</span><span>Location is rounded to a ~2 km grid before matching, then discarded. No map SDK, history, or upload.</span></p>
              </div>
              <div className="vibe-strip">
                <label htmlFor="vibe-text"><span className="eyebrow">WHAT KIND OF DAY IS THIS?</span><input id="vibe-text" value={vibeInput} onChange={(event) => setVibeInput(event.currentTarget.value)} placeholder="parade, opera, ballgame… or leave it blank" /></label>
                <div className="vibe-result"><span aria-hidden="true">✳</span><div><small>LOCAL VIBE READ</small><strong>{vibeLabel(vibe)}</strong></div></div>
              </div>
            </section>

            <aside className="field-aside">
              <section className="familiar-feature" style={{ backgroundColor: familiar.colors.surface }}>
                <div className="feature-topline"><span>REGIONAL FAMILIAR</span><span>NO. {String(FAMILIARS.findIndex((item) => item.id === familiar.id) + 1).padStart(2, '0')}</span></div>
                <div className="feature-art">
                  {familiar.id === 'kosciusko'
                    ? <img src="/assets/gyzmeaux.png" alt="Gyzmeaux, a mossy swamp gremlin wearing a crooked purple crown" />
                    : <div className="other-familiar" aria-hidden="true">{familiar.creature.slice(0, 1)}</div>}
                  <span className="feature-art-stamp">FIELD<br />TESTED</span>
                </div>
                <div className="feature-copy"><span className="eyebrow">{regionId ? familiar.city.toUpperCase() : 'PREVIEW COMPANION'}</span><h2>{familiar.creature}</h2><p>{familiar.epithet}</p><blockquote>“{familiar.prompt}”</blockquote></div>
                <button className="button button-outline feature-button" type="button" onClick={() => setTab('familiar')}>Meet your Familiar <span aria-hidden="true">↗</span></button>
                {!regionId && <span className="locked-note">Choose a region to activate this layer.</span>}
              </section>
              <PassPanel onPass={activatePass} />
            </aside>
          </div>
        )}

        {tab === 'familiar' && (
          <div className="two-column-layout">
            <section className="panel identity-panel">
              <span className="eyebrow">TWO DIFFERENT BEINGS</span>
              <h2>You are not your swamp creature.</h2>
              <p className="body-copy">Your avatar is your side of the map. The Familiar is a companion you tune separately. One is not a costume for the other.</p>
              <AvatarPicker value={state.avatarDataUrl} onChange={(avatarDataUrl) => patchState({ avatarDataUrl })} />
              <div className="identity-divider" />
              <FamiliarCreator familiar={familiar} sliders={state.sliders} onChange={(sliders) => patchState({ sliders })} />
              <p className="privacy-note"><span aria-hidden="true">◉</span><span>Photos are resized to 512 px and stored only in this browser’s local storage. No upload endpoint exists.</span></p>
            </section>
            <aside className="familiar-side-card" style={{ backgroundColor: familiar.colors.surface }}>
              <span className="eyebrow">YOUR CURRENT COMPANION</span>
              {familiar.id === 'kosciusko' ? <img src="/assets/gyzmeaux.png" alt="Gyzmeaux" /> : <div className="other-familiar large" aria-hidden="true">{familiar.creature.slice(0, 1)}</div>}
              <h2>{familiar.creature}</h2><p>{familiar.epithet}</p>
              <div className="familiar-voice"><small>VOICE PROFILE</small><strong>{familiar.voice}</strong></div>
              <p className="side-quip">{mogwai ? 'It is Mogwai time. Dramatic overlay activated. Hydrate if convenient.' : 'P.S. It is okay to close the app. The Familiar has no streak to protect.'}</p>
              {!regionId && <p className="field-help">Preview only — set a region on The Field to activate.</p>}
            </aside>
          </div>
        )}

        {tab === 'ballot' && (
          <div className="single-column-layout">
            <div className="ballot-intro"><span className="eyebrow">SUGGESTIONS STAY LOCAL HERE</span><h2>Weird little map, many possible gremlins.</h2><p>Make a pitch for {familiar.city}, or switch the demo region on The Field. This prototype has no shared server, so your ballot belongs to this browser.</p></div>
            <FamiliarBallot regionId={regionId ?? 'kosciusko'} suggestions={state.suggestions} onChange={(suggestions) => patchState({ suggestions })} />
          </div>
        )}

        {tab === 'mirror' && (
          <div className="single-column-layout mirror-layout">
            <div className="ballot-intro"><span className="eyebrow">NO CLOUD DIAGNOSTICS. NO VIBE SCORE.</span><h2>A mirror, not a manager.</h2><p>Optional, throwaway tone cues. The text is analyzed on-device while this panel is open and never becomes a journal archive.</p></div>
            <AmberCard />
          </div>
        )}
      </div>

      {mogwai && <div className="mogwai-toast" role="status"><span aria-hidden="true">✳</span> MOGWAI CORRUPTION CODE IS ACTIVE <span aria-hidden="true">✳</span></div>}
      <footer className="site-footer">
        <div><strong>OFF*SCRIPT</strong><span>Local first. Slightly feral. Never a subscription trap.</span></div>
        <div className="footer-actions"><span>NO ACCOUNTS · NO ANALYTICS · NO EXTERNAL API CALLS</span><button className="text-button muted" type="button" onClick={forgetEverything}>Forget everything on this device</button></div>
      </footer>
    </main>
  );
}
