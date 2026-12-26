import { G, V, clamp, CITY, H, TEMPLES, VILLAGE, ROAD, LIP, VALE, smooth } from './core.js';
import { P, WEAPONS, has, maxHp, rebuildPlayer, teleport } from './player.js';
import { RES, SLOTS, CARDS, TIER, RECIPES, can, craft, equip, unequip, fuse, canFuse } from './items.js';
import { SPECIES, HATS } from './models.js';
import { PIECES, TAGLIFE } from './build.js';
import { blocks } from './world.js';
import { sfx, voice } from './audio.js';
import { story } from './story.js';
import { LINES } from './lines.js';

// Med igro ni besed: vse, kar je napis, je vidno le, ko je G.sub (izbira "On-screen text").
const $ = id => document.getElementById(id), body = document.body, calm = matchMedia('(prefers-reduced-motion: reduce)'); let tab = 'telo', mapC;
const ic = (n, c = '') => `<svg class="i ${c}"><use href="#i-${n}"/></svg>`, kb = t => `<kbd>${t}</kbd>`;
// miška: l, r, w = pobarvan del; h = drži
const mouse = (b, hold) => `<svg class="mouse ${hold ? 'hold' : ''}" viewBox="0 0 44 64"><path d="M22 2a20 20 0 0 1 20 20v20a20 20 0 0 1-40 0V22A20 20 0 0 1 22 2z"/><path class="${b === 'l' ? 'h' : ''}" d="M22 2v24H2v-4A20 20 0 0 1 22 2z"/><path class="${b === 'r' ? 'h' : ''}" d="M22 2v24h20v-4A20 20 0 0 0 22 2z"/><rect class="${b === 'w' ? 'h' : ''}" x="17.5" y="10" width="9" height="15" rx="4.5"/></svg>`;
const cost = c => `<span class="cost">${Object.entries(c).map(([k, v]) => `<i style="--c:${RES[k][1]}" class="${G.inv[k] >= v ? '' : 'no'}">${ic(k)}<b>${v}</b></i>`).join('')}</span>`;
const invH = () => Object.entries(RES).map(([k, r]) => `<i style="--c:${r[1]}" title="${r[0]}">${ic(k)}<b>${G.inv[k]}</b></i>`).join('');
const logo = () => $('load') ? document.querySelector('#load .logo').outerHTML.replaceAll('"lc"', '"lm"').replaceAll('#lc', '#lm').replaceAll('"lt"', '"ln"').replaceAll('#lt', '#ln') : $('mlogo').innerHTML; const LOGO = logo(); $('mlogo').innerHTML = $('title').innerHTML = LOGO;

/* ---------- zavrnitev brez besed: zvok + kratek tresljaj pravega dela HUD ---------- */
const shown = e => e && e.getClientRects().length;
export function nudge(id) { let e = $(id); if (!shown(e)) e = $('cross'); if (!shown(e)) return; e.animate(calm.matches ? [{ filter: 'brightness(2.2)' }, { filter: 'none' }] : [{ translate: '0', filter: 'brightness(2)' }, { translate: '-8px' }, { translate: '7px' }, { translate: '-5px' }, { translate: '3px' }, { translate: '0', filter: 'none' }], 320); }
export const deny = id => { sfx('deny'); nudge(id); };
const WHERE = [[/food/i, 'b-food'], [/resources/i, G => G.build ? 'bar' : 'talk'], [/craft it first/i, 'bar'], [/fight/i, 'boss'], [/faded|no tags/i, 'mini'], [/stone/i, 'b-hp']];
export function toast(t, c = '', el) {
  const first = /craft (it first|the squirrel)/i.test(t); if (c === 'bad' || first) { const w = el || WHERE.find(w => w[0].test(t))?.[1] || 'cross'; (first ? deny : nudge)(typeof w === 'function' ? w(G) : w); }
  if (!G.sub && G.state !== 'panel' && G.state !== 'map') return;
  const e = document.createElement('div'); e.className = 'toast ' + (c === 'card' ? 'gold' : c); e.textContent = t; $('toasts').prepend(e); while ($('toasts').children.length > 4) $('toasts').lastChild.remove(); setTimeout(() => e.classList.add('out'), 3800); setTimeout(() => e.remove(), 4300);
}
const nums = []; export function num(p, t, c) { if (typeof t === 'number') $('hitm').animate([{ opacity: 1, transform: 'scale(.7)' }, { opacity: 0, transform: 'scale(1.15)' }], 220); if (!G.sub || p.distanceTo(P.pos) > 60) return; const e = document.createElement('div'); e.className = 'num'; e.textContent = t; e.style.color = c; $('nums').append(e); nums.push({ p: p.clone(), e, t: 0, o: Math.random() * 30 - 15 }); }
// kar igralec dobi: ikona in število
const got = (i, n, c) => { const e = document.createElement('div'); e.style.setProperty('--c', c); e.innerHTML = `${ic(i)}<b>+${n}</b>`; $('got').prepend(e); while ($('got').children.length > 5) $('got').lastChild.remove(); setTimeout(() => e.classList.add('out'), 1700); setTimeout(() => e.remove(), 2100); };
let gInv, gOld; function gains() { const now = { ...G.inv, card: G.cards.length, bunkice: G.items.bunkice }; if (gInv === G.inv) for (const k in now) if (now[k] > gOld[k] && !(k === 'card' && G.state !== 'play')) got(k, now[k] - gOld[k], RES[k]?.[1] || '#ffc23d'); gInv = G.inv; gOld = now; }

/* ---------- naloge (samo prosto raziskovanje, samo z besedilom) ---------- */
const Q = [['swing', 3, 'Swing on your web: hold right click'], ['present', 3, 'Open gifts (E)'], ['glider', 1, 'Craft the Squirrel Glider (Tab)'], ['glide', 6, 'Glide: press Space in mid-air'], ['drive', 1, 'Get into an old-timer (E)'], ['graffiti', 1, 'Leave a digital graffiti tag (G)'], ['camp', 1, 'Pitch a tent (B)'], ['card', 1, 'Slot an SD card into your body (Tab)'], ['kill', 4, 'Switch off OLYMPUS Inc. monsters'], ['travel', 1, 'Travel by graffiti (M)'], ['hidra', 1, 'Switch off the Hydra on the frozen lake (south)']];
export function ev(k, n = 1) { const q = Q.find(q => q[0] === k); if (G.story || !q || G.done.includes(k)) return; G.quest[k] = (G.quest[k] || 0) + n; if (G.quest[k] >= q[1]) { G.done.push(k); G.inv.neon += 3; G.inv.kovina += 4; G.inv.blago += 2; toast(`Done: ${q[2]}. You get 3 neon, 4 scrap, 2 cloth.`, 'good'); sfx('gift'); } drawQ(); }
let qs = ''; function drawQ() { if (!G.sub || G.story) return; const h = Q.filter(q => !G.done.includes(q[0])).slice(0, 3).map(q => `<li>${q[2]}${q[1] > 1 ? ` <b>${Math.floor(G.quest[q[0]] || 0)}/${q[1]}</b>` : ''}</li>`).join('') || '<li>The city is yours. Build, drive, glide.</li>'; if (h !== qs) $('quests').innerHTML = qs = h; }

/* ---------- zemljevid ---------- */
const goal = '<svg class="g" viewBox="0 0 38 46"><use href="#i-goal"/></svg>';
function mapCanvas() {
  if (mapC) return mapC; const S = 1000, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), im = x.createImageData(S, S); for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const wx = 500 - i, wz = 500 - j, h = H(wx, wz), h3 = H(wx + 3, wz), s = (h3 - H(wx - 3, wz)) * 5, l = Math.floor(h / 6) !== Math.floor(h3 / 6) ? 16 : 0, v = clamp(38 + h * 1.5 + s + l, 14, 170), k = (j * S + i) * 4; im.data.set([v * .72, v * .86, v * 1.12, 255], k); } x.putImageData(im, 0, 0);
  const R = (cx, cz, w, d, col) => { x.fillStyle = col; x.fillRect(500 - cx - w / 2, 500 - cz - d / 2, w, d); }; R(0, 0, CITY * 2, CITY * 2, '#0c1220'); for (const b of blocks) { R(b.cx, b.cz, 44, 44, { park: '#1c4a3c', hub: '#3a2233', market: '#4a3420', junk: '#33363f' }[b.kind] || '#22304a'); for (const q of b.b) R(...q, '#4b5d80'); }
  x.fillStyle = 'rgba(30,110,80,.8)'; for (const n of G.nodes) if (n.kind === 'tree') x.fillRect(499 - n.x, 499 - n.z, 3, 3);
  // pot zgodbe: cesta je polna črta, dolina pikčasta
  x.lineJoin = x.lineCap = 'round'; const way = (p, w, col, d = []) => { x.setLineDash(d); x.lineWidth = w; x.strokeStyle = col; x.beginPath(); p.forEach((q, i) => x[i ? 'lineTo' : 'moveTo'](500 - q.x, 500 - q.z)); x.stroke(); }; way(ROAD, 11, 'rgba(7,11,20,.8)'); way(ROAD, 6, '#ffd98a'); for (const p of [LIP, VALE]) { way(p, 9, 'rgba(7,11,20,.7)'); way(p, 5, '#ffd98a', [1, 10]); } x.setLineDash([]);
  x.strokeStyle = '#1effa8'; x.lineWidth = 3; x.beginPath(); x.arc(500, 500, 9, 0, 7); x.stroke(); return mapC = c;
}
let mm; function minimap() {
  const c = $('mini'), x = mm ||= c.getContext('2d'), S = 190, z = P.car || P.web || P.glide ? .75 : 1.15; x.save(); x.scale(2, 2); x.clearRect(0, 0, S, S); x.save(); x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.clip(); x.fillStyle = '#10131f'; x.fillRect(0, 0, S, S); x.translate(S / 2, S / 2); x.rotate(P.yaw); x.scale(z, z); x.translate(-(500 - P.pos.x), -(500 - P.pos.z)); x.drawImage(mapCanvas(), 0, 0);
  const dot = (a, b, col, r = 3) => { x.fillStyle = col; x.beginPath(); x.arc(500 - a, 500 - b, r / z, 0, 7); x.fill(); }; if (!G.story) for (const n of G.nodes) if (n.kind === 'present' && !n.dead && Math.abs(n.x - P.pos.x) < 90 && Math.abs(n.z - P.pos.z) < 90) dot(n.x, n.z, '#ffd35c', 2.4); for (const q of G.cars) if (!q.ai) dot(q.pos.x, q.pos.z, '#8fb7ff', 3); for (const n of G.npcs) if (!n.ped) dot(n.pos.x, n.pos.z, '#fff', 3); for (const t of G.tags) dot(t.x, t.z, t.neon, 5); if (G.tent) dot(G.tent.x, G.tent.z, '#ffb866', 4.5); for (const e of G.enemies) dot(e.pos.x, e.pos.z, '#ff2b4e', e.home ? 7 : 4); x.restore();
  const m = story.marker; if (m) { const dx = (P.pos.x - m.x) * z, dz = (P.pos.z - m.z) * z, cy = Math.cos(P.yaw), sy = Math.sin(P.yaw); let a = dx * cy - dz * sy, b = dx * sy + dz * cy; const l = Math.hypot(a, b), mx = S / 2 - 11; if (l > mx) { a *= mx / l; b *= mx / l; } x.save(); x.translate(S / 2 + a, S / 2 + b); x.rotate(Math.PI / 4); for (const [r, col] of [[8.5, '#070b14'], [6.8, '#fff'], [4.6, '#ff2b4e']]) { x.fillStyle = col; x.fillRect(-r, -r, 2 * r, 2 * r); } x.restore(); }
  x.fillStyle = '#fff'; x.strokeStyle = '#070b14'; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath(); x.moveTo(S / 2, S / 2 - 8); x.lineTo(S / 2 + 6, S / 2 + 6); x.lineTo(S / 2, S / 2 + 2); x.lineTo(S / 2 - 6, S / 2 + 6); x.closePath(); x.stroke(); x.fill(); x.restore();
}
function bigMap() {
  const w = $('map'), pc = (x, z) => `left:${(500 - x) / 10}%;top:${(500 - z) / 10}%`, m0 = story.marker, me = '<svg viewBox="-13 -13 26 26" width="24" height="24"><path d="M0-11 9 9 0 4-9 9z" fill="#fff" stroke="#070b14" stroke-width="2.5"/></svg>'; const c = mapCanvas(); c.className = 'mapc';
  w.innerHTML = `<div class="mapw"></div><div class="side"><h2>Map</h2><div class="lg">${me}<span>You</span>${m0 ? goal + '<span>Where to go next</span>' : ''}<svg width="30" height="10"><path d="M3 5h24" stroke="#ffd98a" stroke-width="5" stroke-linecap="round"/></svg><span>Road to the temple</span><svg width="30" height="10"><path d="M3 5h26" stroke="#ffd98a" stroke-width="5" stroke-linecap="round" stroke-dasharray="1 10"/></svg><span>Lantern path through the valley</span></div>${G.story ? '' : '<p>Click one of your tags to travel there. A tag fades 10 minutes after you spray it.</p><div id="taglist"></div>'}<button class="big alt" data-a="close">Back to game ${kb('M')}</button></div>`;
  const m = w.firstChild; m.append(c); let h = ''; TEMPLES.forEach(t => h += `<span class="mk tp" style="${pc(t.x, t.z)};margin-top:18px">${t.boss ? 'Frozen lake' : 'Temple'}</span>`); h += `<span class="mk" style="${pc(VILLAGE.x, VILLAGE.z)};margin-top:22px">Village</span>`; if (!G.story) G.npcs.filter(n => !n.ped).forEach(n => { if (Math.abs(n.pos.x) > 30) h += `<span class="mk np" style="${pc(n.pos.x, n.pos.z)}">${n.d.n}</span>`; }); if (G.tent) h += `<span class="mk np" style="${pc(G.tent.x, G.tent.z)}">Tent</span>`; G.tags.forEach((t, i) => h += `<button class="mk tag" data-a="go" data-i="${i}" style="${pc(t.x, t.z)};--c:${t.neon}" title="${t.name}"></button>`);
  if (m0) h += goal.replace('"g"', `"mk goal" style="${pc(m0.x, m0.z)}"`); h += me.replace('<svg', `<svg class="mk me" style="${pc(P.pos.x, P.pos.z)};--a:${-P.yaw}rad"`); m.insertAdjacentHTML('beforeend', h);
  if ($('taglist')) $('taglist').innerHTML = G.tags.length ? G.tags.map((t, i) => `<button class="tl" data-a="go" data-i="${i}" style="--c:${t.neon}"><b>${t.name}</b><span>${Math.floor(t.life / 60)}:${String(Math.floor(t.life % 60)).padStart(2, '0')}</span><u style="width:${t.life / TAGLIFE * 100}%"></u></button>`).join('') : '<p class="warn">No active tags. Press G next to a wall.</p>';
}

/* ---------- plošča: telo, izdelava, lik ---------- */
const cardH = (c, a, i, x = '') => `<div class="card t${c.t}" data-a="${a}" data-i="${i}"><b>${CARDS[c.id].n}</b><em>${TIER[c.t]}</em><small>${CARDS[c.id].d}: +${CARDS[c.id].m === 'hp' || CARDS[c.id].m === 'regen' ? CARDS[c.id].v[c.t] : Math.round(CARDS[c.id].v[c.t] * 100) + '%'}</small>${x}</div>`;
const COL = ['#a5162f', '#1d4e7a', '#6a4a8c', '#2f6b4a', '#c98a2c', '#22242f', '#e8e2d4', '#ff5ad0'], NE = ['#1effa8', '#ff2b4e', '#ffc23d', '#33d6ff', '#ff5ad0', '#c8ff3d'], FUR = [null, '#e8722c', '#7c879c', '#2c2d3a', '#f3f3f0', '#9a6238', '#5fa8c9', '#d977b8'];
const sw = (list, k) => `<div class="sw">${list.map(c => `<button data-a="look" data-k="${k}" data-v="${c || ''}" class="${(P.look[k] || '') === (c || '') ? 'on' : ''}" style="--c:${c || SPECIES[P.look.sp].fur}">${c ? '' : 'N'}</button>`).join('')}</div>`;
export const lookH = () => `<div class="lk"><h3>Animal</h3><div class="chips">${Object.entries(SPECIES).map(([k, s]) => `<button data-a="look" data-k="sp" data-v="${k}" class="${P.look.sp === k ? 'on' : ''}">${s.n}</button>`).join('')}</div><h3>Fur</h3>${sw(FUR, 'fur')}<h3>Jacket</h3>${sw(COL, 'jacket')}<h3>Neon</h3>${sw(NE, 'neon')}<h3>Headwear</h3><div class="chips">${Object.entries(HATS).map(([k, s]) => `<button data-a="look" data-k="hat" data-v="${k}" class="${P.look.hat === k ? 'on' : ''}">${s}</button>`).join('')}</div></div>`;
const PIC = { glider: 'glider', kozuh: 'coat', spreji: 'spray' };
export function drawPanel() {
  const p = $('panel'); p.className = 'scr on ' + tab; G.preview = tab === 'lik'; let h = `<nav>${[['telo', 'Body'], ['craft', 'Crafting'], ['lik', 'Character']].map(([k, n]) => `<button data-a="tab" data-v="${k}" class="${tab === k ? 'on' : ''}">${n}</button>`).join('')}<span class="res">${invH()}</span><button data-a="close">Close ${kb('Tab')}</button></nav>`;
  if (tab === 'telo') h += `<div class="cols"><section class="body">${Object.entries(SLOTS).map(([s, n]) => `<div class="slot ${s}"><h3>${n}</h3>${G.equip[s].map((c, k) => c ? cardH(c, 'uneq', s + ':' + k) : '<div class="card empty">empty slot</div>').join('')}</div>`).join('')}</section><section class="inv"><h2>SD cards</h2><p>Click a card to slot it into your body. Fuse two identical cards into a higher tier.</p><div class="cards">${G.cards.map((c, i) => cardH(c, 'eq', i, `<span>${SLOTS[CARDS[c.id].s]}</span>${canFuse(i) ? `<button data-a="fuse" data-i="${i}">Fuse (${c.t + 1} ichor)</button>` : ''}`)).join('') || '<p class="warn">No cards yet. Look inside gifts and monsters.</p>'}</div></section></div>`;
  if (tab === 'craft') h += `<div class="rec">${RECIPES.map((r, i) => { const own = r.once && G.items[r.id] || r.max && G.items[r.id] >= r.max; return `<button data-a="craft" data-i="${i}" class="${own ? 'own' : can(r.c) ? 'ok' : 'nope'}"><span class="pic">${ic(PIC[r.id] || r.id)}</span><b>${r.n}</b><small>${r.d}</small><span>${own ? 'Owned' : cost(r.c)}</span></button>`; }).join('')}</div>`;
  if (tab === 'lik') h += lookH(); p.innerHTML = h;
}

/* ---------- ponudba: kaj daš -> kaj dobiš ---------- */
const GET = [[/wine/i, 'mug'], [/card/i, 'card'], [/gift/i, 'gift'], [/song/i, 'note'], [/graffiti/i, 'spray'], [/cabriolet|car/i, 'car']];
const offer = t => `<div class="of ${can(t.c) ? '' : 'cant'}">${kb('T')}${Object.keys(t.c).length ? cost(t.c) + ic('arr', 'ar') : ''}<span class="get">${ic(t.g || GET.find(g => g[0].test(t.l))?.[1] || 'gift')}</span><em>${t.l}</em></div>`;
export const ui = {
  talk: null,
  flash() { const e = $('hurt'); e.style.transition = 'none'; e.style.opacity = .8; requestAnimationFrame(() => requestAnimationFrame(() => { e.style.transition = 'opacity .6s'; e.style.opacity = 0; })); },
  warp() { const e = $('warp'); e.classList.remove('go'); void e.offsetWidth; e.classList.add('go'); },
  startTalk(n, l) { ui.talk = n; $('talk').innerHTML = `<div class="t"><b>${n.d.n}</b><small>${n.d.sub}</small>${l && !voice.id ? `<p>${l}</p>` : ''}${kb('E')} Next</div>${offer(n.d.t)}`; $('talk').classList.add('on'); }, endTalk() { ui.talk = null; $('talk').classList.remove('on'); },
  bubble(n, t) { $('bub').textContent = t; ui.bn = n; },
  death() { hint(null); $('dead').classList.add('on'); G.unlock(); },
  open(w) { G.state = w === 'map' ? 'map' : 'panel'; $(w).classList.add('on'); w === 'map' ? bigMap() : drawPanel(); G.unlock(); },
  close() { $('map').classList.remove('on'); $('panel').classList.remove('on'); G.preview = false; G.state = 'play'; G.lock(); },
  setTab(t) { tab = t; },
};

/* ---------- namigi, zatemnitev, kino, naslov ---------- */
const HINT = { lmb: [() => mouse('l'), 'Attack'], rmb: [() => mouse('r', 1), 'Hold to swing'], space: [() => '<kbd class="wd"><svg viewBox="0 0 120 30"><path d="M4 8v16h112V8"/></svg></kbd>', 'Jump, then glide'], shift: [() => '<kbd class="wd" style="min-width:170px"><svg viewBox="0 0 34 34"><path d="M17 3 31 18h-7v12H10V18H3z"/></svg></kbd>', 'Sprint, nitro'], e: [, 'Use'], f: [, 'Eat'], 3: [, 'Flakegun'], w: [, 'Forward'] };
let hk = null; export function hint(k = null) { if (k === hk) return; hk = k; const e = $('hint'), h = HINT[k]; e.classList.remove('on'); if (!k) return; e.innerHTML = (h?.[0]?.() || kb(String(k).toUpperCase())) + `<p>${h?.[1] || ''}</p>`; void e.offsetWidth; e.classList.add('on'); }
export const fade = k => { $('fade').style.opacity = clamp(k, 0, 1); };
export const bars = on => { body.classList.toggle('cine', !!on); };
export const title = on => { $('title').classList.toggle('on', !!on); };

/* ---------- izbire (glavni meni in premor) ---------- */
Object.assign(ui, { hint, fade, bars, title, nudge, deny });
const chips = (a, l) => `<div class="chips">${l.map((n, i) => `<button data-a="${a}" data-v="${i}">${n}</button>`).join('')}</div>`;
document.querySelectorAll('[data-op]').forEach(e => { e.innerHTML = `<h3>Graphics</h3>${chips('q', ['Low', 'High', 'Ultra'])}<h3>On-screen text</h3>${chips('sub', ['Off', 'On'])}<small>Subtitles, tasks and labels. The game is made to be heard, so this is off by default.</small>`; });
document.querySelectorAll('[data-keys]').forEach(e => { e.innerHTML = [[kb('W') + kb('A') + kb('S') + kb('D'), 'Move'], [kb('Shift'), 'Sprint, nitro in a car'], [kb('Space'), 'Jump, glide in mid-air'], [mouse('l'), 'Attack, harvest'], [mouse('r'), 'Hold to swing'], [kb('Q'), 'Zip to a point, wrap a monster'], [kb('1') + kb('4'), 'Weapons'], [kb('E'), 'Gift, car, talk'], [kb('T'), 'Trade'], [kb('F'), 'Eat'], [kb('B'), 'Build'], [kb('G'), 'Graffiti checkpoint'], [kb('M'), 'Map, fast travel'], [kb('Tab'), 'Body, crafting, character'], [kb('V'), 'First or third person'], [kb('N'), 'Music'], [kb('W') + ic('arr'), 'Into a wall in mid-air: run up it']].map(([k, t]) => `<div><span>${k}</span>${t}</div>`).join(''); });
const setSub = v => { G.sub = v; body.classList.toggle('sub', v); try { localStorage.xas4asSub = +v; } catch { /* brez shrambe */ } }; { let v = 0; try { v = localStorage.xas4asSub; } catch { } setSub(v === '1'); }
const qUI = () => { document.querySelectorAll('[data-a=q]').forEach(b => b.classList.toggle('on', +b.dataset.v === G.q)); document.querySelectorAll('[data-a=sub]').forEach(b => b.classList.toggle('on', !!+b.dataset.v === !!G.sub)); };
const view = v => { $('menu').dataset.v = v; qUI(); $('menu').scrollTop = 0; };
addEventListener('keydown', e => { if (e.code === 'Escape' && G.state === 'menu') view('home'); });
export function act(d, el) {
  const a = d.a; if (a === 'tab') { tab = d.v; drawPanel(); } if (a === 'eq') { equip(+d.i); drawPanel(); } if (a === 'uneq') { const [s, k] = d.i.split(':'); unequip(s, +k); drawPanel(); } if (a === 'fuse') { fuse(+d.i); drawPanel(); } if (a === 'craft') { craft(+d.i); drawPanel(); } if (a === 'close') ui.close();
  if (a === 'm') view(d.v); if (a === 'new') { if ($('cont').style.display === 'none') $('new').click(); else view('new'); } if (a === 'rst') $('rst').classList.toggle('on');
  if (a === 'q') { G.setQ?.(+d.v); qUI(); } if (a === 'sub') { setSub(!!+d.v); last = {}; qUI(); }
  if (a === 'look') { P.look[d.k] = d.v || null; rebuildPlayer(); sfx('build', .4); if (G.state === 'menu') $('mlook').innerHTML = lookH(); else drawPanel(); } if (a === 'go') { const t = G.tags[+d.i]; if (t) { ui.close(); teleport(t.x, t.y, t.z); ev('travel'); } }
}

/* ---------- led in razpoke ob robu zaslona (narisano enkrat) ---------- */
{
  let s = 7; const r = () => (s = s * 16807 % 2147483647) / 2147483647, mk = (id, f) => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; f(c.getContext('2d')); $(id).append(c); };
  const edge = () => { const t = r() * 4000; return t < 1280 ? [t, 0, Math.PI / 2] : t < 2560 ? [t - 1280, 720, -Math.PI / 2] : t < 3280 ? [0, t - 2560, 0] : [1280, t - 3280, Math.PI]; };
  mk('cold', x => { x.lineCap = 'round'; const fern = (a, b, d, l, w) => { if (l < 5) return; const n = Math.ceil(l / 9); let u = a, v = b; for (let i = 0; i < n; i++) { const q = l / n, u2 = u + Math.cos(d) * q, v2 = v + Math.sin(d) * q; x.lineWidth = w * (1 - i / n) + .4; x.beginPath(); x.moveTo(u, v); x.lineTo(u2, v2); x.stroke(); u = u2; v = v2; d += (r() - .5) * .24; if (i && w > .6) for (const k of [-1, 1]) if (r() < .72) fern(u, v, d + k * (.8 + r() * .4), l * (.16 + r() * .34) * (1 - i / n), w * (.4 + r() * .3)); } }; for (let i = 0; i < 340; i++) { const [a, b, d] = edge(), k = Math.min(1, Math.hypot(a - 640, (b - 360) * 1.7) / 800); x.strokeStyle = `rgba(${220 + r() * 35 | 0},${240 + r() * 15 | 0},255,${.35 + r() * .5})`; fern(a, b, d + (r() - .5) * 1.1, (26 + r() * r() * 210) * k, 1.2 + r() * 1.8); } });
  mk('stone', x => { const crack = (a, b, d, l, w) => { x.lineWidth = w; x.beginPath(); x.moveTo(a, b); for (let q = 0; q < l; q += 14) { d += (r() - .5) * .9; a += Math.cos(d) * 14; b += Math.sin(d) * 14; x.lineTo(a, b); if (w > 1 && r() < .16) { const p = [a, b, d + (r() < .5 ? 1 : -1) * .9, l * .4, w * .55]; x.stroke(); crack(...p); x.lineWidth = w; x.beginPath(); x.moveTo(a, b); } } x.stroke(); }; for (let i = 0; i < 26; i++) { const [a, b, d] = edge(), l = 120 + r() * 240, w = 2 + r() * 4, k = s; x.strokeStyle = 'rgba(225,228,214,.5)'; crack(a + 2, b + 2, d, l, w); s = k; x.strokeStyle = 'rgba(16,18,14,.9)'; crack(a, b, d, l, w); } });
}

/* ---------- HUD ---------- */
let hT = 0, last = {}, bossT = null; const set = (id, v) => { if (last[id] !== v) { last[id] = v; $(id).innerHTML = v; } }, bar = (id, v, low) => { const e = $(id); e.style.setProperty('--v', clamp(v, 0, 1)); e.classList.toggle('low', v < low); };
// oznaka cilja: romb nad ciljem, ob robu zaslona puščica
function marker() {
  const e = $('mk'), m = G.cine ? null : story.marker; if (!m) { e.style.display = 'none'; return; }
  const d = Math.hypot(m.x - P.pos.x, m.y - P.pos.y, m.z - P.pos.z), v = V(m.x, m.y, m.z).applyMatrix4(G.camera.matrixWorldInverse), back = v.z > 0; v.applyMatrix4(G.camera.projectionMatrix); let x = v.x, y = v.y; if (back) { x = -x; y = -y; }
  const lx = .93, up = .78, dn = .5, edge = back || Math.abs(x) > lx || y > up || y < -dn; if (edge) { if (!x && !y) y = -1; const k = Math.min(lx / Math.abs(x || 1e-6), (y > 0 ? up : dn) / Math.abs(y || 1e-6)); x *= k; y *= k; }
  e.style.display = 'block'; e.classList.toggle('edge', edge); e.style.transform = `translate(${(x + 1) / 2 * innerWidth}px,${(1 - y) / 2 * innerHeight}px)`; e.style.opacity = edge ? 1 : clamp((d - 1.5) / 3, 0, 1); if (edge) e.style.setProperty('--a', Math.atan2(x * innerWidth, y * innerHeight) + 'rad'); const t = d > 8 ? String(Math.round(d)) : ''; if (last.mk !== t) e.lastChild.textContent = last.mk = t;
}
const WHO = { badger: ['DJ Badger', '#7dffce'], zeus: ['Zeus', '#ffd35c'], breda: ['Mrs. Breda', '#ffb866'], tim: ['Tim', '#ffd98a'], frost: ['Father Frost.exe', '#8fdcff'], twig: ['Sister Twig', '#ff9dad'], hydra: ['Hydra', '#ff8296'], baron: ['Baron Raccoon', '#ffa6e4'], ped1: ['Passer-by', '#dbe5f3'], ped2: ['Passer-by', '#dbe5f3'] };
const lineOf = id => { const l = Array.isArray(LINES) ? LINES.find(l => l[0] === id)?.slice(1) : LINES?.[id]; return l && (Array.isArray(l) ? l : [l.who || l.w, l.text || l.t]); };
function subtitle() { const id = G.sub && voice.id || ''; if (last.sub === id) return; last.sub = id; const l = id && lineOf(id), e = $('subt'); e.classList.toggle('on', !!l); if (l) { const w = WHO[l[0]] || [l[0], '#fff']; e.innerHTML = `<b style="--c:${w[1]}">${w[0]}:</b> ${l[1].replace(/\[[^\]]*\]\s*/g, '')}`; } }
const USE = [[/present/i, 'gift'], [/drive|borrow/i, 'car'], [/sleep/i, 'moon'], [/talk|chat/i, 'talk']];
export function updateUI(dt, prompt) {
  const v = V(); for (let i = nums.length - 1; i >= 0; i--) { const n = nums[i]; n.t += dt; if (n.t > 1.1) { n.e.remove(); nums.splice(i, 1); continue; } v.copy(n.p); v.y += n.t * 1.2; v.project(G.camera); n.e.style.display = v.z < 1 ? '' : 'none'; n.e.style.transform = `translate(${(v.x + 1) / 2 * innerWidth + n.o}px,${(1 - v.y) / 2 * innerHeight}px)`; n.e.style.opacity = 1 - smooth(.6, 1.1, n.t); }
  const b = $('bub'); if (G.sub && ui.bn && ui.bn.bub > 0) { v.set(ui.bn.pos.x, ui.bn.pos.y + 2.2, ui.bn.pos.z).project(G.camera); b.style.display = v.z < 1 ? 'block' : 'none'; b.style.transform = `translate(-50%,-100%) translate(${(v.x + 1) / 2 * innerWidth}px,${(1 - v.y) / 2 * innerHeight}px)`; } else b.style.display = 'none';
  marker(); subtitle(); const hp = P.hp / maxHp(), cine = !!G.cine; $('stone').style.opacity = cine ? 0 : P.frozen > 0 ? .95 : clamp(P.stone, 0, 1) * .8; $('cold').style.opacity = cine ? 0 : clamp((38 - P.warm) / 32, 0, 1); $('low').style.opacity = cine ? 0 : clamp((.36 - hp) / .26, 0, 1) * .9; $('low').classList.toggle('on', hp < .36);
  if ((hT -= dt) > 0) return; hT = .07; body.classList.toggle('story', !!G.story); body.classList.toggle('bldg', !!G.build); qUI(); gains(); bar('b-hp', hp, .3); set('hpn', String(Math.max(0, Math.ceil(P.hp)))); bar('b-warm', P.warm / 100, .3); bar('b-food', P.food / 100, .25); set('foodn', G.inv.hrana ? String(G.inv.hrana) : ''); bar('b-en', P.en / 100, .15);
  if (!G.story) set('invb', invH()); drawQ(); const lb = (prompt || '').replace(/<kbd>.*?<\/kbd>\s*/, ''); set('prompt', prompt ? `${kb((/<kbd>(.*?)<\/kbd>/.exec(prompt) || [, 'E'])[1])}${lb ? ic(USE.find(u => u[0].test(lb))?.[1] || 'talk') : ''}<span>${lb}</span>` : ''); $('prompt').style.display = prompt && hk !== 'e' ? '' : 'none';
  $('bar').className = G.build && !P.car ? 'bld' : ''; if (G.build && !P.car) { const p = PIECES[G.sel]; set('bar', `<p><span>${cost(p.c)}<em class="sub-n">${G.sub ? p.n : ''}</em></span><span>${mouse('l')}${ic('ok')}</span><span>${kb('R')}${ic('rot')}</span><span>${kb('X')}${ic('x')}</span></p>` + PIECES.map((p, i) => `<div class="s ${i === G.sel ? 'on' : ''} ${can(p.c) ? '' : 'no'}"><u>${i + 1}</u>${ic(p.id === 'ogenj' ? 'warm' : p.id)}</div>`).join('')); }
  else set('bar', P.car ? '' : WEAPONS.map((w, i) => G.story && !has(i) ? '' : `<div class="s ${i === P.weapon ? 'on' : ''} ${has(i) ? '' : 'no'}"><u>${i + 1}</u>${ic(has(i) ? w.id : 'lock')}${i === 3 && has(i) ? `<b>${G.items.bunkice}</b>` : ''}</div>`).join(''));
  const h = (G.day * 24) % 24, wx = P.coldRate < 0 ? ['warm', 'warming up'] : G.storm > .5 ? ['flake', 'blizzard'] : G.night > .5 ? ['moon', 'freezing night'] : ['sun', 'daylight']; set('clock', `${ic(wx[0])}${G.holdDay ? '' : `${String(h | 0).padStart(2, '0')}:${String(h % 1 * 60 | 0).padStart(2, '0')}`}${G.sub ? ` <small>${wx[1]}</small>` : ''}`);
  const sp = P.car ? Math.abs(P.car.f) * 3.6 : P.vel.length() * 3.6; set('speed', P.car || P.web || P.glide || P.zip ? `${Math.round(sp)}<small> km/h</small>${P.car ? `<u><i style="width:${P.car.nitro}%"></i></u>` : ''}` : ''); $('cross').className = G.build ? 'b' : P.weapon === 2 ? 'g' : ''; $('cross').style.display = P.car ? 'none' : '';
  const e = G.enemies.filter(e => e.agro && (e.home || e.s.boss)).sort((a, b) => b.max - a.max)[0], B = $('boss'); B.style.display = e ? '' : 'none'; if (e) { if (bossT?.e !== e) { bossT = { e, hp: e.hp }; $('bosse').setAttribute('href', e.type === 'hidra' ? '#i-slit' : '#i-eye'); $('bossc').style.display = e.type === 'hidra' ? '' : 'none'; set('bossn', e.s.n); } if (e.hp < bossT.hp) { B.classList.remove('hit'); void B.offsetWidth; B.classList.add('hit'); } bossT.hp = e.hp; for (const i of ['bossb', 'bossg']) $(i).style.setProperty('--v', clamp(e.hp / e.max, 0, 1)); } minimap();
}
