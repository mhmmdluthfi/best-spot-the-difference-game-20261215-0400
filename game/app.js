"use strict";
/* Moonlit Market Twins — an original spot-the-difference game.
   Three hand-drawn canvas scenes, seven differences each, no assets. */

const cv = document.getElementById("cv");
const ctx = cv.getContext("2d");
const $ = id => document.getElementById(id);

const PANEL_W = 588, PANEL_H = 528, TOP = 16;
const PANEL_X = [16, 636];

/* ---------------- deterministic random ---------------- */
function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------- scene definitions ---------------- */
const SCENES = [
  {
    name: "Scene 1 · Moonlit Night Market", short: "Market", seed: 1103,
    diffs: [
      { x: 508, y: 66,  r: 44, label: "the moon turned full" },
      { x: 148, y: 158, r: 36, label: "a lantern changed colour" },
      { x: 300, y: 104, r: 32, label: "a bunting flag vanished" },
      { x: 238, y: 336, r: 34, label: "an extra spice jar appeared" },
      { x: 448, y: 196, r: 42, label: "the tea-stall awning changed colour" },
      { x: 478, y: 424, r: 42, label: "the crate cat wandered off" },
      { x: 330, y: 456, r: 38, label: "the apples turned green" },
    ],
  },
  {
    name: "Scene 2 · Lighthouse Cove at Dawn", short: "Cove", seed: 2207,
    diffs: [
      { x: 138, y: 158, r: 42, label: "the lighthouse stripe changed colour" },
      { x: 438, y: 88,  r: 46, label: "a dawn cloud drifted away" },
      { x: 498, y: 162, r: 32, label: "an extra gull joined the flock" },
      { x: 138, y: 262, r: 30, label: "the lighthouse window went dark" },
      { x: 366, y: 330, r: 48, label: "the sail changed colour" },
      { x: 246, y: 438, r: 34, label: "the buoy disappeared" },
      { x: 486, y: 472, r: 36, label: "a starfish appeared on the sand" },
    ],
  },
  {
    name: "Scene 3 · The Glasshouse Garden", short: "Glasshouse", seed: 3313,
    diffs: [
      { x: 196, y: 118, r: 36, label: "a hanging pot changed colour" },
      { x: 344, y: 88,  r: 34, label: "the hanging lantern went out" },
      { x: 448, y: 146, r: 36, label: "the butterfly changed colour" },
      { x: 502, y: 252, r: 42, label: "a sunflower lost its head" },
      { x: 322, y: 386, r: 34, label: "a snail arrived on the leaf" },
      { x: 118, y: 442, r: 42, label: "the watering can changed colour" },
      { x: 262, y: 468, r: 36, label: "the pot flowers changed colour" },
    ],
  },
];

/* ---------------- state ---------------- */
const S = {
  scene: 0,
  found: SCENES.map(() => new Set()),
  done: [false, false, false],
  score: 0, sceneScoreStart: 0,
  mistakes: 0, hintsLeft: 3, hintsUsed: 0,
  elapsed: 0, running: false, startedAt: 0, frozen: false,
  muted: false, zoomToggle: false, shiftDown: false,
  mouse: null, reticle: { panel: 0, x: 294, y: 264, show: false },
  ripples: [], pulses: [], hintPulse: null,
  overlay: "start", // start | none | complete | grand
};
let best = 0;
try { best = +localStorage.getItem("mmt-best") || 0; } catch (e) { /* private mode */ }

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
/* Screenshot modes must be deterministic: flag the document up front so CSS
   can kill every transition before the first frame is ever painted. */
if (shot) document.documentElement.classList.add("shot-mode");

/* ---------------- audio (oscillators only) ---------------- */
let AC = null;
function tone(freq, dur, type, gain, slideTo) {
  if (S.muted) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime;
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
  } catch (e) { /* no audio */ }
}
const sfxFound = () => { tone(880, 0.16, "sine", 0.12); setTimeout(() => tone(1318, 0.24, "sine", 0.10), 90); };
const sfxBad   = () => tone(160, 0.22, "square", 0.05, 110);
const sfxWin   = () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.3, "triangle", 0.11), i * 130));

/* ---------------- drawing helpers ---------------- */
function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function circ(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, 7); if (fill) { g.fillStyle = fill; g.fill(); } }
function ell(g, x, y, rx, ry, fill, rot) {
  g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, 7);
  if (fill) { g.fillStyle = fill; g.fill(); }
}
function poly(g, pts, fill) {
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
  g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); }
}
function line(g, x1, y1, x2, y2, stroke, w) {
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2);
  g.strokeStyle = stroke; g.lineWidth = w || 2; g.lineCap = "round"; g.stroke();
}
function grad(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  for (const [o, c] of stops) gr.addColorStop(o, c);
  return gr;
}
function glow(g, x, y, r, color) {
  const gr = g.createRadialGradient(x, y, 2, x, y, r);
  gr.addColorStop(0, color); gr.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
}
function lantern(g, x, y, s, body, t, phase) {
  const sway = Math.sin(t * 1.4 + phase) * 3;
  line(g, x, y - 26 * s, x + sway, y - 12 * s, "rgba(20,16,8,.8)", 2);
  glow(g, x + sway, y, 44 * s, "rgba(255,196,86,.34)");
  ell(g, x + sway, y, 15 * s, 18 * s, body);
  ell(g, x + sway - 4 * s, y - 5 * s, 6 * s, 9 * s, "rgba(255,255,255,.35)");
  g.strokeStyle = "rgba(60,30,10,.45)"; g.lineWidth = 1.4;
  for (const k of [-0.62, -0.3, 0, 0.3, 0.62]) {
    g.beginPath(); g.ellipse(x + sway, y, Math.abs(k) * 15 * s + 2, 18 * s, 0, 0, 7); g.stroke();
  }
  rr(g, x + sway - 7 * s, y - 21 * s, 14 * s, 5 * s, 2); g.fillStyle = "#5a3a16"; g.fill();
  rr(g, x + sway - 7 * s, y + 16 * s, 14 * s, 5 * s, 2); g.fill();
  line(g, x + sway, y + 21 * s, x + sway, y + 32 * s, "#c9932c", 2.4);
  circ(g, x + sway, y + 34 * s, 3 * s, "#f2c14e");
}
function cat(g, x, y, s, fur) {
  ell(g, x, y, 26 * s, 15 * s, fur);                       // body loaf
  circ(g, x - 22 * s, y - 12 * s, 13 * s, fur);           // head
  poly(g, [[x - 33 * s, y - 20 * s], [x - 30 * s, y - 34 * s], [x - 21 * s, y - 23 * s]], fur);
  poly(g, [[x - 16 * s, y - 24 * s], [x - 10 * s, y - 36 * s], [x - 6 * s, y - 21 * s]], fur);
  poly(g, [[x - 30 * s, y - 24 * s], [x - 29 * s, y - 31 * s], [x - 24 * s, y - 24 * s]], "#f2a7b8");
  // tail curled round the front
  g.beginPath(); g.arc(x + 8 * s, y + 4 * s, 24 * s, 0.25, 2.5);
  g.strokeStyle = fur; g.lineWidth = 7 * s; g.lineCap = "round"; g.stroke();
  g.beginPath(); g.arc(x + 8 * s, y + 4 * s, 24 * s, 0.9, 1.25);
  g.strokeStyle = "rgba(0,0,0,.28)"; g.lineWidth = 7 * s; g.stroke();
  // closed happy eyes + nose
  g.strokeStyle = "#241a10"; g.lineWidth = 2 * s;
  g.beginPath(); g.arc(x - 27 * s, y - 13 * s, 3.4 * s, 0.15, Math.PI - 0.15); g.stroke();
  g.beginPath(); g.arc(x - 15 * s, y - 13 * s, 3.4 * s, 0.15, Math.PI - 0.15); g.stroke();
  poly(g, [[x - 23 * s, y - 7 * s], [x - 19 * s, y - 7 * s], [x - 21 * s, y - 4 * s]], "#e26d8a");
  for (const dx of [-8, 0, 8]) line(g, x + dx * s, y - 13 * s, x + dx * s, y - 4 * s, "rgba(0,0,0,.22)", 3 * s);
}
function crate(g, x, y, w, h, wood) {
  rr(g, x, y, w, h, 4); g.fillStyle = wood; g.fill();
  g.strokeStyle = "rgba(40,22,8,.55)"; g.lineWidth = 2; g.stroke();
  for (let i = 1; i < 3; i++) line(g, x + 3, y + (h / 3) * i, x + w - 3, y + (h / 3) * i, "rgba(40,22,8,.4)", 2);
  line(g, x + 4, y + 4, x + w - 4, y + h - 4, "rgba(40,22,8,.28)", 3);
  line(g, x + w - 4, y + 4, x + 4, y + h - 4, "rgba(40,22,8,.28)", 3);
}
function jar(g, x, y, s, body, lid) {
  rr(g, x - 11 * s, y - 26 * s, 22 * s, 28 * s, 6 * s); g.fillStyle = body; g.fill();
  ell(g, x - 4 * s, y - 16 * s, 3.4 * s, 8 * s, "rgba(255,255,255,.4)");
  rr(g, x - 8 * s, y - 33 * s, 16 * s, 8 * s, 3 * s); g.fillStyle = lid; g.fill();
  circ(g, x, y - 35 * s, 3.4 * s, lid);
}
function leaf(g, x, y, len, ang, color) {
  g.save(); g.translate(x, y); g.rotate(ang);
  g.beginPath(); g.moveTo(0, 0);
  g.quadraticCurveTo(len * 0.5, -len * 0.34, len, 0);
  g.quadraticCurveTo(len * 0.5, len * 0.34, 0, 0);
  g.fillStyle = color; g.fill();
  line(g, 2, 0, len - 3, 0, "rgba(0,0,0,.22)", 1.6);
  g.restore();
}
function flower(g, x, y, s, petal, centre) {
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ell(g, x + Math.cos(a) * 8 * s, y + Math.sin(a) * 8 * s, 7 * s, 5 * s, petal, a);
  }
  circ(g, x, y, 5 * s, centre);
}

/* ================= SCENE 1 · MOONLIT NIGHT MARKET ================= */
function drawMarket(g, v, t) {
  const R = rng(SCENES[0].seed);
  g.fillStyle = grad(g, 0, 0, 0, PANEL_H, [[0, "#0d1836"], [0.45, "#1b2c55"], [0.72, "#274b5e"], [1, "#17352f"]]);
  g.fillRect(0, 0, PANEL_W, PANEL_H);
  // stars
  for (let i = 0; i < 110; i++) {
    const x = R() * PANEL_W, y = R() * 250, r = R() * 1.6 + 0.5;
    g.globalAlpha = 0.35 + R() * 0.65; circ(g, x, y, r, "#ffeec2");
  }
  g.globalAlpha = 1;
  // moon — DIFFERENCE 1: crescent (left) vs full (right)
  glow(g, 508, 66, 78, "rgba(255,232,170,.4)");
  circ(g, 508, 66, 34, "#f7e3ac");
  if (v === 0) { circ(g, 526, 56, 30, "#14234a"); }
  else {
    circ(g, 496, 56, 7, "#e3c98d"); circ(g, 518, 78, 5, "#e3c98d"); circ(g, 504, 84, 4, "#ecd49e");
    circ(g, 520, 50, 3.4, "#ecd49e");
  }
  // distant rooftops + lit windows
  const roofs = [[-10, 196, 130], [96, 176, 120], [196, 206, 110], [300, 182, 126], [414, 200, 116], [512, 178, 96]];
  for (const [x, y, w] of roofs) {
    g.fillStyle = "#101c38"; g.fillRect(x, y, w, 150);
    poly(g, [[x - 6, y], [x + w / 2, y - 34], [x + w + 6, y]], "#0b152c");
    g.fillRect(x + w * 0.68, y - 44, 12, 26);
  }
  for (let i = 0; i < 46; i++) {
    const x = 8 + R() * 566, y = 196 + R() * 104;
    g.globalAlpha = 0.5 + R() * 0.5;
    g.fillStyle = R() > 0.3 ? "#ffd98a" : "#9fe8dc"; g.fillRect(x, y, 7, 10);
  }
  g.globalAlpha = 1;
  // cobbled ground
  g.fillStyle = grad(g, 0, 380, 0, PANEL_H, [[0, "#2a3a55"], [1, "#16223c"]]);
  g.fillRect(0, 380, PANEL_W, PANEL_H - 380);
  for (let row = 0; row < 6; row++) {
    const y = 396 + row * 23, off = (row % 2) * 26;
    for (let x = -20 + off; x < PANEL_W + 20; x += 52) {
      ell(g, x + R() * 6, y, 23, 8.5, row % 2 ? "rgba(120,150,200,.14)" : "rgba(160,190,230,.10)");
    }
  }
  ell(g, 294, 486, 210, 30, "rgba(122,44,62,.5)");           // market rug
  ell(g, 294, 486, 182, 24, "rgba(242,193,78,.18)");
  ell(g, 294, 486, 150, 18, "rgba(55,200,180,.14)");

  /* bunting across the top — DIFFERENCE 3: one flag missing (right) */
  const flagCols = ["#e2543e", "#f2c14e", "#37c8b4", "#e88bb0", "#7aa2f7", "#f28c4e"];
  for (const [y0, sag] of [[64, 46], [112, 38]]) {
    g.beginPath(); g.moveTo(-6, y0);
    g.quadraticCurveTo(PANEL_W / 2, y0 + sag * 2, PANEL_W + 6, y0 - 8);
    g.strokeStyle = "rgba(10,10,20,.75)"; g.lineWidth = 2.4; g.stroke();
    const n = 15;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      const x = (1 - u) * (1 - u) * -6 + 2 * (1 - u) * u * (PANEL_W / 2) + u * u * (PANEL_W + 6);
      const y = (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * (y0 + sag * 2) + u * u * (y0 - 8);
      if (v === 1 && y0 === 64 && i === 7) continue;          // the missing flag
      const sway = Math.sin(t * 1.8 + i * 1.3 + y0) * 2;
      poly(g, [[x - 13, y], [x + 13, y], [x + sway, y + 26]], flagCols[(i + (y0 > 100 ? 3 : 0)) % 6]);
      poly(g, [[x - 13, y], [x, y], [x + sway, y + 26]], "rgba(0,0,0,.16)");
    }
  }

  /* ---- left stall : spices ---- */
  stall(g, 44, 168, 252, ["#c63d2e", "#f3e2c2"], "SPICES");
  // hanging herbs + garlic strings
  for (let i = 0; i < 4; i++) {
    const x = 76 + i * 26;
    line(g, x, 226, x, 252, "rgba(0,0,0,.5)", 1.6);
    for (let j = 0; j < 4; j++) leaf(g, x, 252 + j * 7, 15, 0.9 + j * 0.35, j % 2 ? "#3f9e5f" : "#2e7d4f");
  }
  for (let i = 0; i < 3; i++) {
    const x = 252 + i * 20;
    line(g, x, 226, x, 246, "rgba(0,0,0,.5)", 1.6);
    for (let j = 0; j < 3; j++) ell(g, x, 252 + j * 13, 6.5, 8, "#efe3cc");
  }
  // spice bowls on the counter
  const spices = ["#e2543e", "#f2a03e", "#c93a6b", "#7ab648", "#8a5ac9"];
  spices.forEach((c, i) => {
    const x = 82 + i * 42;
    ell(g, x, 368, 19, 7, "#6b4423");
    g.beginPath(); g.arc(x, 368, 15, Math.PI, 0); g.fillStyle = c; g.fill();
    circ(g, x - 4, 356, 3, "rgba(255,255,255,.35)");
  });
  /* spice jars — DIFFERENCE 4: extra jar (right) */
  jar(g, 196, 340, 1, "#d98a3a", "#7a4a1e");
  jar(g, 224, 340, 1, "#b8433a", "#5e2f16");
  if (v === 1) jar(g, 238, 340, 0.92, "#37a88f", "#14524a");
  jar(g, 254, 340, 1, "#8a5ac9", "#4a2c73");
  jar(g, 282, 340, 0.9, "#e2b13e", "#7a5a16");
  // lanterns on the spice stall — DIFFERENCE 2: red (left) vs teal (right)
  lantern(g, 66, 262, 0.95, "#f2a03e", t, 0.4);
  lantern(g, 148, 158, 1.15, v === 0 ? "#e2543e" : "#1fb6a6", t, 1.7);
  lantern(g, 278, 262, 0.95, "#e88bb0", t, 3.1);

  /* ---- right stall : tea ---- */
  // DIFFERENCE 5: teal awning (left) vs purple awning (right)
  stall(g, 330, 168, 224, v === 0 ? ["#1f8a7a", "#f3e2c2"] : ["#7a4fc9", "#f3e2c2"], "TEA & HONEY");
  // teapots + cups
  for (let i = 0; i < 3; i++) {
    const x = 372 + i * 58, c = ["#c9552e", "#2e7d8a", "#c9a13e"][i];
    ell(g, x, 356, 21, 15, c);
    poly(g, [[x + 16, 350], [x + 32, 340], [x + 19, 360]], c);
    g.beginPath(); g.arc(x - 20, 352, 9, 1.2, 4.6); g.strokeStyle = c; g.lineWidth = 4.4; g.stroke();
    circ(g, x, 341, 4.6, "#3a2a16");
    ell(g, x + 26, 372, 10, 4.6, "#f3e2c2");
  }
  // honey jars + bottles
  jar(g, 352, 336, 0.85, "#e8a83e", "#8a5a16");
  jar(g, 520, 336, 0.85, "#d97f2e", "#8a5a16");
  for (let i = 0; i < 4; i++) {
    const x = 446 + i * 22;
    rr(g, x - 7, 330, 14, 40, 5); g.fillStyle = ["#2e7d5b", "#7a3a5b", "#2e5b8a", "#8a6a2e"][i]; g.fill();
    g.fillRect(x - 3, 318, 6, 14); circ(g, x, 316, 4, "#c9a86a");
    ell(g, x - 2.4, 346, 2.2, 10, "rgba(255,255,255,.35)");
  }
  lantern(g, 352, 262, 0.95, "#f2c14e", t, 2.2);
  lantern(g, 532, 262, 0.95, "#7aa2f7", t, 5.0);
  // hanging sign lantern pair mid-scene
  lantern(g, 312, 238, 0.8, "#f28c4e", t, 4.0);

  /* ---- foreground props ---- */
  crate(g, 52, 420, 92, 62, "#8a5f33");
  crate(g, 62, 382, 72, 44, "#9a6c3a");
  for (let i = 0; i < 7; i++) {                                 // oranges
    const x = 76 + (i % 4) * 20, y = 386 - Math.floor(i / 4) * 15;
    circ(g, x, y, 10, "#f28c2e"); leaf(g, x, y - 9, 10, -0.7, "#3f9e5f");
  }
  // apple basket — DIFFERENCE 7: red apples (left) vs green (right)
  poly(g, [[292, 462], [368, 462], [356, 502], [304, 502]], "#7a4f28");
  for (let i = 0; i < 4; i++) line(g, 298 + i * 4, 470 + i * 9, 362 - i * 4, 470 + i * 9, "rgba(40,22,8,.45)", 2.4);
  const apple = v === 0 ? "#d93a3a" : "#7ac74f";
  [[310, 452], [332, 444], [352, 452], [321, 462], [343, 462]].forEach(([x, y]) => {
    circ(g, x, y, 13, apple); circ(g, x - 4, y - 4, 3.6, "rgba(255,255,255,.5)");
    line(g, x, y - 12, x + 2, y - 19, "#5a3a16", 2.4); leaf(g, x + 2, y - 18, 11, -0.5, "#3f9e5f");
  });
  // barrels + sacks
  for (const [x, y] of [[168, 446], [212, 458]]) {
    rr(g, x - 24, y - 34, 48, 70, 12); g.fillStyle = "#6e4a26"; g.fill();
    ell(g, x, y - 34, 24, 7, "#8a5f33");
    for (const dy of [-16, 8, 28]) { g.beginPath(); g.ellipse(x, y + dy, 24, 6, 0, 0.15, Math.PI - 0.15); g.strokeStyle = "#3a2a16"; g.lineWidth = 3.4; g.stroke(); }
  }
  ell(g, 256, 478, 27, 21, "#b89a6a"); ell(g, 256, 460, 15, 9, "#cbb083");
  line(g, 244, 462, 268, 462, "#7a5f38", 3);
  // potted plant, bottom-left
  poly(g, [[66, 486], [106, 486], [99, 518], [73, 518]], "#b8552e");
  g.fillStyle = "#cf6a3a"; g.fillRect(62, 478, 48, 11);
  for (let i = 0; i < 7; i++) leaf(g, 86, 480, 34 + (i % 3) * 8, -2.5 + i * 0.42, i % 2 ? "#2e8a5b" : "#37a86e");
  flower(g, 70, 452, 0.8, "#e88bb0", "#f2c14e"); flower(g, 102, 446, 0.7, "#f2c14e", "#c9552e");
  /* cat crate — DIFFERENCE 6: cat present (left), gone (right) */
  crate(g, 428, 442, 104, 58, "#8a5f33");
  crate(g, 446, 406, 76, 42, "#9a6c3a");
  for (let i = 0; i < 5; i++) { circ(g, 462 + i * 15, 410, 8.6, "#c93a6b"); circ(g, 459 + i * 15, 407, 2.4, "rgba(255,255,255,.5)"); }
  if (v === 0) cat(g, 478, 424, 1.05, "#3d3a4d");
  else { ell(g, 478, 434, 30, 8, "rgba(0,0,0,.25)"); }        // empty cushion shadow
  // stools + a sleeping dog silhouette far right
  for (const x of [392, 556]) { rr(g, x - 17, 472, 34, 8, 3); g.fillStyle = "#5e3f22"; g.fill(); line(g, x - 12, 480, x - 15, 504, "#5e3f22", 5); line(g, x + 12, 480, x + 15, 504, "#5e3f22", 5); }
  // string lights between stalls
  g.beginPath(); g.moveTo(296, 196); g.quadraticCurveTo(314, 224, 332, 196);
  g.strokeStyle = "rgba(0,0,0,.6)"; g.lineWidth = 2; g.stroke();
  for (let i = 0; i < 5; i++) {
    const u = (i + 0.5) / 5, x = 296 + u * 36, y = 196 + Math.sin(u * Math.PI) * 15;
    glow(g, x, y + 5, 15, "rgba(255,210,110,.5)"); circ(g, x, y + 5, 3.6, "#ffe29a");
  }
  // warm vignette
  const vg = g.createRadialGradient(294, 264, 240, 294, 264, 460);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(4,6,16,.42)");
  g.fillStyle = vg; g.fillRect(0, 0, PANEL_W, PANEL_H);
}
function stall(g, x, y, w, awning, sign) {
  // posts + counter + back cloth
  g.fillStyle = "rgba(24,20,44,.88)"; g.fillRect(x + 8, y + 52, w - 16, 128);
  for (const px of [x + 4, x + w - 12]) { g.fillStyle = "#4a3018"; g.fillRect(px, y + 30, 9, 196); }
  rr(g, x - 4, y + 196, w + 8, 16, 4); g.fillStyle = "#7a4f28"; g.fill();
  g.fillStyle = "#5e3f22"; g.fillRect(x + 2, y + 212, w - 4, 58);
  for (let i = 0; i < 5; i++) line(g, x + 16 + i * (w - 32) / 4, y + 218, x + 16 + i * (w - 32) / 4, y + 264, "rgba(0,0,0,.3)", 3);
  // striped awning with scalloped edge
  const stripes = 9, sw = (w + 28) / stripes;
  for (let i = 0; i < stripes; i++) {
    const sx = x - 14 + i * sw;
    poly(g, [[sx, y + 58], [sx + sw, y + 58], [sx + sw - 7, y], [sx + 7, y]], awning[i % 2]);
    g.beginPath(); g.arc(sx + sw / 2, y + 58, sw / 2, 0, Math.PI);
    g.fillStyle = awning[i % 2]; g.fill();
    poly(g, [[sx, y + 58], [sx + sw, y + 58], [sx + sw - 7, y], [sx + 7, y]], "rgba(0,0,0,.07)");
  }
  line(g, x - 14, y + 58, x + w + 14, y + 58, "rgba(0,0,0,.35)", 2.4);
  // hanging sign
  line(g, x + w / 2 - 34, y + 62, x + w / 2 - 34, y + 78, "rgba(0,0,0,.6)", 2);
  line(g, x + w / 2 + 34, y + 62, x + w / 2 + 34, y + 78, "rgba(0,0,0,.6)", 2);
  rr(g, x + w / 2 - 58, y + 78, 116, 30, 7); g.fillStyle = "#2c1e10"; g.fill();
  g.strokeStyle = "#c9932c"; g.lineWidth = 2; g.stroke();
  g.fillStyle = "#f2c14e"; g.font = "bold 15px Georgia, serif";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(sign, x + w / 2, y + 94);
}

/* ================= SCENE 2 · LIGHTHOUSE COVE AT DAWN ================= */
function gull(g, x, y, s, flap) {
  g.strokeStyle = "#f4f7fb"; g.lineWidth = 3 * s; g.lineCap = "round";
  g.beginPath(); g.arc(x - 11 * s, y + flap, 11 * s, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  g.beginPath(); g.arc(x + 11 * s, y + flap, 11 * s, Math.PI * 1.08, Math.PI * 1.92); g.stroke();
  ell(g, x, y + 2 * s, 7 * s, 4 * s, "#ffffff");
  circ(g, x + 7 * s, y, 3.6 * s, "#ffffff");
  poly(g, [[x + 10 * s, y], [x + 16 * s, y + 1.6 * s], [x + 10 * s, y + 3 * s]], "#f2a03e");
}
function cloud(g, x, y, s, c) {
  ell(g, x, y, 44 * s, 17 * s, c); ell(g, x - 28 * s, y + 5 * s, 30 * s, 13 * s, c);
  ell(g, x + 30 * s, y + 5 * s, 32 * s, 14 * s, c); ell(g, x + 2 * s, y - 12 * s, 30 * s, 16 * s, c);
}
function drawCove(g, v, t) {
  const R = rng(SCENES[1].seed);
  g.fillStyle = grad(g, 0, 0, 0, PANEL_H, [[0, "#7fb2dd"], [0.34, "#c9d9ec"], [0.52, "#f6c99b"], [0.62, "#f9e3bb"]]);
  g.fillRect(0, 0, PANEL_W, 330);
  // rising sun + rays
  glow(g, 452, 300, 150, "rgba(255,190,90,.55)");
  circ(g, 452, 302, 40, "#ffd98a"); circ(g, 452, 302, 31, "#fff0c2");
  // clouds — DIFFERENCE 2: the big dawn cloud is gone (right)
  cloud(g, 120, 64, 0.9, "rgba(255,244,230,.92)");
  cloud(g, 292, 44, 0.66, "rgba(255,238,224,.85)");
  if (v === 0) cloud(g, 438, 88, 1.05, "rgba(255,226,205,.95)");
  cloud(g, 540, 40, 0.58, "rgba(255,244,230,.8)");
  cloud(g, 222, 118, 0.5, "rgba(255,240,226,.7)");
  // gulls — DIFFERENCE 3: an extra gull (right)
  const flap = Math.sin(t * 3) * 3;
  gull(g, 318, 128, 1, flap); gull(g, 368, 102, 0.8, -flap);
  gull(g, 272, 162, 0.72, flap * 0.7); gull(g, 420, 176, 0.66, -flap * 0.6);
  if (v === 1) gull(g, 498, 162, 0.95, flap);
  // distant headland
  poly(g, [[330, 330], [430, 282], [520, 300], [588, 318], [588, 340], [330, 340]], "#5b7d94");
  poly(g, [[430, 282], [470, 296], [420, 312]], "rgba(255,255,255,.18)");
  for (let i = 0; i < 9; i++) { const x = 452 + R() * 120, y = 292 + R() * 26; poly(g, [[x, y], [x + 5, y - 13], [x + 10, y]], "#3f6276"); }
  // sea
  g.fillStyle = grad(g, 0, 326, 0, PANEL_H, [[0, "#e8b98a"], [0.18, "#5fa8b8"], [0.6, "#2e7d94"], [1, "#1d5a74"]]);
  g.fillRect(0, 326, PANEL_W, PANEL_H - 326);
  // sun glitter path
  for (let i = 0; i < 60; i++) {
    const y = 334 + R() * 150, spread = 16 + (y - 330) * 0.34;
    const x = 452 + (R() - 0.5) * 2 * spread;
    g.globalAlpha = 0.25 + R() * 0.55;
    line(g, x - 7 - R() * 12, y, x + 7 + R() * 12, y, "#ffd98a", 2.4);
  }
  g.globalAlpha = 1;
  // wave shimmer lines
  for (let i = 0; i < 70; i++) {
    const x = R() * PANEL_W, y = 338 + R() * 168, w = 12 + R() * 30;
    const drift = Math.sin(t * 1.2 + i) * 4;
    g.globalAlpha = 0.14 + R() * 0.3;
    line(g, x + drift, y, x + drift + w, y, "#dff4f8", 2.2);
  }
  g.globalAlpha = 1;

  /* lighthouse on its rock */
  poly(g, [[52, 404], [92, 348], [178, 340], [228, 388], [238, 430], [44, 430]], "#4d5a68");
  poly(g, [[92, 348], [140, 344], [120, 392], [74, 398]], "#66788a");
  poly(g, [[178, 340], [228, 388], [186, 402], [150, 362]], "#3d4a58");
  for (let i = 0; i < 16; i++) ell(g, 60 + R() * 168, 356 + R() * 64, 7 + R() * 12, 4 + R() * 5, "rgba(255,255,255,.13)");
  // tower: tapered, banded — DIFFERENCE 1: top band red (left) vs teal (right)
  const tx = 138, bands = [v === 0 ? "#d94f3d" : "#1f9e8f", "#f6ecd7", "#d94f3d", "#f6ecd7", "#d94f3d"];
  for (let i = 0; i < 5; i++) {
    const y1 = 128 + i * 44, y2 = y1 + 44;
    const w1 = 30 + (y1 - 128) * 0.075, w2 = 30 + (y2 - 128) * 0.075;
    poly(g, [[tx - w1, y1], [tx + w1, y1], [tx + w2, y2], [tx - w2, y2]], bands[i]);
    poly(g, [[tx + w1 * 0.35, y1], [tx + w1, y1], [tx + w2, y2], [tx + w2 * 0.35, y2]], "rgba(90,40,20,.14)");
  }
  // gallery + lamp room
  rr(g, tx - 40, 112, 80, 12, 4); g.fillStyle = "#2c3a4a"; g.fill();
  for (let i = 0; i < 9; i++) line(g, tx - 36 + i * 9, 112, tx - 36 + i * 9, 98, "#2c3a4a", 2.6);
  line(g, tx - 38, 98, tx + 38, 98, "#2c3a4a", 3);
  rr(g, tx - 24, 66, 48, 34, 4); g.fillStyle = "#ffe9a8"; g.fill();
  glow(g, tx, 83, 56, "rgba(255,220,130,.55)");
  circ(g, tx, 83, 11, "#fff6d8");
  for (const dx of [-16, 0, 16]) line(g, tx + dx, 66, tx + dx, 100, "#2c3a4a", 3);
  poly(g, [[tx - 30, 68], [tx, 40], [tx + 30, 68]], "#b83a2e");
  circ(g, tx, 36, 5, "#2c3a4a"); line(g, tx, 36, tx, 52, "#2c3a4a", 3);
  // light beam sweeping (subtle)
  g.save(); g.globalAlpha = 0.13 + Math.sin(t * 0.7) * 0.04;
  poly(g, [[tx + 20, 76], [tx + 230, 34], [tx + 236, 104], [tx + 20, 92]], "#ffe9a8");
  g.restore();
  /* tower window — DIFFERENCE 4: lit (left) vs dark (right) */
  rr(g, tx - 10, 248, 20, 28, 9);
  g.fillStyle = v === 0 ? "#ffd98a" : "#22344a"; g.fill();
  if (v === 0) glow(g, tx, 262, 34, "rgba(255,205,110,.6)");
  g.strokeStyle = "#2c3a4a"; g.lineWidth = 3; g.stroke();
  line(g, tx, 248, tx, 276, "#2c3a4a", 2.4);
  // door + keeper's cottage
  rr(g, tx - 11, 312, 22, 36, 10); g.fillStyle = "#5e3f22"; g.fill(); circ(g, tx + 6, 332, 2.6, "#f2c14e");
  g.fillStyle = "#f2e6cf"; g.fillRect(196, 356, 74, 48);
  poly(g, [[190, 358], [233, 330], [276, 358]], "#a8482e");
  g.fillRect(252, 336, 11, 20);
  rr(g, 208, 370, 18, 18, 3); g.fillStyle = "#ffd98a"; g.fill(); g.strokeStyle = "#8a6a44"; g.lineWidth = 2.4; g.stroke();
  rr(g, 240, 372, 17, 32, 3); g.fillStyle = "#2e6b7a"; g.fill(); circ(g, 253, 389, 2.4, "#f2c14e");
  for (let i = 0; i < 6; i++) flower(g, 202 + i * 13, 410, 0.55, i % 2 ? "#e88bb0" : "#f2c14e", "#c9552e");

  /* main sailboat — DIFFERENCE 5: cream sail (left) vs orange (right) */
  const bob = Math.sin(t * 1.5) * 3, bx = 366, by = 398 + bob;
  ell(g, bx, by + 34, 62, 8, "rgba(255,255,255,.35)");
  line(g, bx, by - 108, bx, by + 8, "#5e3f22", 4.4);
  poly(g, [[bx + 5, by - 104], [bx + 5, by + 2], [bx + 56, by + 2]], v === 0 ? "#fdf6e3" : "#f28c2e");
  poly(g, [[bx - 5, by - 92], [bx - 5, by + 2], [bx - 44, by + 2]], v === 0 ? "#f3e2c2" : "#e2543e");
  poly(g, [[bx + 5, by - 104], [bx + 26, by - 58], [bx + 5, by - 30]], "rgba(120,70,30,.14)");
  poly(g, [[bx, by - 110], [bx + 26, by - 103], [bx, by - 96]], "#d94f3d");   // pennant
  poly(g, [[bx - 58, by + 6], [bx + 62, by + 6], [bx + 42, by + 30], [bx - 38, by + 30]], "#8a4a2e");
  poly(g, [[bx - 58, by + 6], [bx + 62, by + 6], [bx + 56, by + 15], [bx - 50, by + 15]], "#2e6b7a");
  circ(g, bx - 18, by + 18, 5, "#f6ecd7"); circ(g, bx + 2, by + 18, 5, "#f6ecd7"); circ(g, bx + 22, by + 18, 5, "#f6ecd7");
  // small boat + rowboat
  const bob2 = Math.cos(t * 1.3) * 2.4;
  line(g, 520, 356 + bob2, 520, 392 + bob2, "#5e3f22", 3.2);
  poly(g, [[524, 360 + bob2], [524, 390 + bob2], [550, 390 + bob2]], "#fdf6e3");
  poly(g, [[492, 394 + bob2], [556, 394 + bob2], [542, 410 + bob2], [504, 410 + bob2]], "#3f6276");
  poly(g, [[286, 462], [348, 462], [334, 482], [298, 482]], "#a8482e");
  line(g, 306, 462, 282, 444, "#8a5f33", 4); line(g, 330, 462, 354, 446, "#8a5f33", 4);
  ell(g, 317, 486, 40, 6, "rgba(255,255,255,.3)");
  /* buoy — DIFFERENCE 6: present (left), gone (right) */
  if (v === 0) {
    const bb = Math.sin(t * 2 + 1) * 3;
    ell(g, 246, 452 + bb, 26, 6, "rgba(255,255,255,.4)");
    poly(g, [[228, 448 + bb], [264, 448 + bb], [256, 424 + bb], [236, 424 + bb]], "#d94f3d");
    g.fillStyle = "#f6ecd7"; g.fillRect(233, 434 + bb, 26, 7);
    circ(g, 246, 418 + bb, 6, "#f2c14e"); glow(g, 246, 418 + bb, 20, "rgba(255,205,110,.5)");
  } else {
    ell(g, 246, 452, 26, 6, "rgba(255,255,255,.28)");
  }
  // foreground rocks + foam + sand corner
  poly(g, [[-10, 528], [-10, 470], [70, 448], [150, 472], [196, 528]], "#42536a");
  poly(g, [[70, 448], [118, 462], [92, 500], [40, 492]], "#5a708c");
  for (let i = 0; i < 8; i++) ell(g, 14 + R() * 150, 466 + R() * 44, 12 + R() * 16, 4.4, "rgba(255,255,255,.4)");
  poly(g, [[398, 528], [452, 462], [588, 446], [588, 528]], "#eed9ae");
  poly(g, [[452, 462], [588, 446], [588, 466], [478, 480]], "#f7e8c4");
  for (let i = 0; i < 22; i++) circ(g, 440 + R() * 140, 468 + R() * 52, 1.8 + R() * 2, "rgba(160,120,70,.5)");
  // shells, bucket, grass
  for (const [x, y, c] of [[470, 502, "#e88bb0"], [516, 488, "#f2c14e"], [548, 508, "#b8a2e8"]]) {
    g.beginPath(); g.arc(x, y, 9, Math.PI, 0); g.fillStyle = c; g.fill();
    for (let i = -2; i <= 2; i++) line(g, x, y, x + i * 4, y - 8, "rgba(0,0,0,.18)", 1.6);
  }
  poly(g, [[428, 486], [452, 486], [448, 510], [432, 510]], "#37a8b8");
  g.beginPath(); g.arc(440, 486, 12, Math.PI, 0); g.strokeStyle = "#2e7d94"; g.lineWidth = 3; g.stroke();
  for (const gx of [462, 566, 580]) for (let i = 0; i < 6; i++)
    line(g, gx, 470, gx - 10 + i * 4, 446 - (i % 3) * 5, "#5b9e6e", 2.6);
  /* starfish — DIFFERENCE 7: only on the right */
  if (v === 1) {
    g.save(); g.translate(486, 472); g.rotate(0.5);
    for (let i = 0; i < 5; i++) {
      g.save(); g.rotate((i / 5) * Math.PI * 2);
      ell(g, 0, -15, 7.5, 16, "#f28c4e"); g.restore();
    }
    circ(g, 0, 0, 10, "#f6a55e");
    for (let i = 0; i < 9; i++) circ(g, (R() - 0.5) * 26, (R() - 0.5) * 26, 1.9, "#fff0d8");
    g.restore();
  }
  // crab near rocks (both panels)
  ell(g, 216, 492, 15, 10, "#d94f3d");
  circ(g, 198, 482, 7, "#e2543e"); circ(g, 234, 482, 7, "#e2543e");
  circ(g, 211, 484, 2.6, "#241a10"); circ(g, 221, 484, 2.6, "#241a10");
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++)
    line(g, 216 + s * 13, 496 + i * 3, 216 + s * 26, 502 + i * 5, "#b83a2e", 3);
}

/* ================= SCENE 3 · THE GLASSHOUSE GARDEN ================= */
function potPlant(g, x, y, s, pot, bloom, R) {
  poly(g, [[x - 20 * s, y], [x + 20 * s, y], [x + 15 * s, y + 30 * s], [x - 15 * s, y + 30 * s]], pot);
  g.fillStyle = pot; g.fillRect(x - 23 * s, y - 8 * s, 46 * s, 10 * s);
  ell(g, x, y - 8 * s, 19 * s, 4.6 * s, "#4a3220");
  for (let i = 0; i < 8; i++)
    leaf(g, x, y - 10 * s, (30 + (i % 3) * 10) * s, -2.7 + i * 0.4, i % 2 ? "#2e8a5b" : "#3fae72");
  if (bloom) { flower(g, x - 14 * s, y - 34 * s, 0.75 * s, bloom, "#f7e3ac"); flower(g, x + 15 * s, y - 28 * s, 0.65 * s, bloom, "#f7e3ac"); }
}
function butterfly(g, x, y, s, wing, t) {
  const flap = 0.55 + Math.abs(Math.sin(t * 6)) * 0.45;
  const bobY = Math.sin(t * 2.2) * 4;
  g.save(); g.translate(x, y + bobY);
  for (const sd of [-1, 1]) {
    ell(g, sd * 15 * s * flap, -8 * s, 15 * s * flap, 10 * s, wing, sd * -0.5);
    ell(g, sd * 12 * s * flap, 8 * s, 11 * s * flap, 8 * s, wing, sd * 0.6);
    circ(g, sd * 16 * s * flap, -9 * s, 3.4 * s, "rgba(255,255,255,.75)");
  }
  ell(g, 0, 0, 3.6 * s, 13 * s, "#33304a");
  circ(g, 0, -14 * s, 4.4 * s, "#33304a");
  g.strokeStyle = "#33304a"; g.lineWidth = 1.8 * s;
  g.beginPath(); g.moveTo(0, -17 * s); g.quadraticCurveTo(-9 * s, -26 * s, -13 * s, -24 * s); g.stroke();
  g.beginPath(); g.moveTo(0, -17 * s); g.quadraticCurveTo(9 * s, -26 * s, 13 * s, -24 * s); g.stroke();
  g.restore();
}
function drawGlass(g, v, t) {
  const R = rng(SCENES[2].seed);
  g.fillStyle = grad(g, 0, 0, 0, PANEL_H, [[0, "#cfe8dd"], [0.5, "#eef3d8"], [1, "#d8e6c2"]]);
  g.fillRect(0, 0, PANEL_W, PANEL_H);
  // trees + sun outside the glass
  glow(g, 486, 74, 110, "rgba(255,224,140,.75)");
  circ(g, 486, 74, 34, "#ffe9a8");
  for (let i = 0; i < 26; i++) {
    const x = R() * PANEL_W, y = 120 + R() * 190, r = 26 + R() * 44;
    g.globalAlpha = 0.16 + R() * 0.2; circ(g, x, y, r, i % 2 ? "#5b9e6e" : "#3f8a5b");
  }
  g.globalAlpha = 1;
  // sun rays through panes
  g.save(); g.globalAlpha = 0.13;
  poly(g, [[420, 0], [520, 0], [330, 528], [180, 528]], "#fff3c2");
  poly(g, [[540, 0], [588, 0], [470, 528], [380, 528]], "#fff3c2");
  g.restore();
  // glasshouse frame: arched panes
  g.strokeStyle = "rgba(46,94,84,.85)"; g.lineWidth = 5;
  for (let i = 0; i <= 6; i++) { const x = i * (PANEL_W / 6); line(g, x, 0, x, 400, "rgba(46,94,84,.7)", 4); }
  for (const y of [86, 172, 258, 344]) line(g, 0, y, PANEL_W, y, "rgba(46,94,84,.55)", 3.4);
  g.beginPath(); g.arc(294, 210, 292, Math.PI * 1.06, Math.PI * 1.94);
  g.strokeStyle = "rgba(46,94,84,.9)"; g.lineWidth = 7; g.stroke();
  g.beginPath(); g.arc(294, 210, 238, Math.PI * 1.08, Math.PI * 1.92);
  g.lineWidth = 4; g.stroke();
  for (let i = 0; i < 40; i++) {  // pane sparkles
    const x = R() * PANEL_W, y = R() * 330;
    g.globalAlpha = 0.12 + R() * 0.25; circ(g, x, y, 1.8, "#ffffff");
  }
  g.globalAlpha = 1;
  // floor: stone tiles + path
  g.fillStyle = grad(g, 0, 400, 0, PANEL_H, [[0, "#b9c49a"], [1, "#8fa374"]]);
  g.fillRect(0, 400, PANEL_W, PANEL_H - 400);
  for (let i = 0; i < 30; i++) ell(g, R() * PANEL_W, 410 + R() * 110, 16 + R() * 22, 6 + R() * 5, "rgba(255,255,255,.14)");
  for (let i = 0; i < 4; i++) ell(g, 294 + (i % 2 ? 16 : -16), 428 + i * 27, 52 - i * 3, 13, "#cfc4a4");

  /* hanging plants — DIFFERENCE 1: terracotta pot (left) vs blue (right) */
  const hang = (x, len, pot, phase) => {
    const sway = Math.sin(t * 1.1 + phase) * 3;
    line(g, x, 0, x + sway, len, "rgba(60,50,30,.7)", 2.2);
    poly(g, [[x + sway - 24, len], [x + sway + 24, len], [x + sway + 16, len + 28], [x + sway - 16, len + 28]], pot);
    g.fillStyle = pot; g.fillRect(x + sway - 27, len - 7, 54, 9);
    for (let i = 0; i < 9; i++) {
      const a = -2.9 + i * 0.38;
      leaf(g, x + sway, len - 6, 30 + (i % 3) * 9, a, i % 2 ? "#2e8a5b" : "#46b57c");
    }
    for (let i = 0; i < 5; i++) {  // trailing vines
      const vx = x + sway - 20 + i * 10;
      g.beginPath(); g.moveTo(vx, len + 24);
      g.quadraticCurveTo(vx + 5, len + 52, vx - 2, len + 76 + (i % 2) * 14);
      g.strokeStyle = "#2e8a5b"; g.lineWidth = 2.4; g.stroke();
      leaf(g, vx, len + 52, 13, 0.8, "#3fae72"); leaf(g, vx - 2, len + 72, 11, 2.2, "#2e8a5b");
    }
  };
  hang(86, 92, "#b8552e", 0.3);
  hang(196, 104, v === 0 ? "#b8552e" : "#2e6bb8", 1.6);
  hang(512, 88, "#7a9e4f", 2.8);
  /* hanging lantern — DIFFERENCE 2: lit (left) vs out (right) */
  line(g, 344, 0, 344, 58, "rgba(60,50,30,.8)", 2.4);
  if (v === 0) glow(g, 344, 88, 58, "rgba(255,205,110,.65)");
  rr(g, 326, 58, 36, 56, 9); g.fillStyle = v === 0 ? "#ffd98a" : "#b9c4c9"; g.fill();
  g.strokeStyle = "#3a4a42"; g.lineWidth = 3.4; g.stroke();
  line(g, 344, 58, 344, 114, "#3a4a42", 2.6); line(g, 326, 86, 362, 86, "#3a4a42", 2.6);
  poly(g, [[322, 60], [344, 42], [366, 60]], "#3a4a42");
  if (v === 0) circ(g, 344, 88, 9, "#fff3c2");
  // string lights
  g.beginPath(); g.moveTo(0, 150); g.quadraticCurveTo(294, 206, PANEL_W, 140);
  g.strokeStyle = "rgba(60,50,30,.55)"; g.lineWidth = 2; g.stroke();
  for (let i = 0; i < 13; i++) {
    const u = (i + 0.5) / 13;
    const x = u * PANEL_W, y = (1 - u) * (1 - u) * 150 + 2 * (1 - u) * u * 206 + u * u * 140;
    glow(g, x, y + 7, 14, "rgba(255,220,140,.45)"); circ(g, x, y + 7, 3.8, "#ffe9a8");
  }

  /* shelves of pots (left wall) */
  for (const sy of [268, 348]) {
    rr(g, 26, sy, 196, 10, 3); g.fillStyle = "#7a5a38"; g.fill();
    line(g, 44, sy + 10, 44, sy + 28, "#5e4426", 5); line(g, 204, sy + 10, 204, sy + 28, "#5e4426", 5);
  }
  potPlant(g, 62, 238, 0.82, "#b8552e", "#e88bb0", R);
  potPlant(g, 124, 238, 0.82, "#2e7d8a", "#f2c14e", R);
  potPlant(g, 186, 238, 0.82, "#7a9e4f", null, R);
  potPlant(g, 62, 318, 0.82, "#c9a13e", "#b8a2e8", R);
  potPlant(g, 124, 318, 0.82, "#b8552e", null, R);
  potPlant(g, 186, 318, 0.82, "#8a5ac9", "#e88bb0", R);
  // jars + spray bottle on shelves
  jar(g, 96, 266, 0.7, "#a8d8c8", "#2e6b5b"); jar(g, 156, 346, 0.7, "#f2d8a8", "#8a5a16");

  /* monstera + palm (centre-left) */
  for (let i = 0; i < 7; i++) {
    const a = -2.6 + i * 0.42, len = 74 + (i % 3) * 20;
    const ex = 268 + Math.cos(a) * len, ey = 392 + Math.sin(a) * len;
    g.beginPath(); g.moveTo(268, 392); g.quadraticCurveTo(268 + Math.cos(a) * len * 0.5, 392 + Math.sin(a) * len * 0.6 - 12, ex, ey);
    g.strokeStyle = "#2e7d4f"; g.lineWidth = 3.4; g.stroke();
    leaf(g, ex, ey, 46, a + 0.4, i % 2 ? "#2e9e62" : "#37b873");
  }
  poly(g, [[240, 392], [296, 392], [287, 436], [249, 436]], "#a8482e");
  g.fillStyle = "#bc5836"; g.fillRect(236, 384, 64, 11);
  /* snail — DIFFERENCE 5: only on the right, on a monstera leaf */
  leaf(g, 296, 402, 58, -0.28, "#2e9e62");
  leaf(g, 300, 406, 48, 0.12, "#37b873");
  if (v === 1) {
    ell(g, 322, 392, 17, 8, "#a8c686");
    circ(g, 312, 378, 13, "#e8a83e"); circ(g, 312, 378, 8, "#c97f2e"); circ(g, 312, 378, 3.6, "#8a5a16");
    circ(g, 336, 384, 6, "#a8c686");
    line(g, 338, 380, 344, 366, "#7a9e4f", 2.6); line(g, 333, 379, 334, 364, "#7a9e4f", 2.6);
    circ(g, 344, 365, 3, "#33304a"); circ(g, 334, 363, 3, "#33304a");
  }
  /* sunflowers (right) — DIFFERENCE 4: one head missing (right) */
  const sunflower = (x, topY, head) => {
    g.beginPath(); g.moveTo(x, 452); g.quadraticCurveTo(x + 8, (452 + topY) / 2, x, topY + 16);
    g.strokeStyle = "#2e7d4f"; g.lineWidth = 5; g.stroke();
    leaf(g, x + 3, 400, 34, 0.5, "#3fae72"); leaf(g, x - 2, 428, 30, 2.6, "#2e8a5b");
    if (!head) { ell(g, x, topY + 12, 7, 11, "#7a9e4f"); return; }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      ell(g, x + Math.cos(a) * 24, topY + Math.sin(a) * 24, 15, 7, "#f2c14e", a);
    }
    circ(g, x, topY, 19, "#6b4423");
    for (let i = 0; i < 16; i++) { const a = R() * 7, d = R() * 14; circ(g, x + Math.cos(a) * d, topY + Math.sin(a) * d, 2.2, "#8a5f33"); }
  };
  sunflower(452, 286, true);
  sunflower(502, 252, v === 0);
  sunflower(546, 302, true);
  poly(g, [[436, 448], [562, 448], [550, 496], [448, 496]], "#8a5f33");
  g.fillStyle = "#9a6c3a"; g.fillRect(432, 440, 134, 12);
  // tulips row
  const tulipCols = ["#e2543e", "#e88bb0", "#f2c14e", "#b8a2e8", "#f28c4e"];
  for (let i = 0; i < 9; i++) {
    const x = 348 + i * 22, c = tulipCols[i % 5];
    line(g, x, 492, x + (i % 2 ? 3 : -3), 456, "#2e8a5b", 3);
    leaf(g, x, 486, 20, i % 2 ? 0.4 : 2.7, "#3fae72");
    poly(g, [[x - 8, 438], [x - 3, 452], [x, 440], [x + 3, 452], [x + 8, 438], [x + 6, 458], [x - 6, 458]], c);
  }
  /* butterflies — DIFFERENCE 3: orange (left) vs purple (right) */
  butterfly(g, 448, 146, 1.15, v === 0 ? "#f28c2e" : "#9a6ae8", t);
  butterfly(g, 140, 196, 0.8, "#37b8c8", t + 2);
  butterfly(g, 540, 196, 0.7, "#e88bb0", t + 4);
  /* potting bench (centre) */
  rr(g, 330, 392, 118, 12, 4); g.fillStyle = "#7a5a38"; g.fill();
  for (const lx of [340, 428]) g.fillRect(lx, 404, 9, 52);
  rr(g, 334, 430, 110, 8, 3); g.fillStyle = "#8a6a44"; g.fill();
  potPlant(g, 362, 362, 0.72, "#b8552e", "#f28c4e", R);
  // seed packets + trowel
  for (let i = 0; i < 3; i++) {
    g.save(); g.translate(402 + i * 17, 378); g.rotate(-0.14 + i * 0.14);
    rr(g, -11, -16, 22, 30, 3); g.fillStyle = ["#e8f2d8", "#fde8d8", "#d8ecf2"][i]; g.fill();
    g.strokeStyle = "#8a9a7a"; g.lineWidth = 1.6; g.stroke();
    flower(g, 0, -4, 0.55, tulipCols[i], "#f2c14e");
    g.fillStyle = "#5b7d5b"; g.fillRect(-7, 6, 14, 3); g.fillRect(-7, 11, 10, 3);
    g.restore();
  }
  line(g, 424, 392, 442, 374, "#8a5f33", 5);
  poly(g, [[442, 374], [456, 362], [448, 352], [436, 366]], "#b9c4c9");
  crate(g, 344, 438, 56, 38, "#9a6c3a");
  for (let i = 0; i < 4; i++) circ(g, 358 + i * 13, 442, 7.6, "#d93a3a");
  /* watering can — DIFFERENCE 6: teal (left) vs red (right) */
  const canC = v === 0 ? "#1f9e8f" : "#d94f3d";
  rr(g, 84, 420, 68, 48, 12); g.fillStyle = canC; g.fill();
  ell(g, 118, 420, 34, 9, canC); ell(g, 118, 418, 20, 6, "rgba(0,0,0,.25)");
  poly(g, [[88, 436], [48, 404], [58, 394], [96, 424]], canC);
  ell(g, 52, 398, 13, 8, canC, -0.7);
  for (let i = 0; i < 5; i++) circ(g, 44 + i * 4, 392 + (i % 2) * 4, 1.7, "rgba(60,40,20,.6)");
  g.beginPath(); g.arc(152, 442, 17, -1.2, 1.4); g.strokeStyle = canC; g.lineWidth = 7; g.stroke();
  g.beginPath(); g.arc(118, 408, 24, Math.PI * 1.05, Math.PI * 1.95); g.lineWidth = 6; g.stroke();
  ell(g, 104, 440, 9, 16, "rgba(255,255,255,.28)");
  // water drops from the spout
  for (let i = 0; i < 4; i++) {
    const dy = ((t * 46 + i * 17) % 44);
    g.globalAlpha = 0.75 - dy / 70; ell(g, 44 - i * 3, 408 + dy, 2.6, 4.4, "#5bb8d8");
  }
  g.globalAlpha = 1;
  /* flower pot — DIFFERENCE 7: pink blooms (left) vs yellow (right) */
  potPlant(g, 262, 462, 1.05, "#2e7d8a", v === 0 ? "#e86aa8" : "#f2c14e", R);
  potPlant(g, 178, 470, 0.9, "#b8552e", "#b8a2e8", R);
  // bench + cushion + book (far left bottom)
  rr(g, 22, 470, 96, 12, 5); g.fillStyle = "#6e8a5b"; g.fill();
  rr(g, 30, 452, 40, 20, 7); g.fillStyle = "#e88bb0"; g.fill();
  rr(g, 76, 456, 34, 14, 3); g.fillStyle = "#fdf6e3"; g.fill();
  g.strokeStyle = "#c9552e"; g.lineWidth = 2.4; g.stroke();
  line(g, 93, 456, 93, 470, "#c9552e", 2);
  for (const lx of [30, 104]) g.fillRect(lx, 482, 8, 30);
  // frog by a tiny pond
  ell(g, 500, 510, 52, 13, "#7ac8c0"); ell(g, 500, 508, 40, 9, "#9adcd2");
  ell(g, 472, 504, 13, 9, "#5bb86e"); circ(g, 465, 496, 5, "#5bb86e"); circ(g, 478, 496, 5, "#5bb86e");
  circ(g, 465, 495, 2.2, "#241a10"); circ(g, 478, 495, 2.2, "#241a10");
  ell(g, 520, 506, 14, 5, "#3fae72"); flower(g, 520, 500, 0.6, "#e88bb0", "#f2c14e");
  // cat asleep on the path edge (both panels)
  cat(g, 392, 508, 0.82, "#c97f4a");
}
const DRAW = [drawMarket, drawCove, drawGlass];

/* ================= rendering ================= */
function drawPanel(g, panel, t) {
  const x = PANEL_X[panel];
  g.save();
  rr(g, x, TOP, PANEL_W, PANEL_H, 14); g.clip();
  g.translate(x, TOP);
  DRAW[S.scene](g, panel, t);
  g.restore();
  rr(g, x, TOP, PANEL_W, PANEL_H, 14);
  g.strokeStyle = panel === 0 ? "rgba(242,193,78,.55)" : "rgba(55,200,180,.55)";
  g.lineWidth = 2.4; g.stroke();
  // panel label chip
  const label = panel === 0 ? "◐  ORIGINAL" : "◑  TWIN";
  g.font = "bold 12px system-ui, sans-serif";
  const w = g.measureText(label).width + 22;
  rr(g, x + 12, TOP + 12, w, 24, 12);
  g.fillStyle = "rgba(8,13,26,.62)"; g.fill();
  g.fillStyle = panel === 0 ? "#ffe29a" : "#9fe8dc";
  g.textAlign = "left"; g.textBaseline = "middle";
  g.fillText(label, x + 23, TOP + 25);
}
function marker(g, x, y, r, t, fresh) {
  const pulse = 1 + Math.sin(t * 3.2) * 0.045 + (fresh || 0);
  glow(g, x, y, r * 1.7, "rgba(242,193,78,.4)");
  g.beginPath(); g.arc(x, y, r * pulse, 0, 7);
  g.strokeStyle = "#f2c14e"; g.lineWidth = 4.4; g.stroke();
  g.beginPath(); g.arc(x, y, r * pulse + 4.5, 0, 7);
  g.strokeStyle = "rgba(255,255,255,.85)"; g.lineWidth = 1.8; g.stroke();
  const bx = x + r * 0.78, by = y - r * 0.78;
  circ(g, bx, by, 12, "#f2c14e");
  g.strokeStyle = "#fff"; g.lineWidth = 2.2; g.beginPath(); g.arc(bx, by, 12, 0, 7); g.stroke();
  g.strokeStyle = "#3a2a04"; g.lineWidth = 3; g.lineCap = "round";
  g.beginPath(); g.moveTo(bx - 5.4, by + 0.4); g.lineTo(bx - 1.6, by + 4.4); g.lineTo(bx + 6, by - 4.6); g.stroke();
}
function drawMarkers(g, t) {
  const diffs = SCENES[S.scene].diffs;
  for (const i of S.found[S.scene]) {
    const d = diffs[i], r = Math.max(27, d.r * 0.88);
    const fresh = S.pulses.filter(p => p.i === i).reduce((m, p) => Math.max(m, 0.35 * Math.max(0, 1 - (performance.now() - p.at) / 500)), 0);
    marker(g, PANEL_X[0] + d.x, TOP + d.y, r, t, fresh);
    marker(g, PANEL_X[1] + d.x, TOP + d.y, r, t, fresh);
  }
  // hint pulse ring on both panels
  if (S.hintPulse) {
    const age = (performance.now() - S.hintPulse.at) / 1200;
    if (age >= 1) S.hintPulse = null;
    else {
      const d = diffs[S.hintPulse.i];
      for (const p of [0, 1]) {
        const x = PANEL_X[p] + d.x, y = TOP + d.y;
        g.beginPath(); g.arc(x, y, 18 + age * 46, 0, 7);
        g.strokeStyle = `rgba(55,200,180,${0.95 - age * 0.8})`; g.lineWidth = 4; g.stroke();
        g.beginPath(); g.arc(x, y, 10 + Math.sin(age * 18) * 3, 0, 7);
        g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2.4; g.stroke();
      }
    }
  }
  // mistake ripples (red X)
  const now = performance.now();
  S.ripples = S.ripples.filter(rp => now - rp.at < 650);
  for (const rp of S.ripples) {
    const age = (now - rp.at) / 650, x = PANEL_X[rp.panel] + rp.x, y = TOP + rp.y;
    g.beginPath(); g.arc(x, y, 8 + age * 30, 0, 7);
    g.strokeStyle = `rgba(255,90,90,${0.9 - age * 0.85})`; g.lineWidth = 3.4; g.stroke();
    g.strokeStyle = `rgba(255,90,90,${1 - age})`; g.lineWidth = 4.4; g.lineCap = "round";
    const s = 10;
    g.beginPath();
    g.moveTo(x - s, y - s); g.lineTo(x + s, y + s);
    g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke();
  }
  // keyboard reticle
  if (S.reticle.show && S.overlay === "none") {
    const x = PANEL_X[S.reticle.panel] + S.reticle.x, y = TOP + S.reticle.y;
    g.strokeStyle = "#fff"; g.lineWidth = 2.6;
    g.beginPath(); g.arc(x, y, 17 + Math.sin(t * 4) * 2, 0, 7); g.stroke();
    g.strokeStyle = "#f2c14e";
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]])
      line(g, x + dx * 21, y + dy * 21, x + dx * 30, y + dy * 30, "#f2c14e", 3.4);
    circ(g, x, y, 3, "#fff");
  }
}
function drawAll(t) {
  ctx.clearRect(0, 0, cv.width, cv.height);
  // centre divider with twin glyph
  ctx.fillStyle = grad(ctx, 0, 0, 0, cv.height, [[0, "#16233f"], [1, "#0d1628"]]);
  ctx.fillRect(0, 0, cv.width, cv.height);
  drawPanel(ctx, 0, t);
  drawPanel(ctx, 1, t);
  ctx.fillStyle = "rgba(242,193,78,.9)";
  ctx.font = "22px Georgia, serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("✦", 620, 280);
  drawMarkers(ctx, t);
  // magnifier lens
  const zooming = (S.shiftDown || S.zoomToggle) && S.mouse && S.overlay === "none";
  if (zooming) {
    const { x: mx, y: my } = S.mouse, LR = 98, Z = 2.25;
    ctx.save();
    ctx.beginPath(); ctx.arc(mx, my, LR, 0, 7); ctx.clip();
    ctx.translate(mx, my); ctx.scale(Z, Z); ctx.translate(-mx, -my);
    ctx.fillStyle = "#0d1628"; ctx.fillRect(mx - LR, my - LR, LR * 2, LR * 2);
    drawPanel(ctx, 0, t); drawPanel(ctx, 1, t); drawMarkers(ctx, t);
    ctx.restore();
    ctx.beginPath(); ctx.arc(mx, my, LR, 0, 7);
    ctx.strokeStyle = "#f2c14e"; ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(mx, my, LR + 5, 0, 7);
    ctx.strokeStyle = "rgba(255,255,255,.55)"; ctx.lineWidth = 1.8; ctx.stroke();
    line(ctx, mx + LR * 0.72, my + LR * 0.72, mx + LR * 0.72 + 34, my + LR * 0.72 + 34, "#8a5f33", 11);
    circ(ctx, mx, my, 2.6, "rgba(255,255,255,.9)");
  }
}

/* ================= HUD ================= */
function fmt(sec) {
  sec = Math.max(0, Math.floor(sec));
  return String(Math.floor(sec / 60)).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
}
function nowElapsed() {
  return S.elapsed + (S.running && !S.frozen ? (performance.now() - S.startedAt) / 1000 : 0);
}
function say(msg, cls) {
  const el = $("footMsg"); el.textContent = msg; el.className = cls || "";
}
function updateHUD() {
  const found = S.found[S.scene].size, left = 7 - found;
  $("sceneName").textContent = SCENES[S.scene].name;
  $("counter").innerHTML = `Found <b>${found}</b> of 7 — <b>${left} remaining</b>`;
  $("dots").innerHTML = Array.from({ length: 7 }, (_, i) =>
    `<i class="${i < found ? "on" : ""}"></i>`).join("");
  $("score").textContent = S.score;
  $("mistakes").textContent = S.mistakes;
  /* Display-only in shot modes (never persisted): a plausible best score. */
  $("best").textContent = shot ? Math.max(best, 1240) : best;
  $("hintsLeft").textContent = S.hintsLeft;
  $("timer").textContent = fmt(nowElapsed());
  document.querySelectorAll(".tab").forEach((b, i) => {
    b.classList.toggle("active", i === S.scene);
    b.classList.toggle("done", S.done[i]);
    b.textContent = `${i + 1} · ${SCENES[i].short}${S.done[i] ? " ✓" : ""}`;
  });
  $("soundBtn").textContent = S.muted ? "🔇" : "🔊";
  $("zoomBtn").classList.toggle("on", S.zoomToggle);
}

/* ================= game flow ================= */
function showOverlay(kind, title, text, btn, stars, tiny) {
  S.overlay = kind;
  const ov = $("overlay");
  ov.classList.remove("hidden");
  if (shot) { ov.style.transition = "none"; ov.style.display = ""; ov.style.opacity = "1"; }
  $("ovTitle").textContent = title;
  $("ovText").textContent = text;
  $("ovBtn").textContent = btn;
  $("ovTiny").textContent = tiny || "";
  $("ovStars").innerHTML = stars == null ? "" :
    [0, 1, 2].map(i => `<span class="${i < stars ? "" : "dim"}">★</span>`).join("");
  document.querySelector(".how").style.display = kind === "start" ? "" : "none";
}
function hideOverlay() {
  S.overlay = "none";
  const ov = $("overlay");
  ov.classList.add("hidden");
  /* In shot modes hide instantly with display:none — no opacity fade can be
     caught mid-transition, even under headless virtual time. */
  if (shot) { ov.style.transition = "none"; ov.style.display = "none"; ov.style.opacity = "0"; }
}

function startScene(i, keepScore) {
  S.scene = i;
  S.found[i] = new Set();
  S.done[i] = false;
  S.mistakes = 0; S.hintsLeft = 3; S.hintsUsed = 0;
  if (!keepScore) S.score = 0;
  S.sceneScoreStart = S.score;
  S.elapsed = 0; S.running = true; S.frozen = false; S.startedAt = performance.now();
  S.ripples = []; S.pulses = []; S.hintPulse = null;
  S.reticle = { panel: 0, x: 294, y: 264, show: false };
  hideOverlay();
  say(`Scene ${i + 1}: ${SCENES[i].short}. Seven differences hide between the twins — good hunting!`);
  updateHUD();
}
function starsFor() {
  const secs = nowElapsed();
  let s = 3;
  if (S.mistakes >= 2 || S.hintsUsed >= 1 || secs > 150) s = 2;
  if (S.mistakes >= 5 || S.hintsUsed >= 3 || secs > 300) s = 1;
  return s;
}
function completeScene() {
  S.done[S.scene] = true;
  const secs = nowElapsed();
  const bonus = Math.max(0, 300 - Math.floor(secs) * 2);
  S.score += bonus;
  S.running = false; S.elapsed = secs;
  sfxWin();
  const allDone = S.done.every(Boolean);
  if (allDone) {
    if (S.score > best) { best = S.score; try { localStorage.setItem("mmt-best", best); } catch (e) {} }
    showOverlay("grand", "🏆 All Twins Unmasked!",
      `You found all 21 differences across the market, the cove and the glasshouse. Final score: ${S.score} points (time bonus +${bonus}). Best score: ${best}.`,
      "↺  Play Again", starsFor(), "The moon approves of your sharp eyes.");
  } else {
    const next = S.done.findIndex(d => !d);
    showOverlay("complete", `✦ ${SCENES[S.scene].short} Complete!`,
      `All 7 differences found in ${fmt(secs)} with ${S.mistakes} mistake${S.mistakes === 1 ? "" : "s"} and ${S.hintsUsed} hint${S.hintsUsed === 1 ? "" : "s"}. Time bonus +${bonus}. Score so far: ${S.score}.`,
      `Next Scene · ${SCENES[next].short}  →`, starsFor(),
      `${S.done.filter(Boolean).length} of 3 scenes complete`);
  }
  updateHUD();
}
function markAt(panel, x, y) {
  if (S.overlay !== "none" || S.done[S.scene]) return;
  const diffs = SCENES[S.scene].diffs;
  let hit = -1, hitDist = 1e9;
  diffs.forEach((d, i) => {
    const dist = Math.hypot(x - d.x, y - d.y);
    if (dist <= d.r && dist < hitDist) { hit = i; hitDist = dist; }
  });
  if (hit >= 0 && !S.found[S.scene].has(hit)) {
    S.found[S.scene].add(hit);
    S.score += 100;
    S.pulses.push({ i: hit, at: performance.now() });
    sfxFound();
    const left = 7 - S.found[S.scene].size;
    say(left ? `Found it — ${diffs[hit].label}! ${left} remaining.` : `Found it — ${diffs[hit].label}! That was the last one!`, "good");
    updateHUD();
    if (left === 0) setTimeout(completeScene, 650);
  } else if (hit >= 0) {
    S.pulses.push({ i: hit, at: performance.now() });
    tone(660, 0.12, "sine", 0.06);
    say(`Already found — ${diffs[hit].label}. Keep looking!`);
  } else {
    S.mistakes++;
    S.score = Math.max(S.sceneScoreStart, S.score - 25);
    S.ripples.push({ panel, x, y, at: performance.now() });
    sfxBad();
    cv.classList.remove("shake"); void cv.offsetWidth; cv.classList.add("shake");
    say("Not there — the twins match at that spot. −25 points.", "bad");
    updateHUD();
  }
}
function useHint() {
  if (S.overlay !== "none" || S.done[S.scene]) return;
  if (S.hintsLeft <= 0) { say("No hints left in this scene — trust your eyes!", "bad"); return; }
  const unfound = SCENES[S.scene].diffs.map((d, i) => i).filter(i => !S.found[S.scene].has(i));
  if (!unfound.length) return;
  const pick = unfound[Math.floor(Math.random() * unfound.length)];
  S.hintsLeft--; S.hintsUsed++;
  S.score = Math.max(S.sceneScoreStart, S.score - 40);
  S.hintPulse = { i: pick, at: performance.now() };
  tone(1175, 0.2, "triangle", 0.09);
  say(`Hint: watch the teal rings… (${S.hintsLeft} hints left, −40 points)`);
  updateHUD();
}

/* ================= input ================= */
function canvasPos(e) {
  const r = cv.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (cv.width / r.width),
    y: (e.clientY - r.top) * (cv.height / r.height),
  };
}
cv.addEventListener("pointermove", e => { S.mouse = canvasPos(e); });
cv.addEventListener("pointerleave", () => { S.mouse = null; });
cv.addEventListener("pointerdown", e => {
  cv.focus();
  const p = canvasPos(e);
  for (const panel of [0, 1]) {
    const x = p.x - PANEL_X[panel], y = p.y - TOP;
    if (x >= 0 && x <= PANEL_W && y >= 0 && y <= PANEL_H) { markAt(panel, x, y); return; }
  }
});
$("hintBtn").addEventListener("click", useHint);
$("zoomBtn").addEventListener("click", () => { S.zoomToggle = !S.zoomToggle; updateHUD(); cv.focus(); });
$("soundBtn").addEventListener("click", () => { S.muted = !S.muted; updateHUD(); });
$("restartBtn").addEventListener("click", () => startScene(S.scene, true));
document.querySelectorAll(".tab").forEach(b =>
  b.addEventListener("click", () => startScene(+b.dataset.scene, true)));
$("ovBtn").addEventListener("click", () => {
  if (S.overlay === "start") startScene(0, false);
  else if (S.overlay === "complete") startScene(S.done.findIndex(d => !d), true);
  else if (S.overlay === "grand") { S.done = [false, false, false]; startScene(0, false); }
  cv.focus();
});
window.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (e.key === "Shift") S.shiftDown = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  if (S.overlay !== "none") {
    if (k === "enter" || k === " ") $("ovBtn").click();
    return;
  }
  const step = e.shiftKey ? 4 : 15, r = S.reticle;
  const move = (dx, dy) => {
    r.show = true;
    r.x += dx * step; r.y += dy * step;
    if (r.x > PANEL_W && r.panel === 0) { r.panel = 1; r.x -= PANEL_W; }
    if (r.x < 0 && r.panel === 1) { r.panel = 0; r.x += PANEL_W; }
    r.x = Math.max(6, Math.min(PANEL_W - 6, r.x));
    r.y = Math.max(6, Math.min(PANEL_H - 6, r.y));
  };
  if (k === "arrowleft" || k === "a") move(-1, 0);
  else if (k === "arrowright" || k === "d") move(1, 0);
  else if (k === "arrowup" || k === "w") move(0, -1);
  else if (k === "arrowdown" || k === "s") move(0, 1);
  else if (k === "enter" || k === " ") { r.show = true; markAt(r.panel, r.x, r.y); }
  else if (k === "h") useHint();
  else if (k === "r") startScene(S.scene, true);
  else if (k === "m") { S.muted = !S.muted; updateHUD(); }
  else if (k === "1" || k === "2" || k === "3") startScene(+k - 1, true);
});
window.addEventListener("keyup", e => { if (e.key === "Shift") S.shiftDown = false; });

/* ================= screenshot modes (deterministic) ================= */
function applyShot() {
  const presets = {
    play:  { scene: 0, found: [1, 4, 6], score: 275, mistakes: 1, hints: 3, time: 83 },
    market:{ scene: 0, found: [1, 4, 6], score: 275, mistakes: 1, hints: 3, time: 83 },
    cove:  { scene: 1, found: [0, 4],    score: 200, mistakes: 0, hints: 3, time: 47 },
    glass: { scene: 2, found: [0, 2, 5, 6], score: 375, mistakes: 1, hints: 2, time: 125 },
    win:   { scene: 0, found: [0, 1, 2, 3, 4, 5, 6], score: 856, mistakes: 1, hints: 2, time: 118 },
  };
  const p = presets[shot];
  if (!p) return false;
  S.scene = p.scene;
  S.found[p.scene] = new Set(p.found);
  S.score = p.score; S.sceneScoreStart = 0;
  S.mistakes = p.mistakes; S.hintsLeft = p.hints; S.hintsUsed = 3 - p.hints;
  S.elapsed = p.time; S.running = false; S.frozen = true;
  hideOverlay();
  if (shot === "win") {
    S.done[0] = true;
    showOverlay("complete", "✦ Market Complete!",
      "All 7 differences found in 01:58 with 1 mistake and 1 hint. Time bonus +64. Score so far: 856.",
      "Next Scene · Cove  →", 2, "1 of 3 scenes complete");
    say("All 7 differences found — the market twins are unmasked!", "good");
  } else {
    const left = 7 - p.found.length;
    say(`Found ${p.found.length} of 7 — ${left} remaining. Click either twin where the pictures differ.`, "good");
  }
  updateHUD();
  return true;
}

/* ================= boot + loop ================= */
if (!applyShot()) {
  S.elapsed = 0; S.running = false;
  showOverlay("start", "Moonlit Market Twins",
    "Two pictures, seven secrets. Compare the twins panel by panel and click every difference you find — a missing lantern, a changed colour, a cat that moved. Three scenes await: the night market, the lighthouse cove, and the glasshouse garden.",
    "▶  Play", null, "100 pts per find · −25 per mistake · hints cost 40");
  updateHUD();
}
let lastHudSecond = -1;
function frame(now) {
  const t = shot ? 1.35 : now / 1000;   // frozen, deterministic instant for screenshots
  drawAll(t);
  const sec = Math.floor(nowElapsed());
  if (sec !== lastHudSecond) { lastHudSecond = sec; $("timer").textContent = fmt(nowElapsed()); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
