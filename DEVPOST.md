# Devpost submission text (paste each section)

**Project name:** Shadow Hybrid

**Tagline (elevator pitch):** Don't decide what runs on-device. Let the on-device model prove it, one kind of work at a time.

**Platform:** Web (Chrome)

---

## Inspiration
On-device models are fast, private and free, but every team that tries them hits the same wall: nobody knows in advance which work a small model can really handle. So most apps keep everything in the cloud, or hard-code a split and get burned when the small model quietly gets something wrong. The right line differs by task, by model and by person. We wanted the line to be drawn by evidence, not by guessing.

## What it does
Shadow Hybrid is a Chrome web app for everyday office work: summarizing meeting notes, extracting invoice fields, routing requests and drafting replies.

- **Shadow:** a new kind of work runs on Gemini Nano in the browser and in the cloud at the same time. You see two answers, A and B, in random order, and pick the better one without knowing which is which.
- **Earn:** once the on-device answer wins enough times (3 by default, with at least a 2/3 win rate), that kind of work moves on-device.
- **Serve:** earned work runs on-device and falls back to the cloud only if the device can't run it. The app shows which side actually answered.
- **Spot check:** every 4th request of earned work is shadowed again. A failed spot check, or one "I had to fix this", sends it back to shadow and clears its record.
- **Privacy guard:** passwords, API keys, tokens, card numbers, government IDs, emails and phone numbers are detected in the browser before anything is sent. That request runs on-device only, and if there is no on-device model it is blocked, never sent.
- **Hybrid map:** a live table of every kind of work: learning or on-device, the on-device win record, median latency on each side, cloud calls avoided and private requests kept on the device.

## How we built it (how we used Firebase AI Logic)
One `firebase/ai` hybrid model per job, all on the Gemini Developer API backend:
- `InferenceMode.ONLY_ON_DEVICE` and `InferenceMode.ONLY_IN_CLOUD`, run in parallel, for blind shadow comparisons and spot checks.
- `InferenceMode.PREFER_ON_DEVICE` for work that has earned it, reading `response.inferenceSource` to show and count whether the device or the cloud answered.
- `ONLY_ON_DEVICE` alone for anything the privacy guard flags, so it can never fall back to the cloud.
- `initializeDeviceModel()` behind a "Prepare on-device model" button, with download progress.

Other Firebase products: **App Check** (required by AI Logic), **Remote Config** (`earn_threshold`, `spot_check_every`, `cloud_model`, so the policy can be tuned without a redeploy), **anonymous Authentication + Firestore** (each user's hybrid map at `users/{uid}`, locked by security rules), and **Firebase Hosting**.

Plain JavaScript and Vite, no framework. Built with Claude Code.

## Challenges we ran into
- Making the comparison fair: answers are shuffled and labels appear only after the vote, so the user isn't biased toward "the cloud must be better."
- Deciding what "earned" means. A raw win count is too easy to game with one lucky streak, so we require a win rate too, and earned work never becomes permanent: spot checks keep testing it.
- Making privacy a hard rule, not a preference. Flagged text uses `ONLY_ON_DEVICE`, never `PREFER_ON_DEVICE`, so the SDK cannot fall back to the cloud with it.

## Accomplishments that we're proud of
- The same SDK call path covers all three behaviors (compare, serve, protect) just by choosing the inference mode.
- The hybrid map turns "should this run on-device?" from an opinion into a record anyone on the team can read.

## What we learned
Hybrid isn't one switch. The interesting question isn't "is there an on-device model?" but "has the on-device model earned *this* task?" The Firebase hybrid modes map cleanly onto that: compare with the two ONLY modes, serve with PREFER, protect with ONLY_ON_DEVICE.

## What's next for Shadow Hybrid
- Automatic checks per kind of work (JSON schema checks for extraction, exact-date checks for replies) so votes aren't the only signal.
- A shared team map in Firestore, so one person's evidence helps the whole team.
- Android and iOS clients on the same Firebase AI Logic SDK, with per-device records.

## Existing app note
This is a web rebuild of a Python prototype from early November 2026 that compared local Ollama models with a cloud model using automatic graders. Everything in this repository (the Firebase AI Logic hybrid integration, browser privacy guard, blind voting, spot checks, Remote Config policy, Firestore storage and the web UI) was built during the submission period.

## Built with
firebase-ai-logic, gemini-nano, gemini, chrome-prompt-api, firebase-app-check, firebase-remote-config, firebase-authentication, cloud-firestore, firebase-hosting, javascript, vite

## Links
- Repo: https://github.com/yunhaiee/shadow-hybrid-web
- Live demo: https://shadow-hybrid.web.app
- Video: https://youtu.be/<id>
