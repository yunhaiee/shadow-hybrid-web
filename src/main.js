import "./style.css";
import { KINDS, SENSITIVE_SAMPLE } from "./tasks.js";
import { scan } from "./guard.js";
import * as fb from "./firebase.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
const fmtMs = (ms) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

let settings = { ...fb.DEFAULTS, source: "defaults" };
let state = freshState();
let currentKind = KINDS[0].id;
let busy = false;
let deviceReady = "unavailable";

function freshState() {
  const kinds = {};
  for (const k of KINDS) kinds[k.id] = { status: "learning", wins: 0, trials: 0, deviceMs: [], cloudMs: [], sinceSpot: 0 };
  return { kinds, avoided: 0, kept: 0, log: [] };
}

function log(text) {
  const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  state.log.unshift({ t, text });
  state.log = state.log.slice(0, 60);
}

const persist = () => fb.saveState(state);

// ---------- Routing ----------
function routeFor(kindId, text) {
  if (scan(text).length) return "private";
  const k = state.kinds[kindId];
  if (k.status === "learning") return "shadow";
  if (k.sinceSpot + 1 >= settings.spot_check_every) return "spot";
  return "earned";
}

const ROUTE_TEXT = {
  private: "On-device only. This text has private details, so it never goes to the cloud.",
  shadow: "Shadow. Both models answer. You pick the better one without knowing which is which.",
  spot: "Spot check. This kind of work runs on-device now, but this one is compared again.",
  earned: "On-device. This kind of work earned it. Falls back to the cloud only if the device can't run it.",
};

// ---------- Rendering ----------
function renderKinds() {
  $("#kinds").innerHTML = KINDS.map(
    (k) => `<button class="tab ${k.id === currentKind ? "on" : ""}" data-kind="${k.id}">${esc(k.label)}</button>`
  ).join("");
  const kind = KINDS.find((k) => k.id === currentKind);
  $("#samples").innerHTML =
    kind.samples.map((_, i) => `<button class="link" data-sample="${i}">Sample ${i + 1}</button>`).join("") +
    `<button class="link warn" data-sample="sensitive">Sample with secrets</button>`;
  $("#instruction").textContent = kind.instruction;
}

function renderGuard() {
  const text = $("#input").value;
  const hits = scan(text);
  const route = routeFor(currentKind, text);
  $("#route").innerHTML = `<span class="eyebrow">Route</span> ${esc(ROUTE_TEXT[route])}`;
  $("#route").className = `route route-${route}`;
  if (!hits.length) {
    $("#guard").innerHTML = "";
    return;
  }
  const labels = [...new Set(hits.map((h) => h.label))];
  let html = "", pos = 0;
  for (const h of hits) {
    html += esc(text.slice(pos, h.start)) + `<mark title="${esc(h.label)}">${esc(h.text)}</mark>`;
    pos = h.end;
  }
  html += esc(text.slice(pos));
  $("#guard").innerHTML = `<p class="eyebrow">Privacy guard · found ${esc(labels.join(", "))}</p><pre class="masked">${html}</pre>`;
}

function renderMap() {
  const rows = KINDS.map((k) => {
    const s = state.kinds[k.id];
    const status = s.status === "earned" ? `<span class="pill device">On-device</span>` : `<span class="pill learn">Learning</span>`;
    const rate = s.trials ? `${s.wins}/${s.trials}` : "—";
    return `<tr>
      <td>${esc(k.label)}</td><td>${status}</td><td class="num">${rate}</td>
      <td class="num">${fmtMs(median(s.deviceMs))}</td><td class="num">${fmtMs(median(s.cloudMs))}</td></tr>`;
  }).join("");
  $("#map tbody").innerHTML = rows;
  $("#stats").innerHTML = `
    <div><span class="big">${state.avoided}</span><span class="eyebrow">Cloud calls avoided</span></div>
    <div><span class="big">${state.kept}</span><span class="eyebrow">Private requests kept on-device</span></div>
    <div><span class="big">${settings.earn_threshold}</span><span class="eyebrow">Wins to move on-device</span></div>`;
  $("#log").innerHTML = state.log.map((l) => `<li><span class="t">${l.t}</span>${esc(l.text)}</li>`).join("") || `<li class="muted">Nothing yet.</li>`;
}

function renderDevice() {
  const msg = {
    available: "Gemini Nano is ready in this browser.",
    downloadable: "Gemini Nano can be downloaded. Press Prepare.",
    downloading: "Gemini Nano is downloading.",
    unavailable: "No on-device model in this browser. Everything will fall back to the cloud, and private text will be blocked.",
  }[deviceReady] || deviceReady;
  $("#device").innerHTML = `<span class="dot ${deviceReady === "available" ? "ok" : "no"}"></span>${esc(msg)}`;
  $("#prepare").hidden = deviceReady === "available" || deviceReady === "unavailable";
}

const renderAll = () => { renderKinds(); renderGuard(); renderMap(); renderDevice(); };

// ---------- Running ----------
const promptFor = (kind, text) => `${kind.instruction}\n\n---\n${text}`;

async function onRun() {
  if (busy) return;
  const text = $("#input").value.trim();
  if (!text) return;
  const kind = KINDS.find((k) => k.id === currentKind);
  const route = routeFor(kind.id, text);
  busy = true;
  $("#run").disabled = true;
  $("#answer").innerHTML = `<p class="muted">Running ${route === "shadow" || route === "spot" ? "on-device and in the cloud" : "on-device"}…</p>`;
  try {
    if (route === "private") await runPrivate(kind, text);
    else if (route === "earned") await runEarned(kind, text);
    else await runShadow(kind, text, route === "spot");
  } catch (e) {
    console.error(e);
    $("#answer").innerHTML = `<p class="error">${esc(e.message || e)}</p>`;
  } finally {
    busy = false;
    $("#run").disabled = false;
    renderGuard();
    renderMap();
    persist();
  }
}

async function runPrivate(kind, text) {
  try {
    const r = await fb.run(fb.models.device, promptFor(kind, text));
    state.kept++;
    state.avoided++;
    state.kinds[kind.id].deviceMs.push(r.ms);
    log(`${kind.label}: private details found, answered on-device in ${fmtMs(r.ms)}. Nothing was sent to the cloud.`);
    $("#answer").innerHTML = answerCard("On-device", r, "device");
  } catch (e) {
    log(`${kind.label}: private details found and no on-device model was available. Blocked. Nothing was sent.`);
    $("#answer").innerHTML = `<p class="error">Blocked. This text has private details and the on-device model isn't available here, so it was not sent anywhere.</p>`;
  }
}

async function runEarned(kind, text) {
  const s = state.kinds[kind.id];
  const r = await fb.run(fb.models.prefer, promptFor(kind, text));
  s.sinceSpot++;
  const onDevice = r.source !== "in_cloud";
  if (onDevice) { state.avoided++; s.deviceMs.push(r.ms); } else s.cloudMs.push(r.ms);
  log(`${kind.label}: served ${onDevice ? "on-device" : "from the cloud (device unavailable)"} in ${fmtMs(r.ms)}.`);
  $("#answer").innerHTML =
    answerCard(onDevice ? "On-device" : "Cloud fallback", r, onDevice ? "device" : "cloud") +
    `<div class="actions"><span class="eyebrow">Was it right?</span>
      <button class="btn ghost" data-feedback="ok">Looks right</button>
      <button class="btn ghost" data-feedback="fix">I had to fix this</button></div>`;
}

async function runShadow(kind, text, isSpot) {
  const s = state.kinds[kind.id];
  const prompt = promptFor(kind, text);
  const [dev, cloud] = await Promise.allSettled([fb.run(fb.models.device, prompt), fb.run(fb.models.cloud, prompt)]);
  if (cloud.status === "fulfilled") s.cloudMs.push(cloud.value.ms);
  if (dev.status === "rejected") {
    if (cloud.status === "rejected") throw cloud.reason;
    log(`${kind.label}: on-device model unavailable, answered from the cloud. Not counted.`);
    $("#answer").innerHTML = answerCard("Cloud", cloud.value, "cloud") + `<p class="muted">On-device model unavailable, so this doesn't count toward moving on-device.</p>`;
    return;
  }
  s.deviceMs.push(dev.value.ms);
  if (cloud.status === "rejected") {
    log(`${kind.label}: cloud failed, answered on-device. Not counted.`);
    $("#answer").innerHTML = answerCard("On-device", dev.value, "device") + `<p class="muted">Cloud call failed, so there was nothing to compare.</p>`;
    return;
  }
  // Blind comparison: randomize which side is A.
  const deviceIsA = Math.random() < 0.5;
  const A = deviceIsA ? dev.value : cloud.value;
  const B = deviceIsA ? cloud.value : dev.value;
  pending = { kind, deviceIsA, dev: dev.value, cloud: cloud.value, isSpot };
  $("#answer").innerHTML = `
    <p class="eyebrow">${isSpot ? "Spot check" : "Shadow"} · which answer is better? Labels show after you pick.</p>
    <div class="pair">
      <div class="card" id="cardA"><p class="eyebrow">Answer A <span class="reveal"></span></p><pre>${esc(A.text)}</pre></div>
      <div class="card" id="cardB"><p class="eyebrow">Answer B <span class="reveal"></span></p><pre>${esc(B.text)}</pre></div>
    </div>
    <div class="actions" id="vote">
      <button class="btn" data-vote="A">A is better</button>
      <button class="btn" data-vote="B">B is better</button>
      <button class="btn ghost" data-vote="both">Both are fine</button>
      <button class="btn ghost" data-vote="neither">Neither</button>
    </div>`;
}

let pending = null;

function onVote(vote) {
  if (!pending) return;
  const { kind, deviceIsA, dev, cloud, isSpot } = pending;
  pending = null;
  const s = state.kinds[kind.id];
  const deviceWon = vote === "both" || (vote === "A" && deviceIsA) || (vote === "B" && !deviceIsA);
  s.trials++;
  if (deviceWon) s.wins++;

  const tag = (isDev, r) => `· ${isDev ? "on-device" : "cloud"} · ${fmtMs(r.ms)}`;
  $("#cardA .reveal").textContent = tag(deviceIsA, deviceIsA ? dev : cloud);
  $("#cardB .reveal").textContent = tag(!deviceIsA, deviceIsA ? cloud : dev);
  $(deviceIsA ? "#cardA" : "#cardB").classList.add("is-device");
  $("#vote").innerHTML = `<span class="muted">${deviceWon ? "The on-device answer was good enough." : "The cloud answer was better."}</span>`;

  if (isSpot) {
    s.sinceSpot = 0;
    if (deviceWon) log(`${kind.label}: spot check passed. Stays on-device.`);
    else demote(kind, "failed a spot check");
  } else {
    log(`${kind.label}: on-device ${deviceWon ? "won" : "lost"} (${s.wins}/${s.trials}).`);
    const rate = s.wins / s.trials;
    if (s.wins >= settings.earn_threshold && rate >= 2 / 3) {
      s.status = "earned";
      s.sinceSpot = 0;
      log(`${kind.label}: moved on-device after ${s.wins} wins in ${s.trials} tries.`);
      $("#vote").innerHTML += ` <strong class="accent">This kind of work now runs on-device.</strong>`;
    }
  }
  renderGuard();
  renderMap();
  persist();
}

function demote(kind, why) {
  const s = state.kinds[kind.id];
  s.status = "learning";
  s.wins = 0;
  s.trials = 0;
  s.sinceSpot = 0;
  log(`${kind.label}: ${why}. Moved back to shadow and its record was cleared.`);
}

function onFeedback(kindOk) {
  const kind = KINDS.find((k) => k.id === currentKind);
  if (kindOk) log(`${kind.label}: on-device answer confirmed.`);
  else demote(kind, "an answer needed fixing");
  $("#answer .actions").innerHTML = `<span class="muted">${kindOk ? "Noted." : "Moved back to shadow."}</span>`;
  renderGuard();
  renderMap();
  persist();
}

// ---------- Events ----------
document.addEventListener("click", async (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.kind) { currentKind = t.dataset.kind; pending = null; $("#input").value = ""; $("#answer").innerHTML = ""; renderAll(); }
  else if (t.dataset.sample) {
    const kind = KINDS.find((k) => k.id === currentKind);
    $("#input").value = t.dataset.sample === "sensitive" ? SENSITIVE_SAMPLE : kind.samples[+t.dataset.sample];
    renderGuard();
  } else if (t.dataset.vote) onVote(t.dataset.vote);
  else if (t.dataset.feedback) onFeedback(t.dataset.feedback === "ok");
  else if (t.id === "run") onRun();
  else if (t.id === "reset") {
    if (!confirm("Clear every record and start learning again?")) return;
    state = freshState(); log("Records cleared."); renderAll(); persist(); $("#answer").innerHTML = "";
  } else if (t.id === "prepare") {
    t.disabled = true;
    try {
      await fb.prepareDevice((p) => ($("#device").textContent = `Downloading Gemini Nano… ${Math.round(p * 100)}%`));
    } catch (err) { console.warn(err); }
    deviceReady = await fb.deviceAvailability();
    t.disabled = false;
    renderDevice();
  }
});
$("#input").addEventListener("input", renderGuard);
$("#input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onRun(); });

function answerCard(label, r, cls) {
  return `<div class="card single ${cls === "device" ? "is-device" : ""}"><p class="eyebrow">${esc(label)} · ${fmtMs(r.ms)}</p><pre>${esc(r.text)}</pre></div>`;
}

// ---------- Boot ----------
(async () => {
  renderAll();
  try {
    settings = await fb.init();
    const saved = await fb.loadState();
    if (saved?.kinds) {
      state = { ...freshState(), ...saved };
      for (const k of KINDS) state.kinds[k.id] = { ...freshState().kinds[k.id], ...(saved.kinds[k.id] || {}) };
    }
  } catch (e) {
    $("#answer").innerHTML = `<p class="error">${esc(e.message)}</p>`;
  }
  deviceReady = await fb.deviceAvailability();
  $("#meta").textContent = `Settings from ${settings.source} · records saved in ${fb.storageLabel()}`;
  renderAll();
})();
