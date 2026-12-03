# NexoraMeet — Android app (Phase 7)

The mobile client for NexoraMeet. It talks to the **same** Express/Socket.IO
server as the web panel — no separate backend, no provider keys on the phone.

- **Stack:** Expo SDK 52, React Native 0.76, React Navigation (bottom tabs +
  native stack), Socket.IO client, Expo Secure Store for the Owner token.
- **JavaScript only**, like the rest of the project.
- **Design:** same palette as the web panel — background `#080B0A`, panel
  `#0D110F`, surface `#141916`, hairline borders, one emerald accent
  `#00E58B`, mono tabular figures, status dots.

## Screens

| Screen | What it does |
| --- | --- |
| Login | Owner email/password sign-in (`/api/auth/login`). If no Owner exists yet, it says so — first-run setup happens on the web panel only. |
| Dashboard | The web dashboard's figures from `/api/stats` (agents, meetings, tasks, approvals, memories, tokens, cost), recent activity, build progress. |
| Members | Agent list + read-only profile detail (identity, duties, permissions, usage). Editing stays on the web panel. |
| Meetings | List, create (mode, objective, participants, round/response/duration/token/concurrency limits), and the live room: participants, real-time timeline over Socket.IO (5 s poll fallback), Owner composer, directed-mode responder picks, Start/Pause/Resume/End, final report. **Listen mode** reads new agent messages aloud (Phase 8, see Voice below), with a per-message Play button and a Speaking indicator. |
| Tasks | Status-filtered list, pending-approvals queue with Approve/Reject, task detail with assignments and their reports, execution history, Run/Retry, Cancel, Verify & approve. New tasks are created on the web panel. |
| Settings | Owner and organization info, server URL, Emergency Stop toggle (same endpoints as web Settings), sign out. |

There is deliberately **no notifications screen** — the server has no
notifications endpoint.

## Voice (Phase 8)

Voice is an optional layer, never a dependency of the meeting engine, and
uses only platform built-ins — no paid voice APIs, no extra keys.

- **Agent text-to-speech works in Expo Go** via `expo-speech`. In a meeting
  room, **Listen** reads new agent messages aloud in order; each agent
  speaks with the **rate and pitch** from its `voice_config` (set per agent
  on the web panel, in AI Members). Agents whose voice is disabled stay
  silent. **Stop voice** (or leaving the room) halts playback, and a
  **Speaking** indicator shows on the participant being read. Any agent
  message also has a **Play** button to hear just that message.
- **Voice selection limit:** an agent's `voiceURI` is a *Web Speech* voice
  identifier from the browser where it was picked. Android's speech engine
  has no matching voice, so on mobile only rate and pitch carry over — the
  device's own default voice does the talking.
- **Owner voice input (speech-to-text) is not available in Expo Go.** Expo
  Go ships no speech-recognition module, and this app does not fake one.
  Dictation works today on the **web panel** (Chrome's built-in
  SpeechRecognition, in the meeting composer). Real on-device STT would
  need a development build with a native recognition module (e.g.
  `expo dev client` + a speech-recognition library), and real-time voice
  sessions remain an optional future step, exactly as the spec frames them.

## Run it on your phone

You need Node 18+ on this computer and the **Expo Go** app on the phone
(Play Store → "Expo Go"). Phone and computer must be on the same Wi-Fi.

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code shown in the terminal with Expo Go (Android) and the app
opens. The app talks to the production server by default, so sign in with
the same Owner email/password as the web panel.

> The production server runs on a free tier and sleeps when idle — the first
> request after a while can take up to a minute. The app says so where it
> matters; just retry if a load times out.

## API base URL

The base URL is one constant, `API_URL` in `src/api.js`, defaulting to:

```
https://nexora-server-z4ka.onrender.com
```

To develop against a local server, change it to your computer's LAN address,
e.g. `http://192.168.1.10:4000` (`localhost` on the phone is the phone
itself). The token is stored with Expo Secure Store under the key
`nexora_token`, mirroring the web client's localStorage key.

## Build a standalone APK later (EAS)

These are commands only — run them when you are ready to ship a real build
(an Expo account is required for EAS cloud builds):

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --platform android --profile preview   # installable APK
eas build --platform android                     # store build (AAB) with the default profile
```

A local, account-free alternative for a debug APK:

```bash
npx expo prebuild --platform android
cd android && ./gradlew assembleRelease
```

## Verify the bundle

```bash
npx expo export --platform android
```

A clean export to `dist/` proves every screen compiles and bundles.
