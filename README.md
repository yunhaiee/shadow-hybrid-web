# Shadow Hybrid

**Don't decide what runs on-device. Let it prove it.**

A web app for Chrome built on the Firebase AI Logic hybrid inference SDK. Every new kind of work runs on Gemini Nano in the browser *and* in the cloud at the same time. You pick the better answer blind. Once the on-device model wins enough, that kind of work moves on-device, and it keeps being spot-checked. Text that contains secrets never leaves the device.

Built for #BuildHybridAI 2026. Platform: **Web (Chrome)**.

## The problem

On-device models are fast, private and free, but nobody knows in advance which work they can handle. Teams either keep everything in the cloud (cost, latency, data exposure) or guess a split and get burned when the small model quietly gets something wrong. The right line depends on the kind of work, the model, and the person.

Shadow Hybrid doesn't draw that line by hand. The on-device model earns each kind of work with evidence.

## How it works

| Step | What happens | Firebase AI Logic mode |
|---|---|---|
| Shadow | A new kind of work runs on both models in parallel. The two answers are shown as A and B in random order. | `ONLY_ON_DEVICE` + `ONLY_IN_CLOUD` |
| Earn | After `earn_threshold` on-device wins (default 3) with at least a 2/3 win rate, that kind of work moves on-device. | — |
| Serve | Earned work runs on-device and falls back to the cloud only if the device can't run it. The app shows which one answered (`inferenceSource`). | `PREFER_ON_DEVICE` |
| Spot check | Every `spot_check_every` request (default 4) is shadowed again. A failed spot check, or one "I had to fix this", sends it back to shadow and clears its record. | `ONLY_ON_DEVICE` + `ONLY_IN_CLOUD` |
| Privacy guard | Passwords, API keys, tokens, private keys, card numbers, government IDs, emails and phone numbers are detected in the browser. That request runs on-device only. If there's no on-device model, it is blocked, never sent. | `ONLY_ON_DEVICE` |

The **hybrid map** shows, per kind of work, whether it's learning or on-device, the on-device win record, and median latency on each side, plus how many cloud calls were avoided and how many private requests stayed on the device.

## Firebase products used

- **Firebase AI Logic** (Gemini Developer API backend), hybrid inference with three modes: [`src/firebase.js`](src/firebase.js)
- **App Check** (required by AI Logic): reCAPTCHA Enterprise, or a registered debug token for judging
- **Remote Config**: `earn_threshold`, `spot_check_every`, `cloud_model` tune the policy without a redeploy
- **Authentication** (anonymous) + **Firestore**: each user's hybrid map is saved at `users/{uid}`; rules in [`firestore.rules`](firestore.rules)
- **Hosting**: [`firebase.json`](firebase.json)

## Run it

Requirements: Node 20+, Chrome 139+ on desktop.

1. Enable on-device Gemini Nano in Chrome: open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set **Enabled**, restart Chrome. In DevTools, `await LanguageModel.availability()` should return `available` or `downloadable`.
2. Set up Firebase (see [SETUP.md](SETUP.md)), then:

```sh
cp .env.example .env   # fill in your Firebase web config and App Check token
npm install
npm run dev            # http://localhost:5173
```

Deploy: `npm run deploy` (Firebase Hosting + Firestore rules).

## Files

- `src/firebase.js`: App Check, AI Logic models, Remote Config, anonymous Auth, Firestore
- `src/main.js`: routing (shadow, earned, spot check, private), blind vote, hybrid map
- `src/guard.js`: privacy guard rules
- `src/tasks.js`: the four kinds of work and synthetic samples

## Background

This is a web rebuild of a Python prototype ("Shadow Hybrid", early November 2026) that ran local Ollama models against a cloud model with automatic graders. Everything in this repository (the Firebase AI Logic integration, the browser privacy guard, blind voting, spot checks, Remote Config policy and Firestore storage) was built during the competition.

## Limits

- Samples are synthetic. Win/loss comes from the user's own blind votes, not an automatic grader.
- The privacy guard is pattern-based. It catches formatted secrets, not every piece of identifying context.
- Chrome's on-device model is single-turn and text-only here.

## License

Apache 2.0. See [LICENSE](LICENSE).
