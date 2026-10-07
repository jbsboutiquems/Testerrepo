# Security Policy

## Supported versions

This repository is an unreleased local prototype. The current `main` branch is the only maintained development line; no release or Android store build is supported.

| Version | Supported |
| --- | --- |
| Current `main` | Yes |
| Older snapshots | No |

## Reporting a vulnerability

Please report suspected vulnerabilities privately using GitHub's **Report a vulnerability** action on this repository, if available. Include the affected commit, a concise reproduction, and the impact. Do not put sensitive personal data, private journal text, credentials, or signing keys in an issue or report.

There is no guaranteed response-time commitment while this project is a local prototype. If private vulnerability reporting is unavailable, contact the repository owner privately through GitHub rather than publishing exploit details.

## Project-specific boundaries

- The shipped Android app has no `INTERNET` permission, server-side data store, analytics, account service, or external API integration. Capacitor CLI telemetry is build-tool behavior, separate from the app; opt out with `npx cap telemetry off`.
- Browser/WebView state is stored in local storage and is **not encrypted**. Local access to the device/browser profile can expose it. Android OS backup is disabled.
- Android requests approximate location only. Browser and Android fixes are rounded to a roughly 2 km grid before nearest-zone matching, and reported accuracy is used to reject ambiguous boundaries. The app stores the selected region, not coordinates. The OS-owned location provider may use platform services or network assistance when explicitly requested.
- The “Forget everything” control resets in-memory state and attempts to remove the app’s local key. If browser storage refuses removal, the app warns that site data must also be cleared in browser settings; browser local storage is not encrypted.
- The client verifies offline event-pass signatures with a public key and re-verifies a stored signature before reactivating it. Never add a private signing key, signing seed, or real ticket-holder information to this repository or client build.
- Offline expiration depends on the device clock and local storage, which the device owner can alter. There is no online revocation or cross-device replay prevention; the pass prototype is not a DRM or payment-security system.
- The included seven-day preview pass is intentionally not a security credential.
