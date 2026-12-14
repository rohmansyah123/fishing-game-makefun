// Cloudhook — fishing the sea of clouds.
// You stand on a floating island and cast into a sea of cloud. Your hook sinks
// through four layers — Mist, Rain, Storm, Starlight Deep — and the layer you
// fish decides what bites: deeper layers hold rarer, richer fish that fight
// far harder on the way up. Weather rolls over the islands, contracts pay
// bonuses, and a journal of 36 sky species waits to be filled.

import { SPECIES, ISLANDS, WEATHERS, GEAR, LAYERS, RARITY, TREASURES } from './data.js';
import { ensureAudio, setMuted, isMuted, setWind, sfx } from './audio.js';

const W = 1280, H = 720;
const SURFACE = 420;                 // top of the cloud sea
const depthY = (d) => SURFACE + d * 3; // depth 0..100 -> y 420..720
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
document.body.classList.remove('no-js');

// ---------- seeded rng (deterministic for screenshots / shot modes) ----------
const params = new URLSearchParams(location.search);
let seed = (parseInt(params.get('seed') || '7', 10) >>> 0) || 7;
function rnd() {
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const rr = (a, b) => a + rnd() * (b - a);
const ri = (a, b) => Math.floor(rr(a, b + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- save ----------
const SAVE_KEY = 'cloudhook-save-v1';
const freshSave = () => ({
  coins: 60, xp: 0, level: 1, island: 0, unlocked: [true, false, false, false, false, false],
  gear: { rod: 0, line: 0, lure: 0, charm: 0 },
  owned: { rod: [true], line: [true], lure: [true], charm: [true] },
  dex: {}, quests: [], stats: { caught: 0, escaped: 0, snapped: 0, bestKg: 0, earned: 0 },
});
let S = freshSave();
try {
  const raw = localStorage.getItem(SAVE_KEY);
  if (raw) S = Object.assign(freshSave(), JSON.parse(raw));
} catch (e) { /* private mode: play unsaved */ }
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) {} }
const gearOf = (kind) => GEAR[kind][S.gear[kind]];

// ---------- game state ----------
const G = {
  screen: 'title',          // title | map | fish | journal | shop | help
  phase: 'aim',             // aim | charging | flying | sinking | bite | reeling | card
  time: 0, dayT: 0.32,      // day cycle 0..1
  weather: WEATHERS[0], weatherT: 30, flash: 0,
  aimAngle: -0.62, power: 0, powerDir: 1,
  bobber: null, hook: null, targetDepth: 18,
  shadows: [], nibbleT: 0, biteT: 0, biteFish: null,
  fight: null, card: null, toast: null, streak: 0,
  mouse: { x: 900, y: 300, down: false },
  keys: {}, buttons: [], shopTab: 'rod', journalSel: -1,
  particles: [], ripples: [], birds: [], motes: [],
  message: '', messageT: 0,
};
for (let i = 0; i < 70; i++) G.motes.push({ x: rr(0, W), y: rr(SURFACE, H), r: rr(1, 3), s: rr(2, 9), ph: rr(0, 6.28) });
for (let i = 0; i < 5; i++) G.birds.push({ x: rr(0, W), y: rr(60, 220), s: rr(14, 30), ph: rr(0, 6.28) });

function toast(text, color = '#ffd166') { G.toast = { text, color, t: 3.2 }; }
function say(text) { G.message = text; G.messageT = 4; }

// ---------- weather ----------
const WEATHER_WEIGHTS = [
  [46, 30, 18, 3, 3], [22, 24, 42, 8, 4], [10, 18, 30, 38, 4],
  [34, 34, 14, 8, 10], [26, 16, 10, 6, 42], [30, 20, 16, 14, 20],
];
function rollWeather() {
  const w = WEATHER_WEIGHTS[S.island];
  let total = w.reduce((a, b) => a + b, 0) * gearOf('charm').weatherLuck;
  let roll = rnd() * total;
  for (let i = 0; i < WEATHERS.length; i++) {
    const luck = (WEATHERS[i].id === 'storm' || WEATHERS[i].id === 'aurora') ? gearOf('charm').weatherLuck : 1;
    roll -= w[i] * luck;
    if (roll <= 0) { G.weather = WEATHERS[i]; break; }
  }
  G.weatherT = rr(38, 68);
  setWind(G.weather.wind);
  if (G.weather.id === 'storm') { sfx.thunder(); G.flash = 0.5; }
  say(`Weather turns: ${G.weather.name}${G.weather.valueMul > 1 ? ` — catches worth ×${G.weather.valueMul}` : ''}`);
}

// ---------- quests ----------
function newQuest() {
  const kind = pick(['species', 'rarity', 'layer', 'earn']);
  if (kind === 'species') {
    const pool = SPECIES.filter((f) => f.islands.includes(S.island) && f.rarity <= 2);
    const f = pick(pool.length ? pool : SPECIES);
    const n = ri(2, 4);
    return { kind, species: f.name, need: n, have: 0, reward: Math.round(f.coins * n * 0.9) + 30,
      text: `Catch ${n} × ${f.name}` };
  }
  if (kind === 'rarity') {
    const r = ri(1, 3); const n = ri(1, 3);
    return { kind, rarity: r, need: n, have: 0, reward: 90 + r * 140,
      text: `Catch ${n} fish of ${RARITY[r].name} rarity or better` };
  }
  if (kind === 'layer') {
    const l = ri(1, 3); const n = ri(1, 3);
    return { kind, layer: l, need: n, have: 0, reward: 70 + l * 110,
      text: `Catch ${n} fish from the ${LAYERS[l].name} layer or deeper` };
  }
  const n = ri(3, 6) * 100;
  return { kind, need: n, have: 0, reward: Math.round(n * 0.35),
    text: `Earn ${n} coins from catches` };
}
function ensureQuests() {
  while (S.quests.length < 3) S.quests.push(newQuest());
}
function questProgress(fish, value) {
  let changed = false;
  for (let i = 0; i < S.quests.length; i++) {
    const q = S.quests[i];
    let gain = 0;
    if (q.kind === 'species' && fish && fish.name === q.species) gain = 1;
    if (q.kind === 'rarity' && fish && fish.rarity >= q.rarity) gain = 1;
    if (q.kind === 'layer' && fish && fish.layer >= q.layer) gain = 1;
    if (q.kind === 'earn') gain = value;
    if (gain > 0) {
      q.have += gain; changed = true;
      if (q.have >= q.need) {
        S.coins += q.reward; gainXp(25);
        toast(`Contract complete: +${q.reward} coins`, '#7fe0a8');
        sfx.quest();
        S.quests[i] = newQuest();
      }
    }
  }
  if (changed) save();
}
function gainXp(n) {
  S.xp += n;
  const need = 80 + (S.level - 1) * 70;
  if (S.xp >= need) {
    S.xp -= need; S.level++;
    const bonus = 50 * S.level;
    S.coins += bonus;
    toast(`Level ${S.level}! Bonus ${bonus} coins`, '#ffd166');
    sfx.quest();
  }
}

// ---------- fish picking ----------
function layerOfDepth(d) {
  for (let i = 0; i < LAYERS.length; i++) if (d < LAYERS[i].depth[1]) return i;
  return 3;
}
function pickSpecies(depth, castX) {
  const layer = layerOfDepth(depth);
  const luck = gearOf('lure').luck * G.weather.luckMul * (0.85 + (castX - 380) / 800 * 0.5);
  const pool = SPECIES.filter((f) => f.islands.includes(S.island) && Math.abs(f.layer - layer) <= 1);
  let total = 0;
  const weights = pool.map((f) => {
    let w = RARITY[f.rarity].weight * Math.pow(luck, f.rarity * 0.85);
    if (f.layer !== layer) w *= 0.22;
    total += w; return w;
  });
  let roll = rnd() * total;
  for (let i = 0; i < pool.length; i++) { roll -= weights[i]; if (roll <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
function rollWeight(f) {
  const t = Math.pow(rnd(), 1.6);
  return f.kg[0] + (f.kg[1] - f.kg[0]) * t;
}

// ---------- drawing helpers ----------
function rrPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function text(str, x, y, size = 16, color = '#fff', align = 'left', font = 'Georgia', weight = '') {
  ctx.font = `${weight} ${size}px ${font}, serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function alpha(hex, a) {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}

// A painted fish, facing right, centred on (0,0), length ~2*len.
function drawFish(f, len, opts = {}) {
  const { silhouette = false, wiggle = 0, alpha: a = 1 } = opts;
  const body = silhouette ? 'rgba(10,18,38,0.85)' : f.body;
  const fin = silhouette ? 'rgba(10,18,38,0.85)' : f.fin;
  ctx.save();
  ctx.globalAlpha = a;
  if (!silhouette && (f.pattern === 'glow' || f.rarity >= 3)) {
    ctx.shadowColor = f.fin; ctx.shadowBlur = 18;
  }
  const h = len * 0.42;
  const sway = Math.sin(wiggle) * len * 0.08;
  // tail
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.82, 0);
  ctx.quadraticCurveTo(-len * 1.35, -h * 1.15 + sway, -len * 1.28, sway * 1.6);
  ctx.quadraticCurveTo(-len * 1.35, h * 1.15 + sway, -len * 0.82, 0);
  ctx.fill();
  // dorsal + pectoral fins
  ctx.beginPath();
  ctx.moveTo(-len * 0.25, -h * 0.8);
  ctx.quadraticCurveTo(len * 0.05, -h * 1.7, len * 0.38, -h * 0.72);
  ctx.quadraticCurveTo(len * 0.05, -h * 0.95, -len * 0.25, -h * 0.8);
  ctx.fill();
  // body
  const grad = ctx.createLinearGradient(0, -h, 0, h);
  grad.addColorStop(0, silhouette ? body : mix(f.body, '#ffffff', 0.35));
  grad.addColorStop(0.55, body);
  grad.addColorStop(1, silhouette ? body : mix(f.body, '#1c2b4a', 0.35));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-len, sway * 0.4);
  ctx.quadraticCurveTo(-len * 0.2, -h * 1.25, len * 0.55, -h * 0.72);
  ctx.quadraticCurveTo(len * 1.05, -h * 0.25, len, 0);
  ctx.quadraticCurveTo(len * 1.05, h * 0.25, len * 0.55, h * 0.72);
  ctx.quadraticCurveTo(-len * 0.2, h * 1.25, -len, sway * 0.4);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (!silhouette) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = alpha(f.fin, 0.75);
    if (f.pattern === 'stripe') {
      for (let i = 0; i < 4; i++) {
        const x = -len * 0.55 + i * len * 0.34;
        ctx.beginPath();
        ctx.ellipse(x, 0, len * 0.09, h * 1.05, 0.25, 0, 6.29);
        ctx.fill();
      }
    } else if (f.pattern === 'band') {
      ctx.fillRect(-len * 0.1, -h * 1.3, len * 0.34, h * 2.6);
      ctx.fillRect(len * 0.55, -h * 1.3, len * 0.16, h * 2.6);
    } else if (f.pattern === 'spot') {
      for (let i = 0; i < 9; i++) {
        const x = -len * 0.7 + (i % 5) * len * 0.32;
        const y = ((i * 37) % 10 - 5) / 5 * h * 0.55;
        ctx.beginPath(); ctx.arc(x, y, len * 0.075, 0, 6.29); ctx.fill();
      }
    } else if (f.pattern === 'glow') {
      ctx.fillStyle = alpha(f.fin, 0.9);
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(-len * 0.6 + i * len * 0.3, Math.sin(i * 1.7) * h * 0.3, len * 0.06, 0, 6.29);
        ctx.fill();
      }
    }
    // belly light
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.beginPath();
    ctx.ellipse(len * 0.1, h * 0.55, len * 0.75, h * 0.5, 0, 0, 6.29);
    ctx.fill();
    ctx.restore();
    // gill + eye + mouth
    ctx.strokeStyle = alpha(f.fin, 0.8); ctx.lineWidth = Math.max(1.5, len * 0.035);
    ctx.beginPath();
    ctx.arc(len * 0.42, 0, h * 0.62, -1.1, 1.1);
    ctx.stroke();
    ctx.fillStyle = '#10203c';
    ctx.beginPath(); ctx.arc(len * 0.68, -h * 0.22, Math.max(2, len * 0.07), 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(len * 0.70, -h * 0.26, Math.max(0.8, len * 0.025), 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(16,32,60,0.55)'; ctx.lineWidth = Math.max(1.2, len * 0.03);
    ctx.beginPath();
    ctx.arc(len * 0.88, h * 0.12, len * 0.1, 0.4, 2.2);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------- scenery ----------
function skyColors() {
  const isl = ISLANDS[S.island];
  // dayT: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 night
  const night = clamp(Math.sin((G.dayT - 0.5) * Math.PI * 2) * -0.5 + 0.5, 0, 1);
  const duskGlow = Math.exp(-Math.pow((G.dayT - 0.5) * 6, 2)) + Math.exp(-Math.pow(G.dayT * 6, 2));
  return { isl, night, duskGlow: clamp(duskGlow, 0, 1) };
}
function drawSky() {
  const { isl, night, duskGlow } = skyColors();
  const g = ctx.createLinearGradient(0, 0, 0, SURFACE + 40);
  g.addColorStop(0, mix(isl.sky[0], '#060b1e', night * 0.55));
  g.addColorStop(0.72, mix(isl.sky[1], '#1a2447', night * 0.5));
  g.addColorStop(1, mix(isl.cloud, '#2c3a63', night * 0.45));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, SURFACE + 2);
  // stars
  const starA = clamp(night - 0.25, 0, 0.9) + (S.island >= 4 ? 0.35 : 0);
  if (starA > 0.03) {
    for (let i = 0; i < 130; i++) {
      const x = (i * 173.3) % W, y = (i * 97.7) % 360;
      const tw = 0.5 + 0.5 * Math.sin(G.time * 2 + i * 1.7);
      ctx.fillStyle = `rgba(255,246,220,${(starA * tw * 0.85).toFixed(3)})`;
      ctx.fillRect(x, y, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
    }
  }
  // sun / moon
  const sunA = G.dayT * Math.PI * 2 - Math.PI / 2;
  const sx = W * 0.72 + Math.cos(sunA) * 260, sy = 300 + Math.sin(sunA) * 240;
  if (sy < SURFACE + 30) {
    const sg = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
    sg.addColorStop(0, `rgba(255,224,150,${0.75 * (1 - night)})`);
    sg.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 140, sy - 140, 280, 280);
    ctx.fillStyle = mix('#fff3c9', '#f7b267', duskGlow);
    ctx.beginPath(); ctx.arc(sx, sy, 30, 0, 6.29); ctx.fill();
  }
  const mx = W * 0.72 - Math.cos(sunA) * 260, my = 300 - Math.sin(sunA) * 240;
  if (my < SURFACE) {
    ctx.fillStyle = `rgba(240,244,255,${0.35 + night * 0.6})`;
    ctx.beginPath(); ctx.arc(mx, my, 21, 0, 6.29); ctx.fill();
    ctx.fillStyle = mix(isl.sky[0], '#060b1e', night * 0.55);
    ctx.beginPath(); ctx.arc(mx + 9, my - 5, 18, 0, 6.29); ctx.fill();
  }
  // aurora ribbons
  if (G.weather.id === 'aurora' || S.island === 4) {
    const base = G.weather.id === 'aurora' ? 0.34 : 0.16;
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = 0; x <= W; x += 24) {
        const y = 66 + band * 34 + Math.sin(x * 0.006 + G.time * 0.35 + band * 1.6) * 26
          + Math.sin(x * 0.017 - G.time * 0.6) * 9;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${band === 1 ? '199,146,255' : '127,224,212'},${base - band * 0.07})`;
      ctx.lineWidth = 26 - band * 6;
      ctx.stroke();
    }
  }
  // distant floating islands (parallax silhouettes)
  const drift = (G.time * 4) % 1600;
  const bgIslands = [
    { x: 880, y: 150, s: 1.15 }, { x: 1120, y: 250, s: 0.8 }, { x: 560, y: 105, s: 0.62 },
    { x: 300, y: 205, s: 0.5 }, { x: 1240, y: 120, s: 0.55 }, { x: 60, y: 120, s: 0.7 },
  ];
  for (const b of bgIslands) {
    let x = b.x - drift * 0.14 * b.s;
    x = ((x % 1500) + 1500) % 1500 - 110;
    drawIslandShape(x, b.y + Math.sin(G.time * 0.4 + b.x) * 4, 120 * b.s, 0.34 + b.s * 0.22, true);
  }
  // birds
  ctx.strokeStyle = 'rgba(20,32,58,0.65)';
  ctx.lineWidth = 2;
  for (const b of G.birds) {
    b.x += b.s * 0.016; if (b.x > W + 30) { b.x = -30; b.y = rr(50, 220); }
    const flap = Math.sin(G.time * 7 + b.ph) * 4;
    ctx.beginPath();
    ctx.moveTo(b.x - 8, b.y + flap);
    ctx.quadraticCurveTo(b.x - 2, b.y - 3, b.x, b.y);
    ctx.quadraticCurveTo(b.x + 2, b.y - 3, b.x + 8, b.y + flap);
    ctx.stroke();
  }
}
function drawIslandShape(x, y, w, a, silhouette = false) {
  const isl = ISLANDS[S.island];
  ctx.save();
  ctx.globalAlpha = a;
  // rock underside
  const rock = ctx.createLinearGradient(0, y, 0, y + w * 0.85);
  rock.addColorStop(0, silhouette ? '#22355c' : '#6b5847');
  rock.addColorStop(1, silhouette ? '#141f3a' : '#3d2f2a');
  ctx.fillStyle = rock;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.quadraticCurveTo(x - w * 0.34, y + w * 0.5, x - w * 0.05, y + w * 0.88);
  ctx.quadraticCurveTo(x + w * 0.1, y + w * 0.55, x + w * 0.3, y + w * 0.34);
  ctx.quadraticCurveTo(x + w * 0.46, y + w * 0.16, x + w / 2, y);
  ctx.closePath(); ctx.fill();
  // strata lines
  ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 2;
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x - w * (0.5 - i * 0.09), y + w * 0.16 * i);
    ctx.quadraticCurveTo(x, y + w * (0.16 * i + 0.07), x + w * (0.5 - i * 0.1), y + w * 0.13 * i);
    ctx.stroke();
  }
  // grass cap
  const grass = ctx.createLinearGradient(0, y - w * 0.14, 0, y + 4);
  grass.addColorStop(0, silhouette ? '#2c4a6e' : mix(isl.accent, '#4f9e5f', 0.55));
  grass.addColorStop(1, silhouette ? '#22355c' : '#3c7a4a');
  ctx.fillStyle = grass;
  ctx.beginPath();
  ctx.ellipse(x, y, w / 2, w * 0.13, 0, Math.PI, 0);
  ctx.quadraticCurveTo(x, y + w * 0.1, x - w / 2, y);
  ctx.fill();
  if (!silhouette) {
    // tree
    const tx = x - w * 0.3, ty = y - w * 0.1;
    ctx.strokeStyle = '#4a3428'; ctx.lineWidth = w * 0.035; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo(tx + w * 0.03, ty - w * 0.22, tx - w * 0.02, ty - w * 0.34);
    ctx.stroke();
    ctx.lineWidth = w * 0.02;
    ctx.beginPath();
    ctx.moveTo(tx, ty - w * 0.2);
    ctx.quadraticCurveTo(tx + w * 0.14, ty - w * 0.3, tx + w * 0.2, ty - w * 0.26);
    ctx.stroke();
    const sway = Math.sin(G.time * 0.9) * 2;
    for (const [ox, oy, r] of [[-0.05, -0.42, 0.17], [0.1, -0.34, 0.13], [-0.16, -0.32, 0.12], [0.02, -0.3, 0.15]]) {
      const cg = ctx.createRadialGradient(tx + ox * w + sway, ty + oy * w, 2, tx + ox * w + sway, ty + oy * w, r * w);
      cg.addColorStop(0, mix(isl.accent, '#7fc97f', 0.4));
      cg.addColorStop(1, '#2f6b3e');
      ctx.fillStyle = cg;
      ctx.beginPath(); ctx.arc(tx + ox * w + sway, ty + oy * w, r * w, 0, 6.29); ctx.fill();
    }
    // flowers
    for (let i = 0; i < 26; i++) {
      const fx = x - w * 0.46 + ((i * 67) % 100) / 100 * w * 0.92;
      const fy = y - Math.sin(((i * 67) % 100) / 100 * Math.PI) * w * 0.1 + ((i * 31) % 7) - 3;
      ctx.fillStyle = ['#ffd166', '#ff9ecb', '#ffffff', isl.accent][i % 4];
      ctx.beginPath(); ctx.arc(fx, fy, 2.2, 0, 6.29); ctx.fill();
    }
    // lantern post
    const lx = x + w * 0.42;
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(lx, y - 2); ctx.lineTo(lx, y - 52); ctx.lineTo(lx + 16, y - 52); ctx.stroke();
    const flick = 0.85 + Math.sin(G.time * 9) * 0.15;
    const lg = ctx.createRadialGradient(lx + 16, y - 42, 2, lx + 16, y - 42, 44);
    lg.addColorStop(0, `rgba(255,205,110,${0.75 * flick})`);
    lg.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 30, y - 88, 92, 92);
    ctx.fillStyle = '#ffca7a';
    rrPath(lx + 9, y - 50, 14, 17, 3); ctx.fill();
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 2;
    rrPath(lx + 9, y - 50, 14, 17, 3); ctx.stroke();
  }
  ctx.restore();
}
function drawCloudSea() {
  const isl = ISLANDS[S.island];
  const { night } = skyColors();
  // cross-section bands
  const bandCols = [
    mix(isl.cloud, isl.deep, 0.25), mix(isl.cloud, isl.deep, 0.48),
    mix(isl.deep, '#101c3d', 0.35), mix(isl.deep, '#04061a', 0.72),
  ];
  for (let i = 0; i < 4; i++) {
    const y0 = depthY(LAYERS[i].depth[0]), y1 = depthY(LAYERS[i].depth[1]);
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, bandCols[i]);
    g.addColorStop(1, i < 3 ? bandCols[i + 1] : bandCols[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, W, y1 - y0 + 1);
    if (i > 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(0, y0, W, 1.5);
    }
  }
  // god rays
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 5; i++) {
    const x = 420 + i * 190 + Math.sin(G.time * 0.16 + i * 2.1) * 40;
    const g = ctx.createLinearGradient(0, SURFACE, 0, H);
    g.addColorStop(0, `rgba(255,240,200,${0.10 * (1 - night * 0.6)})`);
    g.addColorStop(1, 'rgba(255,240,200,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x, SURFACE); ctx.lineTo(x + 54, SURFACE);
    ctx.lineTo(x + 130, H); ctx.lineTo(x - 30, H);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // drifting cloud puffs inside the sea
  for (let i = 0; i < 42; i++) {
    const layer = i % 4;
    const yBase = depthY(LAYERS[layer].depth[0]) + ((i * 53) % 60);
    const speed = 6 + layer * 3;
    let x = ((i * 211 + G.time * speed) % (W + 260)) - 130;
    const r = 34 + (i % 5) * 13;
    ctx.fillStyle = `rgba(255,255,255,${0.10 - layer * 0.018})`;
    ctx.beginPath();
    ctx.ellipse(x, yBase + Math.sin(G.time * 0.5 + i) * 3, r * 1.7, r * 0.42, 0, 0, 6.29);
    ctx.fill();
  }
  // motes / bubbles
  for (const m of G.motes) {
    m.y -= m.s * 0.016; m.x += Math.sin(G.time + m.ph) * 0.14;
    if (m.y < SURFACE + 4) { m.y = H - 4; m.x = rr(0, W); }
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 6.29); ctx.fill();
  }
  // surface waves (3 foam layers)
  const windAmp = 2 + G.weather.wind * 7;
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    ctx.moveTo(0, SURFACE + layer * 7);
    for (let x = 0; x <= W; x += 16) {
      const y = SURFACE + layer * 7
        + Math.sin(x * 0.014 + G.time * (1.1 + layer * 0.35)) * windAmp
        + Math.sin(x * 0.045 - G.time * 1.7) * windAmp * 0.4;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, SURFACE + 34); ctx.lineTo(0, SURFACE + 34);
    ctx.closePath();
    ctx.fillStyle = layer === 0
      ? mix(isl.cloud, '#ffffff', 0.45)
      : `rgba(255,255,255,${0.34 - layer * 0.11})`;
    ctx.fill();
  }
  // ripples
  for (const r of G.ripples) {
    ctx.strokeStyle = `rgba(255,255,255,${(0.55 * (1 - r.t / r.life)).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(r.x, SURFACE + 4, 8 + r.t * 46, 2.5 + r.t * 9, 0, 0, 6.29);
    ctx.stroke();
  }
  // layer labels on the right
  for (let i = 0; i < 4; i++) {
    const y = depthY((LAYERS[i].depth[0] + LAYERS[i].depth[1]) / 2);
    text(LAYERS[i].name.toUpperCase(), W - 14, y, 12, 'rgba(255,255,255,0.5)', 'right', 'Georgia', 'bold');
    text(`×${LAYERS[i].valueMul}`, W - 14, y + 15, 11, 'rgba(255,209,102,0.65)', 'right');
  }
}
function drawWeatherFx() {
  const id = G.weather.id;
  if (id === 'rain' || id === 'storm') {
    const n = id === 'storm' ? 190 : 110;
    const slant = id === 'storm' ? 9 : 4;
    ctx.strokeStyle = 'rgba(190,220,255,0.5)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const x = ((i * 137.5 + G.time * 260) % (W + 60)) - 30;
      const y = ((i * 211.3 + G.time * 640) % (SURFACE + 60)) - 30;
      ctx.moveTo(x, y);
      ctx.lineTo(x - slant, y + 17);
    }
    ctx.stroke();
    if (id === 'storm' && rnd() < 0.006) { G.flash = 0.55; sfx.thunder(); }
  }
  if (G.flash > 0.01) {
    ctx.fillStyle = `rgba(230,238,255,${(G.flash * 0.5).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
    G.flash *= 0.82;
  }
  // wind-blown petals / embers
  const petalCol = S.island === 3 ? '255,167,66' : S.island === 5 ? '220,238,255' : '255,183,213';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 173 + G.time * (26 + G.weather.wind * 90)) % (W + 40)) - 20;
    const y = 120 + ((i * 89) % 300) + Math.sin(G.time * 1.6 + i * 2.3) * 16;
    ctx.fillStyle = `rgba(${petalCol},0.75)`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(G.time * 2 + i);
    ctx.beginPath(); ctx.ellipse(0, 0, 4.4, 2.2, 0, 0, 6.29); ctx.fill();
    ctx.restore();
  }
}
const FISHER = { x: 196, y: 372 };
function rodTip() {
  const bend = G.phase === 'reeling' && G.fight ? G.fight.tension / 100 * 26
    : G.phase === 'charging' ? G.power * 16 : 4;
  const ang = G.phase === 'aim' || G.phase === 'charging' ? G.aimAngle : -0.5;
  return {
    x: FISHER.x + 26 + Math.cos(ang) * 118,
    y: FISHER.y - 58 + Math.sin(ang) * 118 + bend,
    handX: FISHER.x + 26, handY: FISHER.y - 58,
  };
}
function drawFisher() {
  const { x, y } = FISHER;
  const bob = Math.sin(G.time * 1.8) * 1.6;
  ctx.save();
  ctx.translate(x, y + bob);
  // cloak
  const cloak = ctx.createLinearGradient(0, -78, 0, 6);
  cloak.addColorStop(0, '#3f6d8e'); cloak.addColorStop(1, '#274156');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(-17, 4);
  ctx.quadraticCurveTo(-20, -44, -8, -66);
  ctx.quadraticCurveTo(2, -80, 13, -68);
  ctx.quadraticCurveTo(21, -40, 18, 4);
  ctx.quadraticCurveTo(0, 10, -17, 4);
  ctx.fill();
  // scarf
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.ellipse(3, -62, 13, 6, 0.15, 0, 6.29); ctx.fill();
  const flutter = Math.sin(G.time * 5) * (2 + G.weather.wind * 5);
  ctx.beginPath();
  ctx.moveTo(-8, -60);
  ctx.quadraticCurveTo(-30 - G.weather.wind * 22, -56 + flutter, -40 - G.weather.wind * 30, -44 + flutter * 1.6);
  ctx.quadraticCurveTo(-26, -46, -9, -52);
  ctx.closePath(); ctx.fill();
  // head + hood
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(5, -72, 11, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#33597a';
  ctx.beginPath();
  ctx.arc(3, -74, 13.5, Math.PI * 0.75, Math.PI * 2.05);
  ctx.quadraticCurveTo(16, -66, 12, -60);
  ctx.quadraticCurveTo(2, -68, -9, -61);
  ctx.quadraticCurveTo(-11, -70, -8, -78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#10203c';
  ctx.beginPath(); ctx.arc(10, -71, 1.8, 0, 6.29); ctx.fill();
  // arm to rod handle
  ctx.strokeStyle = '#33597a'; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(8, -50); ctx.quadraticCurveTo(20, -52, 26, -58); ctx.stroke();
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(26, -58, 4.6, 0, 6.29); ctx.fill();
  ctx.restore();
  // rod
  const tip = rodTip();
  ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(FISHER.x + 8, FISHER.y - 44 + bob);
  ctx.quadraticCurveTo(
    (tip.handX + tip.x) / 2, (tip.handY + tip.y) / 2 - 12,
    tip.x, tip.y + bob);
  ctx.stroke();
  ctx.strokeStyle = '#8a6a4a'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(tip.handX, tip.handY + bob);
  ctx.quadraticCurveTo((tip.handX + tip.x) / 2, (tip.handY + tip.y) / 2 - 12, tip.x, tip.y + bob);
  ctx.stroke();
  return { tipX: tip.x, tipY: tip.y + bob };
}

// ---------- fishing ----------
function spawnShadows() {
  G.shadows = [];
  const n = ri(5, 8);
  for (let i = 0; i < n; i++) {
    const layer = pick([0, 0, 1, 1, 2, 2, 3]);
    const f = pickSpecies((LAYERS[layer].depth[0] + LAYERS[layer].depth[1]) / 2, rr(500, 1100));
    G.shadows.push({
      f, x: rr(430, 1210), depth: rr(LAYERS[layer].depth[0] + 3, LAYERS[layer].depth[1] - 3),
      dir: rnd() < 0.5 ? -1 : 1, speed: rr(14, 42), ph: rr(0, 6.28),
      len: 16 + f.rarity * 7 + rr(0, 10), interest: 0,
    });
  }
}
function startCast() {
  const tip = rodTip();
  const speed = (340 + G.power * 620) * Math.sqrt(gearOf('rod').power);
  G.bobber = {
    x: tip.x, y: tip.y,
    vx: Math.cos(G.aimAngle) * speed,
    vy: Math.sin(G.aimAngle) * speed,
    spin: 0,
  };
  G.phase = 'flying';
  sfx.cast();
}
function splashDown(x) {
  const castX = clamp(x, 400, 1210);
  G.hook = { x: castX, depth: 2, castX, jiggle: 0 };
  G.targetDepth = clamp(G.targetDepth, 6, gearOf('line').maxDepth);
  G.phase = 'sinking';
  G.nibbleT = rr(2.2, 5) / (gearOf('lure').bite * G.weather.biteMul);
  spawnShadows();
  G.ripples.push({ x: castX, t: 0, life: 1.4 });
  for (let i = 0; i < 22; i++) {
    G.particles.push({
      x: castX + rr(-6, 6), y: SURFACE, vx: rr(-46, 46), vy: rr(-150, -40),
      g: 340, life: rr(0.35, 0.7), t: 0, r: rr(1.4, 3.2), col: '255,255,255',
    });
  }
  sfx.splash();
  say(`Cast ${Math.round((castX - 380) / 8.3)} m out. Sink with W/S or mouse — deeper layer, stranger fish.`);
}
function triggerBite() {
  const depth = G.hook.depth;
  if (rnd() < 0.055) { // treasure: no fight, straight to a heavy reel
    const t = pick(TREASURES);
    G.fight = {
      treasure: t, fish: null, kg: rr(2, 9), dist: 55, tension: 18,
      stamina: 1, dashT: 99, dashing: 0, perfect: true, depth, castX: G.hook.castX,
    };
    G.phase = 'reeling';
    say('Something heavy and not alive… reel it in!');
    sfx.bite();
    return;
  }
  const f = pickSpecies(depth, G.hook.castX);
  G.biteFish = f;
  G.phase = 'bite';
  G.biteT = 0.95;
  G.ripples.push({ x: G.hook.x, t: 0, life: 1.1 });
  sfx.bite();
}
function hookFish() {
  const f = G.biteFish;
  const kg = rollWeight(f);
  const sizeT = (kg - f.kg[0]) / Math.max(0.01, f.kg[1] - f.kg[0]);
  G.fight = {
    fish: f, kg, dist: 78 + sizeT * 22, tension: 22,
    stamina: (0.55 + f.rarity * 0.34 + sizeT * 0.5) * LAYERS[f.layer].fightMul,
    dashT: rr(1.6, 3.2), dashing: 0, perfect: true,
    depth: G.hook.depth, castX: G.hook.castX, x: G.hook.x, ph: rr(0, 6.28),
  };
  G.phase = 'reeling';
  say(`${f.name} on! Hold to reel — ease off when it dashes and the line sings red.`);
}
function finishCatch() {
  const ft = G.fight;
  G.phase = 'card';
  if (ft.treasure) {
    const coins = Math.round(rr(ft.treasure.coins[0], ft.treasure.coins[1]) * gearOf('charm').value);
    S.coins += coins; S.stats.earned += coins;
    gainXp(14);
    questProgress(null, coins);
    G.card = { treasure: ft.treasure, coins, kg: ft.kg, lines: [['Recovered from the cloud sea', coins]] };
    sfx.catch(2); sfx.coin();
    save();
    return;
  }
  const f = ft.fish;
  const layerMul = LAYERS[layerOfDepth(ft.depth)].valueMul;
  let value = f.coins * (0.55 + ft.kg / Math.max(0.2, f.kg[1]) * 1.15);
  const lines = [[`${f.name} · ${ft.kg.toFixed(2)} kg`, Math.round(value)]];
  value *= layerMul;
  if (layerMul > 1) lines.push([`${LAYERS[layerOfDepth(ft.depth)].name} layer ×${layerMul}`, Math.round(value)]);
  if (G.weather.valueMul > 1) { value *= G.weather.valueMul; lines.push([`${G.weather.name} weather ×${G.weather.valueMul}`, Math.round(value)]); }
  if (ft.perfect) { value *= 1.25; lines.push(['Perfect catch ×1.25', Math.round(value)]); }
  G.streak++;
  if (G.streak >= 3) { value *= 1.15; lines.push([`Streak ×${G.streak} bonus`, Math.round(value)]); }
  value = Math.round(value * gearOf('charm').value);
  const isNew = !S.dex[f.name];
  const prev = S.dex[f.name] || { n: 0, best: 0 };
  S.dex[f.name] = { n: prev.n + 1, best: Math.max(prev.best, ft.kg) };
  S.coins += value; S.stats.caught++; S.stats.earned += value;
  S.stats.bestKg = Math.max(S.stats.bestKg, ft.kg);
  gainXp(8 + f.rarity * 9);
  questProgress(f, value);
  G.card = { fish: f, kg: ft.kg, coins: value, lines, isNew, perfect: ft.perfect };
  for (let i = 0; i < 34; i++) {
    G.particles.push({
      x: 640 + rr(-90, 90), y: 300 + rr(-40, 40), vx: rr(-70, 70), vy: rr(-120, -20),
      g: 190, life: rr(0.7, 1.4), t: 0, r: rr(1.6, 3.6),
      col: f.rarity >= 3 ? '255,209,102' : '190,230,255',
    });
  }
  sfx.catch(f.rarity); sfx.coin();
  save();
}
function loseFish(reason) {
  G.streak = 0;
  if (reason === 'snap') { S.stats.snapped++; sfx.snap(); say('The line snapped! A stronger line would hold that one.'); }
  else { S.stats.escaped++; sfx.escape(); say('It slipped the hook and melted into the cloud.'); }
  G.fight = null; G.hook = null; G.bobber = null;
  G.phase = 'aim';
  save();
}
function updateFishing(dt) {
  const held = G.mouse.down || G.keys[' '];
  if (G.phase === 'aim') {
    const dx = G.mouse.x - (FISHER.x + 26), dy = G.mouse.y - (FISHER.y - 58);
    if (dx > 30) G.aimAngle = clamp(Math.atan2(dy, dx), -1.25, -0.18);
    if (G.keys['arrowup']) G.aimAngle = clamp(G.aimAngle - dt * 0.9, -1.25, -0.18);
    if (G.keys['arrowdown']) G.aimAngle = clamp(G.aimAngle + dt * 0.9, -1.25, -0.18);
    if (held) { G.phase = 'charging'; G.power = 0; G.powerDir = 1; }
  } else if (G.phase === 'charging') {
    G.power += G.powerDir * dt * 1.15;
    if (G.power >= 1) { G.power = 1; G.powerDir = -1; }
    if (G.power <= 0 && G.powerDir < 0) { G.power = 0; G.powerDir = 1; }
    if (!held) startCast();
  } else if (G.phase === 'flying') {
    const b = G.bobber;
    b.vy += 620 * dt;
    b.vx += G.weather.wind * 26 * dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.spin += dt * 9;
    if (b.y >= SURFACE && b.vy > 0) splashDown(b.x);
    if (b.x > W + 40) { G.phase = 'aim'; G.bobber = null; say('Cast clean over the horizon. Ease off the power.'); }
  } else if (G.phase === 'sinking' || G.phase === 'bite') {
    const maxD = gearOf('line').maxDepth;
    if (G.keys['w'] || G.keys['arrowup']) G.targetDepth = clamp(G.targetDepth - dt * 46, 4, maxD);
    if (G.keys['s'] || G.keys['arrowdown']) G.targetDepth = clamp(G.targetDepth + dt * 46, 4, maxD);
    if (G.mouse.down) {
      const md = clamp((G.mouse.y - SURFACE) / 3, 4, maxD);
      G.targetDepth = lerp(G.targetDepth, md, dt * 4);
    }
    const prevDepth = G.hook.depth;
    G.hook.depth += clamp(G.targetDepth - G.hook.depth, -dt * 30, dt * 22);
    G.hook.jiggle = Math.abs(G.hook.depth - prevDepth) / Math.max(dt, 0.001);
    G.hook.x += Math.sin(G.time * 1.3) * 6 * dt + G.weather.wind * 3 * dt;
    // shadows drift; interested ones converge on the hook's layer
    for (const sh of G.shadows) {
      const sameLayer = Math.abs(sh.depth - G.hook.depth) < 13;
      if (sameLayer && Math.abs(sh.x - G.hook.x) < 330) {
        sh.interest = Math.min(1, sh.interest + dt * 0.5);
        sh.x += Math.sign(G.hook.x - sh.x) * dt * (16 + sh.interest * 30);
        sh.depth += clamp(G.hook.depth - sh.depth, -dt * 7, dt * 7);
      } else {
        sh.interest = Math.max(0, sh.interest - dt * 0.3);
        sh.x += sh.dir * sh.speed * dt;
        if (sh.x < 410) sh.dir = 1;
        if (sh.x > 1230) sh.dir = -1;
      }
    }
    if (G.phase === 'sinking') {
      const jiggleBonus = G.hook.jiggle > 6 && G.hook.jiggle < 34 ? 1.7 : 1;
      G.nibbleT -= dt * jiggleBonus * (0.7 + gearOf('lure').bite * 0.3);
      if (G.nibbleT < 0.55 && G.nibbleT + dt >= 0.55) { sfx.nibble(); G.ripples.push({ x: G.hook.x, t: 0, life: 0.9 }); }
      if (G.nibbleT <= 0) triggerBite();
    } else {
      G.biteT -= dt;
      if (held) hookFish();
      else if (G.biteT <= 0) {
        G.streak = 0;
        G.phase = 'sinking';
        G.nibbleT = rr(2.4, 5.5) / (gearOf('lure').bite * G.weather.biteMul);
        say('Too slow — it tasted the lure and left.');
        sfx.escape();
      }
    }
  } else if (G.phase === 'reeling') {
    const ft = G.fight;
    const control = gearOf('rod').control;
    const strength = gearOf('line').strength;
    ft.dashT -= dt;
    if (ft.dashT <= 0 && ft.dashing <= 0) {
      ft.dashing = rr(0.55, 1.05);
      ft.dashT = rr(1.7, 3.4) / (0.7 + ft.stamina * 0.35);
    }
    const dashing = ft.dashing > 0;
    if (ft.dashing > 0) ft.dashing -= dt;
    if (held) {
      const reelRate = (15 + control * 6) * (ft.treasure ? 1.25 : 1);
      ft.dist -= reelRate * dt * (dashing ? 0.25 : 1);
      ft.tension += dt * (dashing ? 52 : 17) / (control * Math.sqrt(strength));
      ft.stamina -= dt * 0.055 * control;
      if (Math.random() < dt * 9) sfx.reelTick();
      if (ft.tension > 78 && Math.random() < dt * 3) sfx.strain();
    } else {
      ft.tension -= dt * 34;
      ft.dist += dt * (dashing ? 9.5 : 2.4) * (0.6 + ft.stamina * 0.4);
      ft.stamina = Math.min(1.6, ft.stamina + dt * 0.016);
    }
    if (dashing) ft.tension += dt * 13 / Math.sqrt(strength);
    ft.tension = clamp(ft.tension, 0, 112);
    if (ft.tension > 85) ft.perfect = false;
    ft.dist = clamp(ft.dist, 0, 118);
    ft.x = lerp(360, 1170, ft.dist / 100);
    if (ft.tension >= 100) { loseFish('snap'); return; }
    if (ft.dist >= 117) { loseFish('escape'); return; }
    if (ft.dist <= 0) { finishCatch(); return; }
  } else if (G.phase === 'card') {
    if (held && !G.cardHeld) {
      G.card = null; G.fight = null; G.hook = null; G.bobber = null;
      G.phase = 'aim';
      sfx.click();
    }
  }
  G.cardHeld = held && G.phase === 'card';
}
function drawFishing(tip) {
  // shadows in the cloud sea
  for (const sh of G.shadows) {
    if (G.phase !== 'sinking' && G.phase !== 'bite') break;
    ctx.save();
    ctx.translate(sh.x, depthY(sh.depth));
    ctx.scale(sh.dir, 1);
    drawFish(sh.f, sh.len, { silhouette: sh.interest < 0.75, wiggle: G.time * 6 + sh.ph, alpha: 0.55 + sh.interest * 0.45 });
    ctx.restore();
  }
  ctx.strokeStyle = 'rgba(240,248,255,0.85)';
  ctx.lineWidth = 1.6;
  if (G.phase === 'aim' || G.phase === 'charging') {
    // aim arc preview
    const speed = (340 + (G.phase === 'charging' ? G.power : 0.55) * 620) * Math.sqrt(gearOf('rod').power);
    let x = tip.tipX, y = tip.tipY;
    let vx = Math.cos(G.aimAngle) * speed, vy = Math.sin(G.aimAngle) * speed;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 34; i++) {
      vy += 620 * 0.055; x += vx * 0.055; y += vy * 0.055;
      if (y > SURFACE) break;
      if (i % 2 === 0) { ctx.beginPath(); ctx.arc(x, y, 2.4, 0, 6.29); ctx.fill(); }
    }
    if (G.phase === 'charging') {
      const bw = 190, bx = FISHER.x - 40, by = FISHER.y - 196;
      ctx.fillStyle = 'rgba(8,16,36,0.65)';
      rrPath(bx, by, bw, 16, 8); ctx.fill();
      const pg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
      pg.addColorStop(0, '#7fe0a8'); pg.addColorStop(0.7, '#ffd166'); pg.addColorStop(1, '#e4572e');
      ctx.fillStyle = pg;
      rrPath(bx + 2, by + 2, (bw - 4) * G.power, 12, 6); ctx.fill();
      text('POWER', bx + bw / 2, by - 13, 12, '#fff', 'center', 'Georgia', 'bold');
    } else {
      text('Hold mouse / Space to charge the cast', 640, 120, 19, 'rgba(255,255,255,0.92)', 'center');
      text('Aim with the mouse · W/S sink deeper · J journal · B shop · M map', 640, 146, 14, 'rgba(255,255,255,0.66)', 'center');
    }
  }
  if (G.phase === 'flying' && G.bobber) {
    const b = G.bobber;
    ctx.beginPath();
    ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo((tip.tipX + b.x) / 2, Math.min(tip.tipY, b.y) - 30, b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(b.x, b.y, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(b.x, b.y - 3, 3.4, 0, 6.29); ctx.fill();
  }
  if ((G.phase === 'sinking' || G.phase === 'bite') && G.hook) {
    const hx = G.hook.x, hy = depthY(G.hook.depth);
    ctx.beginPath();
    ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo((tip.tipX + hx) / 2, SURFACE - 26, hx, SURFACE + 3);
    ctx.lineTo(hx + Math.sin(G.time * 2) * 2, hy);
    ctx.stroke();
    // bobber
    const dip = G.phase === 'bite' ? 7 + Math.sin(G.time * 26) * 2.5 : Math.sin(G.time * 2.2) * 2;
    ctx.fillStyle = '#e4572e';
    ctx.beginPath(); ctx.arc(hx, SURFACE + dip, 7, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(hx, SURFACE + dip - 4, 4, 0, 6.29); ctx.fill();
    // lure glow
    const lg = ctx.createRadialGradient(hx, hy, 1, hx, hy, 30);
    lg.addColorStop(0, 'rgba(255,220,140,0.85)');
    lg.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(hx - 32, hy - 32, 64, 64);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(hx, hy, 7, 4, 0.5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#dfe9f5'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(hx + 5, hy + 6, 5, Math.PI * 0.1, Math.PI * 1.25); ctx.stroke();
    // depth gauge (hidden behind the title)
    if (G.screen === 'fish') {
    const gx = W - 64, gy0 = SURFACE, gy1 = H - 16;
    ctx.fillStyle = 'rgba(8,16,36,0.55)';
    rrPath(gx, gy0, 16, gy1 - gy0, 8); ctx.fill();
    const maxD = gearOf('line').maxDepth;
    ctx.fillStyle = 'rgba(127,224,212,0.75)';
    rrPath(gx + 2, gy0 + 2, 12, (gy1 - gy0 - 4) * (maxD / 100), 6); ctx.fill();
    const hyG = gy0 + (gy1 - gy0) * (G.hook.depth / 100);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(gx + 8, hyG, 7, 0, 6.29); ctx.fill();
    text(`${Math.round(G.hook.depth)}m`, gx - 8, hyG, 13, '#ffd166', 'right', 'Georgia', 'bold');
    text(LAYERS[layerOfDepth(G.hook.depth)].name, gx - 8, hyG + 17, 12, 'rgba(255,255,255,0.8)', 'right');
    }
    if (G.phase === 'bite') {
      const pulse = 1 + Math.sin(G.time * 18) * 0.12;
      ctx.save();
      ctx.translate(hx, SURFACE - 64);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = '#e4572e';
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 27, 0, 6.29); ctx.stroke();
      text('!', 0, 2, 36, '#fff', 'center', 'Georgia', 'bold');
      ctx.restore();
      text('STRIKE! Click or Space', 640, 118, 26, '#ffd166', 'center', 'Georgia', 'bold');
    }
  }
  if (G.phase === 'reeling' && G.fight) {
    const ft = G.fight;
    const fy = depthY(clamp(ft.depth * (ft.dist / 100) + 4, 4, 96));
    const fx = ft.x + Math.sin(G.time * 7 + ft.ph) * 7;
    ctx.beginPath();
    ctx.moveTo(tip.tipX, tip.tipY);
    ctx.quadraticCurveTo((tip.tipX + fx) / 2, SURFACE - 20 - ft.tension * 0.22, fx, SURFACE + 3);
    ctx.lineTo(fx, fy);
    ctx.strokeStyle = ft.tension > 78 ? 'rgba(255,120,90,0.95)' : 'rgba(240,248,255,0.85)';
    ctx.stroke();
    if (ft.treasure) {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(Math.sin(G.time * 3) * 0.14);
      ctx.fillStyle = '#7a4a2b';
      rrPath(-26, -16, 52, 34, 5); ctx.fill();
      ctx.fillStyle = '#96603a';
      rrPath(-26, -16, 52, 13, 5); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-4, -16, 8, 34);
      ctx.beginPath(); ctx.arc(0, 1, 6, 0, 6.29); ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(fx, fy);
      ctx.scale(-1, 1);
      const len = 30 + ft.fish.rarity * 11 + clamp(ft.kg, 0, 30) * 0.9;
      drawFish(ft.fish, len, { wiggle: G.time * (ft.dashing > 0 ? 15 : 8) + ft.ph });
      ctx.restore();
      if (ft.dashing > 0) {
        text('IT DASHES — ease off!', 640, 196, 24, '#ff9d5c', 'center', 'Georgia', 'bold');
      }
    }
    // tension + distance bars
    const bw = 430, bx = (W - bw) / 2, by = 124;
    ctx.fillStyle = 'rgba(8,16,36,0.66)';
    rrPath(bx - 12, by - 26, bw + 24, 76, 12); ctx.fill();
    text('LINE TENSION', bx, by - 12, 12, 'rgba(255,255,255,0.8)', 'left', 'Georgia', 'bold');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rrPath(bx, by, bw, 13, 6); ctx.fill();
    const tg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    tg.addColorStop(0, '#7fe0a8'); tg.addColorStop(0.72, '#ffd166'); tg.addColorStop(0.92, '#e4572e');
    ctx.fillStyle = tg;
    rrPath(bx, by, bw * clamp(ft.tension / 100, 0, 1), 13, 6); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(bx + bw * 0.85, by - 3, 2, 19);
    text('DISTANCE', bx, by + 26, 12, 'rgba(255,255,255,0.8)', 'left', 'Georgia', 'bold');
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    rrPath(bx, by + 34, bw, 10, 5); ctx.fill();
    ctx.fillStyle = '#5ec8ff';
    rrPath(bx, by + 34, bw * clamp(1 - ft.dist / 118, 0, 1), 10, 5); ctx.fill();
    text(ft.treasure ? 'Reeling up treasure…' : `${ft.fish.name} · ${ft.kg.toFixed(1)} kg`, bx + bw, by - 12, 14, '#ffd166', 'right', 'Georgia', 'bold');
  }
}

// ---------- UI ----------
function button(x, y, w, h, label, action, opts = {}) {
  const hover = G.mouse.x >= x && G.mouse.x <= x + w && G.mouse.y >= y && G.mouse.y <= y + h;
  ctx.fillStyle = opts.active ? 'rgba(255,209,102,0.92)'
    : hover ? 'rgba(38,64,104,0.92)' : 'rgba(13,26,50,0.78)';
  rrPath(x, y, w, h, 9); ctx.fill();
  ctx.strokeStyle = opts.active ? '#fff3c9' : 'rgba(255,209,102,0.45)';
  ctx.lineWidth = 1.4;
  rrPath(x, y, w, h, 9); ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 15,
    opts.active ? '#274156' : '#eaf3ff', 'center', 'Georgia', opts.bold ? 'bold' : '');
  G.buttons.push({ x, y, w, h, action });
  return hover;
}
function panel(x, y, w, h, title) {
  ctx.fillStyle = 'rgba(6,12,28,0.55)';
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(24,42,74,0.97)');
  g.addColorStop(1, 'rgba(11,22,44,0.97)');
  ctx.fillStyle = g;
  rrPath(x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.55)'; ctx.lineWidth = 1.6;
  rrPath(x, y, w, h, 16); ctx.stroke();
  if (title) text(title, x + w / 2, y + 34, 27, '#ffd166', 'center', 'Georgia', 'bold');
}
function drawHud() {
  const isl = ISLANDS[S.island];
  ctx.fillStyle = 'rgba(8,16,36,0.62)';
  rrPath(14, 12, 430, 46, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.35)'; ctx.lineWidth = 1.2;
  rrPath(14, 12, 430, 46, 12); ctx.stroke();
  // coin
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(40, 35, 11, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#c98f1b'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(40, 35, 7.5, 0, 6.29); ctx.stroke();
  text(`${S.coins}`, 60, 36, 19, '#ffe9b0', 'left', 'Georgia', 'bold');
  text(`Lv ${S.level}`, 150, 29, 14, '#cfe3ff', 'left', 'Georgia', 'bold');
  const need = 80 + (S.level - 1) * 70;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  rrPath(150, 40, 104, 7, 3); ctx.fill();
  ctx.fillStyle = '#7fe0a8';
  rrPath(150, 40, 104 * clamp(S.xp / need, 0, 1), 7, 3); ctx.fill();
  text(isl.name, 272, 29, 15, '#fff', 'left', 'Georgia', 'bold');
  const phaseName = G.dayT < 0.14 ? 'Dawn' : G.dayT < 0.4 ? 'Day' : G.dayT < 0.6 ? 'Dusk' : 'Night';
  text(`${G.weather.name} · ${phaseName}${G.streak >= 2 ? ` · streak ×${G.streak}` : ''}`,
    272, 48, 13, 'rgba(207,227,255,0.9)', 'left');
  // nav buttons
  const nav = [
    ['Map (M)', () => { G.screen = 'map'; }],
    ['Journal (J)', () => { G.screen = 'journal'; }],
    ['Shop (B)', () => { G.screen = 'shop'; }],
    ['Help (H)', () => { G.screen = 'help'; }],
    [isMuted() ? 'Unmute' : 'Mute', () => setMuted(!isMuted())],
  ];
  nav.forEach(([label, action], i) => {
    button(W - 14 - (nav.length - i) * 118, 12, 108, 40, label, action, { size: 14 });
  });
  if (G.messageT > 0 && G.screen === 'fish' && G.phase !== 'bite') {
    ctx.fillStyle = 'rgba(8,16,36,0.55)';
    const w = Math.min(860, 30 + G.message.length * 7.4);
    rrPath((W - w) / 2, H - 44, w, 32, 16); ctx.fill();
    text(G.message, W / 2, H - 27, 15, '#eaf3ff', 'center');
  }
  if (G.toast) {
    const a = clamp(G.toast.t, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(8,16,36,0.8)';
    const w = 40 + G.toast.text.length * 9;
    rrPath((W - w) / 2, 150, w, 42, 21); ctx.fill();
    text(G.toast.text, W / 2, 172, 19, G.toast.color, 'center', 'Georgia', 'bold');
    ctx.restore();
  }
}
function drawQuests() {
  if (G.screen !== 'fish') return;
  const x = 14, y = 70, w = 252;
  ctx.fillStyle = 'rgba(8,16,36,0.5)';
  rrPath(x, y, w, 30 + S.quests.length * 40, 12); ctx.fill();
  text('CONTRACTS', x + 14, y + 17, 12, '#ffd166', 'left', 'Georgia', 'bold');
  S.quests.forEach((q, i) => {
    const qy = y + 44 + i * 40;
    text(q.text, x + 14, qy, 13.5, '#eaf3ff', 'left');
    text(`${Math.min(q.have, q.need)}/${q.need} · +${q.reward}`, x + 14, qy + 16, 12, 'rgba(127,224,168,0.95)', 'left');
  });
}
function drawTitle() {
  ctx.fillStyle = 'rgba(6,12,28,0.28)';
  ctx.fillRect(0, 0, W, H);
  text('CLOUDHOOK', W / 2, 168, 92, '#fff6d8', 'center', 'Georgia', 'bold');
  text('Fishing the Sea of Clouds', W / 2, 226, 27, '#ffd166', 'center', 'Georgia', 'italic');
  text('Cast from a floating island. Sink through mist, rain, storm and starlight —', W / 2, 272, 18, 'rgba(234,243,255,0.95)', 'center');
  text('the deeper the layer, the stranger and richer what bites.', W / 2, 298, 18, 'rgba(234,243,255,0.95)', 'center');
  button(W / 2 - 130, 336, 260, 56, S.stats.caught > 0 ? 'Continue Fishing' : 'Start Fishing',
    () => { G.screen = 'fish'; say('Hold mouse or Space to charge your cast.'); }, { size: 21, bold: true, active: true });
  button(W / 2 - 130, 406, 260, 46, 'Sky Map', () => { G.screen = 'map'; }, { size: 17 });
  button(W / 2 - 130, 462, 260, 46, 'How to Play', () => { G.screen = 'help'; }, { size: 17 });
  const found = Object.keys(S.dex).length;
  text(`${found} / ${SPECIES.length} species in your journal · ${S.stats.caught} caught · best ${S.stats.bestKg.toFixed(1)} kg`,
    W / 2, 548, 15, 'rgba(207,227,255,0.85)', 'center');
}
function drawMap() {
  panel(90, 62, W - 180, H - 124, 'The Sky Map');
  text('Sail your island to new waters. Each sky holds its own species and weather.',
    W / 2, 128, 16, 'rgba(234,243,255,0.9)', 'center');
  ISLANDS.forEach((isl, i) => {
    const col = i % 3, row = Math.floor(i / 3);
    const x = 140 + col * 348, y = 162 + row * 218, w = 318, h = 192;
    const unlocked = S.unlocked[i];
    const here = S.island === i;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, isl.sky[0]); g.addColorStop(0.62, isl.sky[1]); g.addColorStop(1, isl.deep);
    ctx.fillStyle = g;
    rrPath(x, y, w, h, 14); ctx.fill();
    ctx.strokeStyle = here ? '#ffd166' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = here ? 3 : 1.4;
    rrPath(x, y, w, h, 14); ctx.stroke();
    ctx.save();
    ctx.beginPath(); rrPath(x, y, w, h, 14); ctx.clip();
    drawIslandShape(x + w / 2, y + 96, 170, unlocked ? 1 : 0.55);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + 148, w * 0.62, 20, 0, 0, 6.29);
    ctx.fill();
    ctx.restore();
    text(isl.name, x + w / 2, y + 28, 21, '#fff', 'center', 'Georgia', 'bold');
    const speciesHere = SPECIES.filter((f) => f.islands.includes(i));
    const foundHere = speciesHere.filter((f) => S.dex[f.name]).length;
    text(`${foundHere}/${speciesHere.length} species found`, x + w / 2, y + 52, 13.5, 'rgba(255,255,255,0.85)', 'center');
    if (here) {
      text('— you are here —', x + w / 2, y + h - 24, 15, '#ffd166', 'center', 'Georgia', 'bold');
    } else if (unlocked) {
      button(x + w / 2 - 70, y + h - 44, 140, 34, 'Sail Here', () => {
        S.island = i; G.screen = 'fish'; G.phase = 'aim'; G.hook = null; G.fight = null;
        rollWeather(); save();
        say(`You drift to ${isl.name}. ${isl.desc}`);
      }, { size: 15, bold: true });
    } else {
      button(x + w / 2 - 92, y + h - 44, 184, 34, `Unlock · ${isl.cost} coins`, () => {
        if (S.coins >= isl.cost) {
          S.coins -= isl.cost; S.unlocked[i] = true; S.island = i;
          G.screen = 'fish'; G.phase = 'aim'; rollWeather(); save();
          toast(`${isl.name} unlocked!`, '#7fe0a8'); sfx.quest();
        } else { toast(`Need ${isl.cost - S.coins} more coins`, '#ff9d5c'); sfx.escape(); }
      }, { size: 15, bold: true });
    }
  });
  button(W / 2 - 80, H - 116, 160, 40, 'Back (Esc)', () => { G.screen = 'fish'; }, { size: 15 });
}
function drawJournal() {
  panel(50, 34, W - 100, H - 68, 'Journal of Sky Species');
  const found = Object.keys(S.dex).length;
  text(`${found} of ${SPECIES.length} species recorded. Silhouettes wait in the cloud sea.`,
    W / 2, 102, 15.5, 'rgba(234,243,255,0.9)', 'center');
  const cols = 6, cw = 180, ch = 80, x0 = (W - cols * cw) / 2, y0 = 122;
  SPECIES.forEach((f, i) => {
    const x = x0 + (i % cols) * cw, y = y0 + Math.floor(i / cols) * ch;
    const rec = S.dex[f.name];
    ctx.fillStyle = rec ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.03)';
    rrPath(x + 5, y + 5, cw - 10, ch - 10, 11); ctx.fill();
    ctx.strokeStyle = rec ? alpha(f.fin, 0.65) : 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 1.3;
    rrPath(x + 5, y + 5, cw - 10, ch - 10, 11); ctx.stroke();
    ctx.save();
    ctx.translate(x + cw / 2, y + 29);
    drawFish(f, 27 + f.rarity * 3.5, { silhouette: !rec, wiggle: G.time * 5 + i });
    ctx.restore();
    text(rec ? f.name : '???', x + cw / 2, y + 57, 13.5, rec ? '#fff' : 'rgba(255,255,255,0.45)', 'center', 'Georgia', 'bold');
    text(rec ? `${RARITY[f.rarity].name} · ×${rec.n} · best ${rec.best.toFixed(1)}kg`
      : `${RARITY[f.rarity].name} · ${LAYERS[f.layer].name}`,
      x + cw / 2, y + 71, 11, RARITY[f.rarity].color, 'center');
    G.buttons.push({ x: x + 5, y: y + 5, w: cw - 10, h: ch - 10, action: () => { G.journalSel = i; } });
  });
  if (G.journalSel >= 0) {
    const f = SPECIES[G.journalSel];
    const rec = S.dex[f.name];
    text(rec ? `“${f.blurb}”  ·  Lives at: ${f.islands.map((i) => ISLANDS[i].name).join(', ')}`
      : `Undiscovered. Hint: ${LAYERS[f.layer].name} layer, near ${f.islands.map((i) => ISLANDS[i].name).join(' / ')}.`,
      W / 2, 622, 15, '#ffe9b0', 'center', 'Georgia', 'italic');
  }
  button(W / 2 - 80, H - 62, 160, 36, 'Back (Esc)', () => { G.screen = 'fish'; }, { size: 15 });
}
function drawShop() {
  panel(150, 62, W - 300, H - 124, 'The Sky Tackle Shop');
  text(`You have ${S.coins} coins. Better gear reaches deeper, holds stronger, tempts rarer.`,
    W / 2, 128, 16, 'rgba(234,243,255,0.9)', 'center');
  const tabs = [['rod', 'Rods'], ['line', 'Lines'], ['lure', 'Lures'], ['charm', 'Charms']];
  tabs.forEach(([kind, label], i) => {
    button(W / 2 - 316 + i * 162, 150, 150, 40, label,
      () => { G.shopTab = kind; }, { size: 16, bold: true, active: G.shopTab === kind });
  });
  const kind = G.shopTab;
  GEAR[kind].forEach((item, i) => {
    const y = 212 + i * 74, x = 230, w = W - 460;
    const owned = S.owned[kind][i];
    const equipped = S.gear[kind] === i;
    ctx.fillStyle = equipped ? 'rgba(255,209,102,0.13)' : 'rgba(255,255,255,0.05)';
    rrPath(x, y, w, 62, 12); ctx.fill();
    ctx.strokeStyle = equipped ? '#ffd166' : 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1.3;
    rrPath(x, y, w, 62, 12); ctx.stroke();
    text(item.name, x + 22, y + 21, 18, '#fff', 'left', 'Georgia', 'bold');
    const stats = kind === 'rod' ? `Cast power ×${item.power} · control ×${item.control}`
      : kind === 'line' ? `Sinks to ${item.maxDepth}m · strength ×${item.strength}`
      : kind === 'lure' ? `Bite speed ×${item.bite} · rarity luck ×${item.luck}`
      : `Sell value ×${item.value} · weather luck ×${item.weatherLuck}`;
    text(`${item.desc}  ${stats}`, x + 22, y + 44, 13.5, 'rgba(207,227,255,0.9)', 'left');
    if (equipped) {
      text('EQUIPPED', x + w - 22, y + 31, 15, '#ffd166', 'right', 'Georgia', 'bold');
    } else if (owned) {
      button(x + w - 150, y + 13, 128, 36, 'Equip', () => {
        S.gear[kind] = i; save(); sfx.click(); toast(`${item.name} equipped`);
      }, { size: 15, bold: true });
    } else {
      button(x + w - 170, y + 13, 148, 36, `Buy · ${item.cost}`, () => {
        if (S.coins >= item.cost) {
          S.coins -= item.cost; S.owned[kind][i] = true; S.gear[kind] = i;
          save(); sfx.coin(); toast(`${item.name} is yours!`, '#7fe0a8');
        } else { toast(`Need ${item.cost - S.coins} more coins`, '#ff9d5c'); sfx.escape(); }
      }, { size: 15, bold: true });
    }
  });
  button(W / 2 - 80, H - 116, 160, 40, 'Back (Esc)', () => { G.screen = 'fish'; }, { size: 15 });
}
function drawHelp() {
  panel(240, 72, W - 480, H - 144, 'How to Fish the Sky');
  const lines = [
    ['Cast', 'Aim with the mouse. Hold mouse / Space to charge, release to cast. Farther casts tempt rarer fish.'],
    ['Sink', 'Your hook sinks through four cloud layers: Mist, Rain, Storm, Starlight Deep.'],
    ['Depth', 'Steer with W/S, ↑/↓, or hold the mouse at a depth. Jiggle the lure to hurry a bite.'],
    ['Strike', 'When the ! flashes, click or press Space within a heartbeat to set the hook.'],
    ['Reel', 'Hold to reel, release to ease tension. When the fish dashes, let go or the line snaps.'],
    ['Layers pay', 'Storm-layer fish are worth ×1.8, Deep fish ×2.6 — and fight that much harder.'],
    ['Weather', 'Rain quickens bites. Storms and auroras draw rare species and raise prices.'],
    ['Grow', 'Sell catches, finish contracts, buy gear, unlock islands, fill the journal of 36 species.'],
    ['Keys', 'M map · J journal · B shop · H help · Esc back · Space cast/strike/reel'],
  ];
  lines.forEach(([head, body], i) => {
    const y = 168 + i * 46;
    text(head, 330, y, 17, '#ffd166', 'left', 'Georgia', 'bold');
    text(body, 452, y, 15, '#eaf3ff', 'left');
  });
  button(W / 2 - 80, H - 132, 160, 42, 'Back (Esc)', () => { G.screen = 'fish'; }, { size: 15, bold: true });
}
function drawCard() {
  const c = G.card;
  if (!c) return;
  ctx.fillStyle = 'rgba(6,12,28,0.45)';
  ctx.fillRect(0, 0, W, H);
  const w = 520, h = 478, x = (W - w) / 2, y = 96;
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(28,48,84,0.98)');
  g.addColorStop(1, 'rgba(12,24,48,0.98)');
  ctx.fillStyle = g;
  rrPath(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = c.fish ? RARITY[c.fish.rarity].color : '#ffd166';
  ctx.lineWidth = 2.4;
  rrPath(x, y, w, h, 18); ctx.stroke();
  if (c.fish) {
    if (c.isNew) text('★ NEW SPECIES ★', W / 2, y + 34, 16, '#ffd166', 'center', 'Georgia', 'bold');
    text(c.fish.name, W / 2, y + 68, 34, '#fff', 'center', 'Georgia', 'bold');
    text(`${RARITY[c.fish.rarity].name} · ${LAYERS[c.fish.layer].name} layer · ${c.kg.toFixed(2)} kg`,
      W / 2, y + 98, 16, RARITY[c.fish.rarity].color, 'center');
    ctx.save();
    ctx.translate(W / 2, y + 178);
    drawFish(c.fish, 104 + c.fish.rarity * 12, { wiggle: G.time * 6 });
    ctx.restore();
    text(`“${c.fish.blurb}”`, W / 2, y + 248, 15, 'rgba(234,243,255,0.85)', 'center', 'Georgia', 'italic');
  } else {
    text('TREASURE!', W / 2, y + 52, 32, '#ffd166', 'center', 'Georgia', 'bold');
    text(c.treasure.name, W / 2, y + 92, 22, '#fff', 'center', 'Georgia', 'bold');
    ctx.save();
    ctx.translate(W / 2, y + 178);
    ctx.fillStyle = '#7a4a2b';
    rrPath(-62, -40, 124, 84, 9); ctx.fill();
    ctx.fillStyle = '#96603a';
    rrPath(-62, -40, 124, 32, 9); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(-9, -40, 18, 84);
    ctx.beginPath(); ctx.arc(0, 4, 13, 0, 6.29); ctx.fill();
    ctx.restore();
  }
  let ly = y + 288;
  for (const [label, val] of c.lines) {
    text(label, x + 52, ly, 15, 'rgba(234,243,255,0.9)', 'left');
    text(`${val}`, x + w - 52, ly, 15, '#ffe9b0', 'right', 'Georgia', 'bold');
    ly += 24;
  }
  text(`+${c.coins} coins`, W / 2, ly + 12, 26, '#ffd166', 'center', 'Georgia', 'bold');
  text('Click or press Space to cast again', W / 2, y + h - 24, 14, 'rgba(255,255,255,0.65)', 'center');
}

// ---------- main loop ----------
function render() {
  G.buttons = [];
  drawSky();
  drawCloudSea();
  drawIslandShape(196, 378, 330, 1);
  const tip = drawFisher();
  if (G.screen === 'fish' || G.screen === 'title') drawFishing(tip);
  drawWeatherFx();
  // particles
  for (const p of G.particles) {
    ctx.fillStyle = `rgba(${p.col},${(1 - p.t / p.life).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  if (G.screen === 'title') drawTitle();
  else if (G.screen === 'map') drawMap();
  else if (G.screen === 'journal') drawJournal();
  else if (G.screen === 'shop') drawShop();
  else if (G.screen === 'help') drawHelp();
  else {
    drawQuests();
    if (G.phase === 'card') drawCard();
  }
  if (G.screen !== 'title') drawHud();
}
function update(dt) {
  G.time += dt;
  G.dayT = (G.dayT + dt / 240) % 1;
  if (G.messageT > 0) G.messageT -= dt;
  if (G.toast) { G.toast.t -= dt; if (G.toast.t <= 0) G.toast = null; }
  for (const r of G.ripples) r.t += dt;
  G.ripples = G.ripples.filter((r) => r.t < r.life);
  for (const p of G.particles) {
    p.t += dt; p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt;
  }
  G.particles = G.particles.filter((p) => p.t < p.life);
  if (G.screen === 'fish') {
    G.weatherT -= dt;
    if (G.weatherT <= 0) rollWeather();
    updateFishing(dt);
  }
}
let lastTs = 0;
function frame(ts) {
  const dt = clamp((ts - lastTs) / 1000 || 0.016, 0, 0.05);
  lastTs = ts;
  update(dt);
  render();
  requestAnimationFrame(frame);
}

// ---------- input ----------
function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  const cx = e.touches ? e.touches[0].clientX : e.clientX;
  const cy = e.touches ? e.touches[0].clientY : e.clientY;
  return {
    x: (cx - rect.left) / rect.width * W,
    y: (cy - rect.top) / rect.height * H,
  };
}
canvas.addEventListener('mousemove', (e) => {
  const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y;
});
canvas.addEventListener('mousedown', (e) => {
  ensureAudio();
  const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y;
  for (const b of G.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      sfx.click(); b.action(); return;
    }
  }
  G.mouse.down = true;
});
window.addEventListener('mouseup', () => { G.mouse.down = false; });
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  ensureAudio();
  const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y;
  for (const b of G.buttons) {
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      sfx.click(); b.action(); return;
    }
  }
  G.mouse.down = true;
}, { passive: false });
canvas.addEventListener('touchmove', (e) => {
  e.preventDefault();
  const p = toGame(e); G.mouse.x = p.x; G.mouse.y = p.y;
}, { passive: false });
canvas.addEventListener('touchend', (e) => { e.preventDefault(); G.mouse.down = false; }, { passive: false });
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' || k.startsWith('arrow')) e.preventDefault();
  ensureAudio();
  G.keys[k] = true;
  if (k === 'm' && G.screen === 'fish') G.screen = 'map';
  else if (k === 'j' && G.screen === 'fish') G.screen = 'journal';
  else if (k === 'b' && G.screen === 'fish') G.screen = 'shop';
  else if (k === 'h' && G.screen === 'fish') G.screen = 'help';
  else if (k === 'escape') G.screen = G.screen === 'title' ? 'title' : 'fish';
  else if (k === 'enter' && G.screen === 'title') G.screen = 'fish';
});
window.addEventListener('keyup', (e) => { G.keys[e.key.toLowerCase()] = false; });

// ---------- screenshot / demo poses (?shot=cover|storm|catch|journal&seed=7) ----------
function setupShot(name) {
  G.dayT = 0.06;
  if (name === 'cover') {
    S.island = 0; G.weather = WEATHERS[1]; G.screen = 'title';
    S.stats.caught = 128; S.stats.bestKg = 24.6;
    SPECIES.slice(0, 17).forEach((f) => { S.dex[f.name] = { n: 3, best: 2.4 }; });
    G.phase = 'sinking';
    G.hook = { x: 880, depth: 30, castX: 880, jiggle: 0 };
    spawnShadows();
  } else if (name === 'storm') {
    S.island = 2; S.unlocked[2] = true; G.weather = WEATHERS[3]; G.dayT = 0.62;
    G.screen = 'fish'; G.phase = 'reeling';
    const f = SPECIES.find((s) => s.name === 'Cyclone Marlin');
    G.fight = { fish: f, kg: 18.4, dist: 52, tension: 71, stamina: 1.1, dashT: 9, dashing: 0.6,
      perfect: true, depth: 64, castX: 980, x: 782, ph: 1.2 };
    S.coins = 1840; S.level = 6; S.xp = 210;
    ensureQuests();
  } else if (name === 'catch') {
    S.island = 4; S.unlocked[4] = true; G.weather = WEATHERS[4]; G.dayT = 0.78;
    G.screen = 'fish'; G.phase = 'card';
    const f = SPECIES.find((s) => s.name === 'Moonmoth Ray');
    G.card = { fish: f, kg: 9.72, coins: 1184, isNew: true, perfect: true,
      lines: [[`${f.name} · 9.72 kg`, 274], ['Storm layer ×1.8', 493],
        ['Aurora weather ×1.35', 666], ['Perfect catch ×1.25', 833], ['Streak ×4 bonus', 958]] };
    S.coins = 3260; S.level = 8; S.xp = 90;
    ensureQuests();
  } else if (name === 'journal') {
    S.island = 1; G.weather = WEATHERS[2]; G.dayT = 0.3;
    SPECIES.slice(0, 21).forEach((f, i) => { S.dex[f.name] = { n: 1 + (i % 5), best: 0.8 + i * 0.37 }; });
    G.screen = 'journal'; G.journalSel = 15;
    S.coins = 940; S.level = 5;
  }
  setWind(G.weather.wind);
}

// ---------- boot ----------
ensureQuests();
const shot = params.get('shot');
if (shot) setupShot(shot);
else rollWeather();
render();
requestAnimationFrame(frame);
