import "./style.css";
import { KINDS, SENSITIVE_SAMPLE } from "./tasks.js";
import { scan } from "./guard.js";
import * as fb from "./firebase.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
const fmtMs = (ms) => (ms == null ? "—" : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const kindOf = (id) => KINDS.find((k) => k.id === id);

let settings = { ...fb.DEFAULTS, source: "defaults" };
let state = freshState();
let currentKind = KINDS[0].id;
let busy = false;
let deviceReady = "unavailable";
let pending = null;
let turn = null;
let flashKind = null;

function freshKind() {
  return { status: "learning", wins: 0, trials: 0, history: [], deviceMs: [], cloudMs: [], sinceSpot: 0 };
}
function freshState() {
  const kinds = {};
  for (const k of KINDS) kinds[k.id] = freshKind();
  return { kinds, avoided: 0, kept: 0, log: [] };
}

function log(text) {
  const t = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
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

const ROUTE = {
  private: `<span class="state blocked">Device only</span>`,
  shadow: `<span class="state testing">Shadow</span>`,
  spot: `<span class="state testing">Spot check</span>`,
  earned: `<span class="state box">On-device</span>`,
};

// ---------- Rendering ----------
function renderKinds() {
  $("#kinds").innerHTML = KINDS.map(
    (k) => `<button class="${k.id === currentKind ? "on" : ""}" data-kind="${k.id}">${esc(k.label)}</button>`
  ).join("");
  const kind = kindOf(currentKind);
  $("#samples").innerHTML =
    kind.samples.map((s, i) => `<button class="try" data-sample="${i}">${esc(preview(s))}</button>`).join("") +
    `<button class="try secret" data-sample="sensitive">With secrets</button>`;
}

function preview(s) {
  const first = s.split("\n").find((l) => l.trim()) || s;
  return first.length > 42 ? first.slice(0, 40).trim() + "…" : first;
}

function renderGuard() {
  const text = $("#input").value;
  const hits = scan(text);
  $("#route").innerHTML = ROUTE[routeFor(currentKind, text)];
  if (!hits.length) {
    $("#guard").innerHTML = "";
    return;
  }
  const labels = [...new Set(hits.map((h) => h.label.toLowerCase()))];
  let html = "", pos = 0;
  for (const h of hits) {
    html += esc(text.slice(pos, h.start)) + `<mark title="${esc(h.label)}">${esc(h.text)}</mark>`;
    pos = h.end;
  }
  html += esc(text.slice(pos));
  $("#guard").innerHTML = `<p class="eyebrow">${esc(labels.join(" · "))}</p><div class="masked">${html}</div>`;
}

function renderMap() {
  $("#map tbody").innerHTML = KINDS.map((k) => {
    const s = state.kinds[k.id];
    const pill = s.status === "earned" ? `<span class="state box">On-device</span>` : `<span class="state testing">Shadow</span>`;
    const dots = s.history.slice(-10).map((w) => `<span class="dot ${w ? "pass" : ""}"></span>`).join("");
    const votes = s.trials ? `<span class="dots">${dots}</span><span class="count">${s.wins}/${s.trials}</span>` : `<span class="count">—</span>`;
    return `<tr class="${flashKind === k.id ? "flash" : ""}">
      <td>${esc(k.label)}</td><td>${pill}</td><td>${votes}</td>
      <td class="right">${fmtMs(median(s.deviceMs))}</td><td class="right">${fmtMs(median(s.cloudMs))}</td></tr>`;
  }).join("");
  flashKind = null;
  $("#stats").innerHTML = `
    <div><b>${state.avoided}</b><span>cloud calls avoided</span></div>
    <div><b>${state.kept}</b><span>secrets kept local</span></div>
    <div><b>${KINDS.filter((k) => state.kinds[k.id].status === "earned").length}/${KINDS.length}</b><span>on-device</span></div>`;
  $("#threshold").textContent = `${settings.earn_threshold} wins to move`;
  $("#log").innerHTML = state.log.map((l) => `<li><span class="t">${l.t}</span><span>${esc(l.text)}</span></li>`).join("") || `<li class="muted">—</li>`;
}

function renderDevice() {
  const msg = {
    available: "Gemini Nano ready",
    downloadable: "Gemini Nano",
    downloading: "Gemini Nano downloading",
    unavailable: "No on-device model",
  }[deviceReady] || deviceReady;
  $("#device").innerHTML = `<span class="dot ${deviceReady === "available" ? "pass" : ""}"></span>${esc(msg)}`;
  $("#prepare").hidden = deviceReady === "available" || deviceReady === "unavailable";
}

const renderAll = () => { renderKinds(); renderGuard(); renderMap(); renderDevice(); };

function newTurn(text) {
  const lines = text.split("\n");
  const short = lines.slice(0, 3).join("\n") + (lines.length > 3 ? "\n…" : "");
  $("#answer").querySelectorAll("[id]").forEach((el) => el.removeAttribute("id"));
  $("#answer").querySelectorAll(".choices button").forEach((el) => el.remove());
  $("#hello").hidden = true;
  turn = document.createElement("div");
  turn.className = "turn";
  turn.innerHTML = `<div class="ask"><div class="bubble">${esc(short)}</div></div><div class="out"></div>`;
  $("#answer").append(turn);
}

function show(html) {
  if (turn) turn.querySelector(".out").innerHTML = html;
  else $("#answer").innerHTML = html;
  const t = $("#thread");
  t.scrollTop = t.scrollHeight;
}

function single(label, r, pillClass) {
  return `<div class="single"><p class="eyebrow"><span class="state ${pillClass}">${esc(label)}</span>${fmtMs(r.ms)}</p><div class="reply">${esc(r.text)}</div></div>`;
}

// ---------- Running ----------
const promptFor = (kind, text) => `${kind.instruction}\n\n---\n${text}`;

async function onRun() {
  if (busy) return;
  const text = $("#input").value.trim();
  if (!text) return;
  const kind = kindOf(currentKind);
  const route = routeFor(kind.id, text);
  busy = true;
  pending = null;
  $("#run").disabled = true;
  newTurn(text);
  $("#input").value = "";
  show(`<div class="thinking"><span></span><span></span><span></span></div>`);
  try {
    if (route === "private") await runPrivate(kind, text);
    else if (route === "earned") await runEarned(kind, text);
    else await runShadow(kind, text, route === "spot");
  } catch (e) {
    console.error(e);
    show(`<p class="error">${esc(e.message || e)}</p>`);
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
    log(`${kind.label} · secrets kept on-device · ${fmtMs(r.ms)}`);
    show(single("On-device", r, "box"));
  } catch (e) {
    log(`${kind.label} · secrets, no on-device model · blocked`);
    show(`<p><span class="state blocked">Blocked</span> <span class="small">not sent</span></p>`);
  }
}

async function runEarned(kind, text) {
  const s = state.kinds[kind.id];
  const r = await fb.run(fb.models.prefer, promptFor(kind, text));
  s.sinceSpot++;
  const onDevice = r.source !== "in_cloud";
  if (onDevice) { state.avoided++; s.deviceMs.push(r.ms); } else s.cloudMs.push(r.ms);
  log(`${kind.label} · ${onDevice ? "on-device" : "cloud fallback"} · ${fmtMs(r.ms)}`);
  show(
    single(onDevice ? "On-device" : "Cloud fallback", r, onDevice ? "box" : "cloud") +
      `<div class="choices" id="feedback"><button data-feedback="ok">Good</button><button data-feedback="fix">Needed a fix</button></div>`
  );
}

async function runShadow(kind, text, isSpot) {
  const s = state.kinds[kind.id];
  const prompt = promptFor(kind, text);
  const [dev, cloud] = await Promise.allSettled([fb.run(fb.models.device, prompt), fb.run(fb.models.cloud, prompt)]);
  if (cloud.status === "fulfilled") s.cloudMs.push(cloud.value.ms);
  if (dev.status === "rejected") {
    if (cloud.status === "rejected") throw cloud.reason;
    log(`${kind.label} · cloud only, no on-device model`);
    show(single("Cloud", cloud.value, "cloud"));
    return;
  }
  s.deviceMs.push(dev.value.ms);
  if (cloud.status === "rejected") {
    log(`${kind.label} · on-device only, cloud failed`);
    show(single("On-device", dev.value, "box"));
    return;
  }
  const deviceIsA = Math.random() < 0.5;
  const A = deviceIsA ? dev.value : cloud.value;
  const B = deviceIsA ? cloud.value : dev.value;
  pending = { kind, deviceIsA, dev: dev.value, cloud: cloud.value, isSpot };
  show(`
    <p class="eyebrow">${isSpot ? "Spot check" : "Which is better?"}</p>
    <div class="pair">
      <div id="cardA"><p class="eyebrow">A <span class="reveal"></span></p><div class="reply">${esc(A.text)}</div></div>
      <div id="cardB"><p class="eyebrow">B <span class="reveal"></span></p><div class="reply">${esc(B.text)}</div></div>
    </div>
    <div class="choices" id="vote">
      <button data-vote="A">A</button>
      <button data-vote="B">B</button>
      <button data-vote="both">Both fine</button>
      <button data-vote="neither">Neither</button>
    </div>`);
}

function onVote(vote) {
  if (!pending) return;
  const { kind, deviceIsA, dev, cloud, isSpot } = pending;
  pending = null;
  const s = state.kinds[kind.id];
  const deviceWon = vote === "both" || (vote === "A" && deviceIsA) || (vote === "B" && !deviceIsA);
  s.trials++;
  if (deviceWon) s.wins++;
  s.history.push(deviceWon);

  const tag = (isDev, r) => `<span class="state ${isDev ? "box" : "cloud"}">${isDev ? "On-device" : "Cloud"}</span>${fmtMs(r.ms)}`;
  $("#cardA .reveal").innerHTML = tag(deviceIsA, deviceIsA ? dev : cloud);
  $("#cardB .reveal").innerHTML = tag(!deviceIsA, deviceIsA ? cloud : dev);
  $(deviceIsA ? "#cardA" : "#cardB").classList.add("is-device");
  let note = deviceWon ? "On-device won" : "Cloud won";

  if (isSpot) {
    s.sinceSpot = 0;
    if (deviceWon) log(`${kind.label} · spot check passed`);
    else { demote(kind, "spot check failed"); note += " · back to shadow"; }
  } else {
    log(`${kind.label} · ${deviceWon ? "on-device won" : "cloud won"} · ${s.wins}/${s.trials}`);
    if (s.wins >= settings.earn_threshold && s.wins / s.trials >= 2 / 3) {
      s.status = "earned";
      s.sinceSpot = 0;
      flashKind = kind.id;
      log(`${kind.label} · moved on-device`);
      note += ` · <strong>now on-device</strong>`;
    }
  }
  $("#vote").innerHTML = `<span class="note">${note}</span>`;
  renderGuard();
  renderMap();
  persist();
}

function demote(kind, why) {
  state.kinds[kind.id] = { ...freshKind(), deviceMs: state.kinds[kind.id].deviceMs, cloudMs: state.kinds[kind.id].cloudMs };
  log(`${kind.label} · ${why} · back to shadow`);
}

function onFeedback(ok) {
  const kind = kindOf(currentKind);
  if (ok) log(`${kind.label} · confirmed`);
  else demote(kind, "needed a fix");
  $("#feedback").innerHTML = `<span class="note">${ok ? "Thanks" : "Back to shadow"}</span>`;
  renderGuard();
  renderMap();
  persist();
}

// ---------- Events ----------
document.addEventListener("click", async (e) => {
  const t = e.target.closest("button");
  if (!t) return;
  if (t.dataset.kind) {
    currentKind = t.dataset.kind;
    $("#input").value = "";
    renderAll();
  } else if (t.dataset.sample) {
    $("#input").value = t.dataset.sample === "sensitive" ? SENSITIVE_SAMPLE : kindOf(currentKind).samples[+t.dataset.sample];
    renderGuard();
    $("#input").focus();
  } else if (t.dataset.vote) onVote(t.dataset.vote);
  else if (t.dataset.feedback) onFeedback(t.dataset.feedback === "ok");
  else if (t.id === "run") onRun();
  else if (t.id === "reset") {
    if (!confirm("Clear every record and start learning again?")) return;
    state = freshState();
    log("Reset");
    turn = null;
    pending = null;
    $("#answer").innerHTML = "";
    $("#hello").hidden = false;
    renderAll();
    persist();
  } else if (t.id === "prepare") {
    t.disabled = true;
    try {
      await fb.prepareDevice((p) => ($("#device").textContent = `Gemini Nano ${Math.round(p * 100)}%`));
    } catch (err) { console.warn(err); }
    deviceReady = await fb.deviceAvailability();
    t.disabled = false;
    renderDevice();
  }
});
$("#input").addEventListener("input", renderGuard);
$("#input").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) onRun(); });

// ---------- Boot ----------
(async () => {
  renderAll();
  try {
    settings = await fb.init();
    const saved = await fb.loadState();
    if (saved?.kinds) {
      state = { ...freshState(), ...saved };
      for (const k of KINDS) state.kinds[k.id] = { ...freshKind(), ...(saved.kinds[k.id] || {}) };
    }
  } catch (e) {
    show(`<p class="error">${esc(e.message)}</p>`);
  }
  deviceReady = await fb.deviceAvailability();
  $("#meta").textContent = fb.storageLabel() === "Firestore" ? "Synced" : "Local";
  renderAll();
})();
