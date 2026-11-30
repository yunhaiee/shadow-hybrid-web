# Setup (about 10 minutes)

## 1. Firebase project
1. https://console.firebase.google.com → **Add project** (any name, Analytics off is fine).
2. **Build → AI Logic → Get started** → choose **Gemini Developer API** → enable.
3. **Project settings → General → Your apps → Web (</>)** → register app (check "Also set up Firebase Hosting"). Copy the config values into `.env` (see `.env.example`).

## 2. App Check (required by AI Logic)
1. Run `npm run dev`, open http://localhost:5173 in Chrome, open DevTools console.
2. Copy the line `App Check debug token: xxxxxxxx-...`.
3. Console → **Security → App Check → Apps** → your web app → ⋮ → **Manage debug tokens** → add that token.
4. Put the same token in `.env` as `VITE_APPCHECK_DEBUG_TOKEN` so the hosted build uses it too. (Debug tokens are accepted for judging. Don't commit `.env`.)
5. For the hosted site, App Check also needs a provider registered: **App Check → Apps → Register → reCAPTCHA Enterprise**. If you set this up, put the site key in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY` and leave the debug token empty.

## 3. Auth + Firestore
1. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable**.
2. **Build → Firestore Database → Create database** (production mode, any region). Rules are deployed from `firestore.rules`.

## 4. Remote Config (optional, defaults work)
**Run → Remote Config** → add parameters and publish:
- `earn_threshold` = `3` (number)
- `spot_check_every` = `4` (number)
- `cloud_model` = empty (string; empty uses the SDK default)

## 5. Deploy
```sh
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use --add      # pick your project
npm run deploy
```
The hosted URL is printed at the end (`https://<project>.web.app`).

## 6. Chrome on-device model
`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → Enabled → restart. In the app, press **Prepare on-device model** if shown and wait for the download.
