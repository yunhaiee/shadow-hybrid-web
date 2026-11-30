// All Firebase wiring lives here: App Check, AI Logic (hybrid), Remote Config, Auth, Firestore.
import { initializeApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "firebase/app-check";
import { getAI, getGenerativeModel, GoogleAIBackend, InferenceMode } from "firebase/ai";
import { getRemoteConfig, fetchAndActivate, getValue } from "firebase/remote-config";
import { getAuth, signInAnonymously } from "firebase/auth";
import { getFirestore, doc, getDoc, setDoc } from "firebase/firestore";

const env = import.meta.env;
export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
export const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);

export const DEFAULTS = {
  earn_threshold: 3, // on-device wins needed before a kind of work moves on-device
  spot_check_every: 4, // after it moves, every Nth request is shadowed again
  cloud_model: "", // empty = SDK default cloud model
};

let app, ai, db, uid;
export const models = {};

export async function init() {
  if (!configured) throw new Error("Firebase config missing. Copy .env.example to .env and fill it in.");
  app = initializeApp(firebaseConfig);

  // App Check is required by Firebase AI Logic. Use reCAPTCHA Enterprise when a site key is set,
  // otherwise a registered debug token (accepted for hackathon judging).
  if (env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY) {
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } else {
    self.FIREBASE_APPCHECK_DEBUG_TOKEN = env.VITE_APPCHECK_DEBUG_TOKEN || true;
    initializeAppCheck(app, {
      provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY || "debug-only"),
      isTokenAutoRefreshEnabled: true,
    });
  }

  const settings = await loadRemoteConfig();
  buildModels(settings.cloud_model);

  try {
    const cred = await signInAnonymously(getAuth(app));
    uid = cred.user.uid;
    db = getFirestore(app);
  } catch (e) {
    console.warn("Anonymous auth / Firestore unavailable, saving in this browser only.", e);
  }
  return settings;
}

async function loadRemoteConfig() {
  const settings = { ...DEFAULTS };
  try {
    const rc = getRemoteConfig(app);
    rc.settings.minimumFetchIntervalMillis = 60_000;
    rc.defaultConfig = { ...DEFAULTS };
    await fetchAndActivate(rc);
    settings.earn_threshold = Math.max(1, getValue(rc, "earn_threshold").asNumber() || DEFAULTS.earn_threshold);
    settings.spot_check_every = Math.max(2, getValue(rc, "spot_check_every").asNumber() || DEFAULTS.spot_check_every);
    settings.cloud_model = getValue(rc, "cloud_model").asString() || "";
    settings.source = "Remote Config";
  } catch (e) {
    console.warn("Remote Config unavailable, using defaults.", e);
    settings.source = "defaults";
  }
  return settings;
}

function buildModels(cloudModel) {
  ai = getAI(app, { backend: new GoogleAIBackend() });
  const hybrid = (mode) => {
    const params = { mode };
    if (cloudModel) params.inCloudParams = { model: cloudModel };
    return getGenerativeModel(ai, params);
  };
  models.device = hybrid(InferenceMode.ONLY_ON_DEVICE); // shadow: the on-device side
  models.cloud = hybrid(InferenceMode.ONLY_IN_CLOUD); // shadow: the cloud side
  models.prefer = hybrid(InferenceMode.PREFER_ON_DEVICE); // earned work: on-device, falls back to cloud
}

/** Run one prompt on a model. Returns {text, ms, source}. */
export async function run(model, prompt) {
  const t0 = performance.now();
  const result = await model.generateContent(prompt);
  const ms = Math.round(performance.now() - t0);
  return { text: result.response.text(), ms, source: result.response.inferenceSource || null };
}

/** Chrome Prompt API availability: "available" | "downloadable" | "downloading" | "unavailable". */
export async function deviceAvailability() {
  if (!("LanguageModel" in self)) return "unavailable";
  try {
    return await self.LanguageModel.availability();
  } catch {
    return "unavailable";
  }
}

export async function prepareDevice(onProgress) {
  await models.device.initializeDeviceModel(onProgress);
  await models.prefer.initializeDeviceModel();
}

// ---- Storage: Firestore per anonymous user, with a localStorage copy as fallback ----
const LS_KEY = "shadow-hybrid-web:v1";

export async function loadState() {
  let state = null;
  if (db && uid) {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) state = snap.data().state;
    } catch (e) {
      console.warn("Firestore read failed", e);
    }
  }
  if (!state) {
    try { state = JSON.parse(localStorage.getItem(LS_KEY)); } catch { state = null; }
  }
  return state;
}

export async function saveState(state) {
  localStorage.setItem(LS_KEY, JSON.stringify(state));
  if (db && uid) {
    try {
      await setDoc(doc(db, "users", uid), { state, updatedAt: Date.now() });
    } catch (e) {
      console.warn("Firestore write failed", e);
    }
  }
}

export const storageLabel = () => (db && uid ? "Firestore" : "this browser");
