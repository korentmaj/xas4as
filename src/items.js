import { G, pick } from './core.js';
import { sfx } from './audio.js';
import { toast, ev, ui } from './ui.js';

export const RES = { les: ['Wood', '#c98a55'], kovina: ['Scrap', '#9fb4cc'], neon: ['Neon', '#1effa8'], blago: ['Cloth', '#ff8ac2'], ihor: ['Ichor', '#ffc23d'], hrana: ['Food', '#fff2d0'] };
// SD cards; v = value per tier I, II, III, IV
export const SLOTS = { glava: 'Head', srce: 'Heart', roke: 'Paws', hrbet: 'Back', trebuh: 'Belly', noge: 'Legs' };
export const CARDS = {
  refleks: { n: 'Reflex OS', s: 'glava', m: 'atk', v: [.15, .3, .5, .75], d: 'faster attacks' }, radar: { n: 'Web Sense', s: 'glava', m: 'web', v: [.15, .3, .45, .65], d: 'longer, faster web' },
  titan: { n: 'Titan Heart', s: 'srce', m: 'hp', v: [25, 50, 85, 130], d: 'max health' }, obnova: { n: 'Self-Repair', s: 'srce', m: 'regen', v: [1, 2, 3.5, 6], d: 'health regeneration' },
  rezila: { n: 'Edge 9H', s: 'roke', m: 'dmg', v: [.2, .4, .7, 1.1], d: 'more damage' },
  krila: { n: 'Flight Membrane+', s: 'hrbet', m: 'glide', v: [.4, .9, 1.6, 2.6], d: 'longer glides' }, termo: { n: 'Thermo Core', s: 'hrbet', m: 'cold', v: [.2, .35, .5, .65], d: 'less cold' },
  metabol: { n: 'Metabolism Lite', s: 'trebuh', m: 'hunger', v: [.25, .4, .55, .7], d: 'less hunger' }, baterija: { n: 'Battery 2000%', s: 'trebuh', m: 'energy', v: [.4, .8, 1.3, 2], d: 'lower energy use' },
  gazela: { n: 'Gazelle', s: 'noge', m: 'speed', v: [.12, .22, .34, .5], d: 'faster running' }, tace: { n: 'Cat Paws', s: 'noge', m: 'jump', v: [.15, .28, .42, .6], d: 'higher jump, soft landing' },
};
export const TIER = ['I', 'II', 'III', 'IV'];
export function newGame() { G.inv = { les: 12, kovina: 12, neon: 5, blago: 6, ihor: 0, hrana: 3 }; G.items = { glider: false, lizika: false, snezinkomet: false, bunkice: 0, kozuh: false, spreji: 3 }; G.cards = []; G.equip = {}; for (const s in SLOTS) G.equip[s] = [null, null]; G.quest = {}; G.done = []; G.mod = {}; }
export function giveCard(t = 0) { if (!t && Math.random() < .12) t = 1; const id = pick(Object.keys(CARDS)); G.cards.push({ id, t }); toast(`SD card: ${CARDS[id].n} ${TIER[t]}. Slot it in: Tab → Body.`, 'card'); sfx('card'); }
export function calcMods() { G.mod = {}; for (const s in G.equip) for (const c of G.equip[s]) if (c) { const d = CARDS[c.id]; G.mod[d.m] = (G.mod[d.m] || 0) + d.v[c.t]; if (c.id === 'tace') G.mod.fall = (G.mod.fall || 0) + .3 + c.t * .25; } }
export function equip(i) { const c = G.cards[i], s = G.equip[CARDS[c.id].s]; let k = s.indexOf(null); if (k < 0) k = 0; const old = s[k]; s[k] = c; G.cards.splice(i, 1); if (old) G.cards.push(old); calcMods(); sfx('card'); ev('card'); }
export function unequip(s, k) { const c = G.equip[s][k]; if (!c) return; G.equip[s][k] = null; G.cards.push(c); calcMods(); sfx('build', .5); }
export const canFuse = i => { const c = G.cards[i]; return c.t < 3 && G.inv.ihor >= c.t + 1 && G.cards.some((o, j) => j !== i && o.id === c.id && o.t === c.t); };
export function fuse(i) { if (!canFuse(i)) return; const c = G.cards[i], j = G.cards.findIndex((o, q) => q !== i && o.id === c.id && o.t === c.t); G.inv.ihor -= c.t + 1; c.t++; G.cards.splice(j, 1); sfx('warp', .6); toast(`${CARDS[c.id].n} is now tier ${TIER[c.t]}.`, 'card'); }

export const RECIPES = [
  { id: 'glider', n: 'Squirrel Glider', d: 'A membrane between your paws. Press Space in mid-air.', c: { blago: 5, kovina: 3 }, once: 1 },
  { id: 'lizika', n: 'Candy Club', d: 'Slow, heavy swing. Sends monsters flying.', c: { les: 10, kovina: 6, neon: 2 }, once: 1 },
  { id: 'snezinkomet', n: 'Flakegun', d: 'Rapid pistol that fires frozen plasma.', c: { kovina: 16, neon: 8 }, once: 1 },
  { id: 'bunkice', n: 'Bauble Bombs ×3', d: 'Ornaments with an opinion.', c: { kovina: 4, neon: 3, ihor: 1 }, q: 3 },
  { id: 'kozuh', n: 'Heated Coat', d: 'Permanently cuts the cold by 35%.', c: { blago: 12, neon: 4 }, once: 1 },
  { id: 'spreji', n: 'Extra Spray Can', d: 'One more active graffiti tag (up to 6).', c: { neon: 6, ihor: 2 }, q: 1, max: 6 },
  { id: 'hrana', n: 'Nanoflour Nut Roll ×2', d: 'Food. Tastes of walnut and electricity.', c: { les: 2, neon: 1 }, q: 2, res: 1 },
];
export const can = c => Object.entries(c).every(([k, v]) => G.inv[k] >= v);
export const pay = c => { for (const k in c) G.inv[k] -= c[k]; };
export function craft(i) { const r = RECIPES[i]; if (!can(r.c) || (r.once && G.items[r.id]) || (r.max && G.items[r.id] >= r.max)) { sfx('deny'); return; } pay(r.c); if (r.res) G.inv[r.id] += r.q; else if (r.once) G.items[r.id] = true; else G.items[r.id] += r.q; sfx('build'); toast(`Crafted: ${r.n}.`, 'good'); ev('craft'); if (r.id === 'glider') ev('glider'); }
