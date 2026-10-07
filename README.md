# Off*Script — Life OS / Location Game Layer

> **Pay for privacy and things. Never for play.**

Off*Script is a local-first field-test app for location-flavored detours, regional Familiars, and harmless nonsense. The shipped app has **no backend, account system, app telemetry, external event API, public deployment, store release, or monetization gate**. Its Android manifest omits `INTERNET` permission. The Capacitor CLI has separate build-tool telemetry; `npx cap telemetry off` opts out on the development machine.

## What works in this prototype

- **Regional Familiar map:** approximate radius checks for Biloxi, Kosciusko, Orange Grove, Gulfport, and Hattiesburg. A one-time browser or Android check rounds the fix to a roughly 2 km grid before matching, includes reported accuracy when rejecting ambiguous boundaries, and discards the location data afterward. Android requests approximate location only; a clearly labeled demo picker is available when location is off.
- **Local vibe parsing:** deterministic keyword rules for carnival, festival, opera, baseball, football, and hockey. It makes no network request.
- **Seven-day road pass:** signed Ed25519 JSON passes can be verified offline against a public key configured by the developer. A separate preview button starts a seven-day local timer for testing; it is explicitly **not** a real or verified ticket.
- **Separate identities:** the player's avatar is a resized local image; the Familiar has its own palette and mischief, warmth, and swamp sliders.
- **Local Familiar ballot:** suggestions and votes stay in this browser. The 100-vote marker means “ready for human review,” never an automatic Git push or server migration.
- **Local tone mirror:** sentence length, emoji, punctuation, and capitalization cues are calculated in memory. Raw text is not saved or sent to an AI service.
- **Mogwai hours:** the interface shifts between midnight and 5 a.m. using the device's local clock.

The generated Gyzmeaux artwork is bundled at `public/assets/gyzmeaux.png`. No external images, fonts, maps, scripts, or analytics load at runtime.

## Run it locally

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm test
npm run build
npm run dev
```

Vite binds to `127.0.0.1:5173` by default. It is intended for local development; do not expose the development server publicly.

## Android debug sideload

Requirements: Java 21, Android Studio or Android SDK command-line tools, and an Android SDK configured in `ANDROID_HOME` or `ANDROID_SDK_ROOT`. Android SDK licenses must be accepted on the build machine.

```bash
npm install
npx cap telemetry off # opt out of Capacitor CLI telemetry on this machine
npm run android:debug
```

The debug APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to a test device for sideloading. The committed Android wrapper disables OS backup, requests coarse location only, and omits the app's `INTERNET` permission. The Android operating system’s location provider may still use its own network-assisted services when the user explicitly requests a location check. Store/release signing and public distribution are outside this project’s scope. If the wrapper is missing, run `npm run android:add` once before building.

## Signed offline pass format

A pass is JSON containing a payload and a base64 Ed25519 signature over the canonical payload serialization:

```json
{
  "payload": {
    "version": 1,
    "regionId": "kosciusko",
    "issuedAt": 1800000000000,
    "expiresAt": 1800604800000,
    "nonce": "unique-issuer-generated-id"
  },
  "signature": "base64-ed25519-signature"
}
```

`expiresAt - issuedAt` must equal **604,800,000 ms**. The canonical signed payload uses the keys in this order: `expiresAt`, `issuedAt`, `nonce`, `regionId`, `version`. Configure the issuer's 32-byte raw Ed25519 public key as base64 in a local `.env.local` file:

```dotenv
VITE_TICKET_PUBLIC_KEY=your_base64_public_key
```

Only the public key belongs in the app. Keep the issuer's private signing key outside this repository and outside the client build. No production key or ticket issuer is included. The pass entry accepts signed JSON locally; it re-verifies the retained signature on restart. There is no Ticketmaster API or remote ticket lookup. This is not a DRM system: a device owner can change the local clock, clear app data, or copy an offline pass; this prototype does not provide online revocation or cross-device replay prevention.

## Data and privacy boundaries

- App settings, the resized avatar, the active pass, and the local ballot live in this browser/WebView's `localStorage`. Use **Forget everything on this device** in the footer to erase them; if the browser refuses deletion, the app warns that site data must be cleared in browser settings. Android backup is disabled.
- A requested location fix is rounded to a roughly 2 km grid before zone matching; its reported accuracy is included to avoid ambiguous boundaries. The app does not save coordinates, only the selected region. Android asks for approximate location only; the OS location provider may use platform services/network assistance.
- The Android app has no `INTERNET` permission. No app runtime API calls or user-data uploads are implemented.
- Tone text is transient component state and is not written into local storage.
- Browser storage is not encrypted. Do not use the tone panel for sensitive diary entries or put secrets in app data.
- This is a local prototype, not a secure vault or an authoritative geofence. The circle centers and radii are approximate demo data. Manual region selection is for preview/testing.
- Local votes cannot represent a countrywide poll. A real shared ballot would need a separately designed service and explicit authorization; this prototype deliberately does not create one.

## Checks

```bash
npm test
npm run typecheck
npm run build
```
