import { THREE, G, V, H, Kit, clamp, lerp, smooth, angDiff, floorAt, burst, pick, rr, pathAt, ROAD, LIP, VALE, VILLAGE, TEMPLES } from './core.js';
import { P, maxHp, updateCamera } from './player.js';
import { spawnEnemy, removeEnemy, vanish, clearShots } from './enemies.js';
import { enterCar } from './cars.js';
import { placeNpcs } from './npc.js';
import { L } from './level.js';
import { voice, say, hush as hushV, fx, sfx, setTrack } from './audio.js';
import { hint, fade, bars, title } from './ui.js';

/* Linearna zgodba, odseki 0-13 (glej STORY.md). Vse teče na čas igre dt.
   Pripoved: tell() da vrstice v vrsto, ena za drugo; run() je zaporedje korakov (vrstica, sekunde, funkcija). */
export const story = { i: 0, marker: null, did: {}, t: 0 };
const spot = k => L.spots[k];
const N = 14, GX = 213, dist = (x, z) => Math.hypot(P.pos.x - x, P.pos.z - z), T1 = TEMPLES[0], T4 = TEMPLES[3], TIM = [156, 38];
let F = {}, Q = [], cur = null, curT = 0, seq = null, tw = [], shot = null, blend = 0, deadT = 0, fk = 0, fTo = 0, fSp = 1, hk = null, goalBest = 1e9, idle = 0, cool = {}, star = null;

/* ---------- glas ---------- */
// vrstica ali [vrstica, pogoj]: če pogoj na vrsti ne velja več, se preskoči
const tell = (...l) => l.forEach(q => Q.push(Array.isArray(q) ? q : [q]));
const quiet = () => !cur && !Q.length && !voice.busy;
const hush = () => { hushV(); Q = []; cur = null; };
const WHO = { br: 'Mrs. Breda', b0: 'Mrs. Breda', t: 'Tim Threequarters', f: 'Father Frost.exe', w: 'Sister Twig' };
function speakQ(dt) {
  if (cur) { curT += dt; if (curT > .1 && !voice.busy || curT > 16) cur = null; else { const who = WHO[cur] || WHO[cur.replace(/\d+$/, '')]; if (who && G.npcs) for (const n of G.npcs) if (n.d?.n === who) n.bub = .3; return; } }
  while (Q.length && !voice.busy) { const [id, ok] = Q.shift(); if (ok && !ok()) continue; cur = id; curT = 0; say(id); break; }
}
const every = (k, s) => (cool[k] || -1e9) < G.t - s && (cool[k] = G.t, true);

/* ---------- zaporedje, prehodi ---------- */
const run = (...s) => { seq = { s, i: 0, t: 0, on: 0 }; };
function tickSeq(dt) {
  for (let n = 0; seq && n < 20; n++) {
    const q = seq, s = q.s[q.i]; if (q.i >= q.s.length) { seq = null; return; } let done = false;
    if (typeof s === 'number') { q.t += dt; dt = 0; done = q.t >= s; } else if (typeof s === 'string') { if (!q.on) { tell(s); q.on = 1; return; } done = quiet(); } else done = s() !== false;
    if (seq !== q) return; if (!done) return; q.i++; q.t = q.on = 0;
  }
}
const tween = (d, f) => tw.push({ d, f, t: 0 });
function tickTw(dt) { for (const q of [...tw]) { q.t += dt; const k = Math.min(1, q.t / q.d); q.f(k); if (k >= 1) { const i = tw.indexOf(q); if (i >= 0) tw.splice(i, 1); } } }
const fadeTo = (k, s = .6) => { fTo = k; fSp = 1 / s; };
function tickFade(dt) { if (fk === fTo) return; fk = fk < fTo ? Math.min(fTo, fk + dt * fSp) : Math.max(fTo, fk - dt * fSp); fade(fk); }

/* ---------- kamera ---------- */
// gladka krivulja skozi ključe [t, x,y,z, gx,gy,gz, fov]
const spline = K => t => { const n = K.length, m = K[0].length; t = clamp(t, K[0][0], K[n - 1][0]); let i = 0; while (i < n - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], h = b[0] - a[0], u = (t - a[0]) / h, o = [], sl = (j, c) => { const p = K[Math.max(0, j - 1)], q = K[Math.min(n - 1, j + 1)]; return j === 0 || j === n - 1 ? 0 : (q[c] - p[c]) / (q[0] - p[0]); }; for (let c = 1; c < m; c++) { const A = sl(i, c) * h, B = sl(i + 1, c) * h; o.push((2 * u ** 3 - 3 * u * u + 1) * a[c] + (u ** 3 - 2 * u * u + u) * A + (3 * u * u - 2 * u ** 3) * b[c] + (u ** 3 - u * u) * B); } return o; };
const camAt = o => { const c = G.camera; c.position.set(o[0], Math.max(o[1], H(o[0], o[2]) + .4), o[2]); c.lookAt(o[3], o[4], o[5]); c.fov = o[6]; c.updateProjectionMatrix(); };
const setShot = f => { shot = { f: typeof f === 'function' ? f : spline(f), t: 0 }; };
// konec: končno stanje, enako po ogledu in po preskoku. mix: sekunde prehoda na igralca, 0 = rez
function cine(shotF, steps, end, mix = 1.2) { G.cine = { end, mix }; bars(true); hint(hk = null); setShot(shotF); P.vel.set(0, 0, 0); P.glide = false; P.web = P.zip = null; G.rmb = false; for (const k in G.keys) G.keys[k] = false; run(...steps, endCine); }
function endCine() { const c = G.cine; if (!c) return; G.cine = null; seq = null; tw = []; bars(false); shot = null; if (c.mix) blend = c.mix; else G.camSnap = 1; story.from = { p: G.camera.position.clone(), q: G.camera.quaternion.clone(), f: G.camera.fov, d: c.mix }; c.end(); return false; }
export function skipCine() { if (!G.cine) return; hush(); if (G.cine.mix > .6) G.cine.mix = .6; endCine(); }
export function storyCam(dt) {
  if (G.cine && shot) { shot.t += dt; camAt(shot.f(shot.t)); return true; }
  if (blend > 0) { blend -= dt; updateCamera(dt); const s = story.from, k = smooth(0, 1, 1 - blend / s.d), c = G.camera; c.position.lerpVectors(s.p, c.position.clone(), k); c.quaternion.copy(s.q.clone().slerp(c.quaternion, k)); c.fov = lerp(s.f, c.fov, k); c.updateProjectionMatrix(); const g = H(c.position.x, c.position.z) + .3; if (c.position.y < g) c.position.y = g; return true; }
  return false;
}

/* ---------- pomočniki ---------- */
const put = (x, z, yaw, y = H(x, z)) => { if (P.car) { P.car.driver = null; P.car = null; } P.pos.set(x, y + .15, z); P.vel.set(0, 0, 0); P.web = P.zip = P.climb = null; P.glide = false; P.yaw = P.face = yaw; P.pitch = -.05; P.grounded = false; };
const yawTo = (x, z) => Math.atan2(x - P.pos.x, z - P.pos.z);
const heal = () => Object.assign(P, { hp: maxHp(), warm: Math.max(85, P.warm), food: Math.max(60, P.food), en: 100, stone: 0, frozen: 0, inv: 1.5 });
const mob = (type, x, z, o = {}) => { const y = H(x, z), e = spawnEnemy(type, x, (o.s?.fly || type === 'harpija' ? y + 10 : y + .1), z, null, o); e.agro = true; e.yaw = Math.atan2(P.pos.x - x, P.pos.z - z); return e; };
const clearMobs = (far = -1) => { for (const e of [...G.enemies]) if (!e.s.boss && dist(e.pos.x, e.pos.z) > far) far < 0 ? removeEnemy(e) : vanish(e); };
const boss = t => G.enemies.find(e => e.type === t && e.s.boss && !e.dead);
const ease = n => Math.round(n * Math.max(.4, .8 ** (F.tries || 0))); // po vsaki smrti šef udari 20 % šibkeje
const hasBoss = t => F.boss = boss(t) || (t === 'kiklop' ? spawnEnemy('kiklop', T1.x + 14, H(T1.x + 14, T1.z - 14) + .1, T1.z - 14, G.temples[0], { hp: 1400, dmg: ease(19), rock: ease(11), boss: 1, bolt: .62, rest: .9, wind: 1.05, see: 40 }) : spawnEnemy('hidra', T4.x, T4.y + .1, T4.z, G.temples[3], { hp: 1850, dmg: ease(16), acid: ease(12), boss: 1, bolt: .62, see: 46 }));
const car = () => F.car ||= G.cars.find(c => c.type === 'kadilak' && !c.ai);
function parkCar(x, z, yaw) { const c = car(); if (c === P.car) return; c.pos.set(x, H(x, z) + .1, z); c.vel.set(0, 0, 0); c.yaw = yaw; c.f = 0; c.set = false; c.nitro = 100; for (const o of G.cars) if (o !== c && !o.ai && Math.hypot(o.pos.x - x, o.pos.z - z) < 7) { o.pos.x -= 60; o.set = false; } }
const spotCar = () => { const s = spot('car'); parkCar(s.x, s.z, s.yaw); };
// zlata darila stojijo na oltarjih, kjer v zgodbi leži zvezda
const gold = on => { for (const n of G.nodes) if (n.kind === 'gold') { if (on ? n.dead > 1e8 : !n.dead) { n.dead = on ? 0 : 1e9; n.show(on); } } };
// promet ne zavije na zadnji del ulice pred vrati (križišče x 203, z 29)
function keepLane(now) {
  for (const c of G.cars) { const a = c.ai; if (!a) continue; const lane = p => p[0] === 7 && p[1] === 4;
    if (lane(a.b) || lane(a.a)) { if (now || Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z) > 90) { c.pos.set(-142, .1, rr(-16, 16)); a.a = [1, 4]; a.b = [1, 3]; c.yaw = Math.PI; c.f = 6; } else if (lane(a.b)) a.b = a.a[1] !== 4 ? [6, a.a[1]] : [6, 3]; } }
}
const ahead = (path, m = 12, up = 2) => { const q = pathAt(P.pos.x, P.pos.z, path), s = path[Math.min(path.length - 1, q.i + (q.d > 45 ? 3 : m))]; return { x: s.x, y: Math.max(s.y, H(s.x, s.z)) + up, z: s.z }; };
const left = path => { const q = pathAt(P.pos.x, P.pos.z, path); return (path.length - 1 - q.i) * 3 + q.d; };
const at = (p, up = 2.4) => ({ x: p.x, y: H(p.x, p.z) + up, z: p.z });
const starAt = (x, y, z) => { star = L.star(x, y, z); }, noStar = () => { star = null; L.star(null); };
const gate = (open, smash) => L.gate(open, smash), light = k => L.light(k);
const vi = VALE.reduce((b, s, i) => Math.hypot(s.x - VILLAGE.x, s.z - VILLAGE.z) < Math.hypot(VALE[b].x - VILLAGE.x, VALE[b].z - VILLAGE.z) ? i : b, 0);

// okoli smreke pod rdečimi lučkami do Brede: kot do nje po krajši strani, oznaka teče pred igralcem
const BA = Math.atan2(12.5, 9.5), arc = () => angDiff(Math.atan2(P.pos.z, P.pos.x), BA), round = () => { const d = arc(); if (Math.abs(d) < .75) return { x: 9.5, y: 2.5, z: 12.5 }; const a = Math.atan2(P.pos.z, P.pos.x) + Math.sign(d) * .7; return { x: Math.cos(a) * 15.4, y: 2, z: Math.sin(a) * 15.4 }; };

// kdor pade v dolino, preden ima krila, se zbudi na kontrolni točki
function fell(dt) { if (F.up) { if (fk >= 1) { S[story.i].at(); G.camSnap = 1; F.up = F.low = 0; fadeTo(0, .7); } return; } F.low = P.pos.z < -110 && P.pos.y < 22 ? (F.low || 0) + dt : 0; if (F.low > 2) { F.up = 1; fadeTo(1, .5); } }

/* ---------- odseki ---------- */
const S = [
  { // 0 uvod: smreka sveti, Olymp jo ugasne
    at: () => put(-10, -17, 1.4, 0),
    enter() {
      G.tree = 1; G.pow = 1; const a0 = 2.2, orb = t => { const a = a0 + t * .085, r = 31 - 3 * Math.sin(t * .12); return [Math.sin(a) * r, 5 + t * .55, Math.cos(a) * r, 0, 17 + t * .6, 0, 66]; };
      cine(orb, [1.2, 'z1', 'z2', .3, () => {
        const c = orb(shot.t); fx('x_off'); setShot([[0, ...c], [2.6, -22, 9, -27, 0, 17, 0, 56], [6.5, -14.5, 2.6, -23.5, 0, 8, 0, 60], [9, -13.2, 2.1, -21.8, -2, 5, 0, 66]]);
        tween(1.9, k => { G.tree = 1 - k; }); tween(1.5, k => { G.pow = k >= 1 ? .05 : lerp(1, .05, Math.floor(k * 5) / 5) * (Math.random() < .25 ? .5 : 1); });
      }, 4.4, () => { sfx('warp', .3); tween(1.5, k => { G.pow = k > .8 ? 1 : k < .15 ? .7 : k < .3 ? .08 : k < .42 ? .9 : k < .62 ? .15 : .8; }); }, 1.9],
      () => { G.tree = 0; G.pow = 1; tell('b1'); next(); });
    }, tick: () => false,
  },
  { // 1 do Brede
    at: () => put(-10, -17, 1.4, 0), enter() { F.p0 = P.pos.clone(); tell('b2'); },
    tick() {
      if (!F.met && dist(9.5, 12.5) < 5) { F.met = 1; Q = Q.filter(q => q[0][0] !== 'b' || q[0][1] === 'r'); if (cur === 'b1' || cur === 'b2') hush(); run('br1', 'br2', () => { G.items.snezinkomet = true; sfx('gift'); burst(V(9.5, 1.5, 12.5), '#33d6ff', 40, 4, 3); }, 'b0', () => { F.done = 1; }); }
      return F.done;
    }, marker: () => F.met ? null : round(), left: () => Math.abs(arc()) * 15 + 4,
  },
  { // 2 psi pred vrati
    at: () => put(7, 16, 0, 0),
    enter() { clearMobs(); F.dogs = [[28, 31], [-8, 34], [33, 4]].map(([x, z]) => mob('kerber', x, z, { dmg: 8, keep: 48 })); tell(['b3', () => F.dogs.some(e => !e.dead)]); },
    tick() { if (F.dogs.some(e => !e.dead)) return false; tell('b4', ['b5', () => story.i === 3]); return true; }, marker: () => near(F.dogs),
  },
  { // 3 na mreži do Tima
    at: () => put(13, 27, Math.PI / 2, 0), enter() { spotCar(); L.resetRings(); },
    tick() { keepLane(); if (P.web && !F.sw) { F.sw = 1; tell(['b6', () => story.i === 3]); } return dist(...TIM) < 13; },
    marker() { if (P.pos.x > 122) return at({ x: TIM[0], z: TIM[1] }); const r = L.rings.filter(r => r.kind === 'swing' && r.on && r.x > P.pos.x + 3).sort((a, b) => a.x - b.x)[0]; return r && r.x < P.pos.x + 60 ? { x: r.x, y: r.y, z: r.z } : { x: Math.min(TIM[0], P.pos.x + 40), y: 9, z: 29 }; }, left: () => dist(...TIM), path: 1,
  },
  { // 4 letnik 1936
    at: () => put(150, 35.5, 1.9, 0), enter(re) { keepLane(re); gate(false); if (car() !== P.car) { const s = spot('car'); if (re || Math.hypot(car().pos.x - s.x, car().pos.z - s.z) > 3) spotCar(); } tell(['t1', () => story.i === 4], ['t2', () => story.i < 6]); },
    tick() { keepLane(); if (P.car && P.car !== car() && P.pos.x < 120) return false; fetchCar(); return !!P.car; }, marker: () => at(car().pos, 2.6), left: () => dist(car().pos.x, car().pos.z),
  },
  { // 5 skozi vrata
    at() { spotCar(); const s = spot('car'); put(s.x, s.z - 3, s.yaw, 0); }, enter(re) { F.push = 0; gate(false); keepLane(re); if (re) { P.car = null; enterCar(car()); } tell(['b7', () => !F.open]); },
    tick(dt) {
      keepLane(); const c = P.car, near = Math.abs(P.pos.z - 29) < 8, push = (c ? G.keys.KeyW : P.cd > 0) && P.pos.x > GX - 7 && P.pos.x < GX + 4 && near; F.push = push ? F.push + dt : Math.max(0, F.push - dt);
      if (!F.open && (c && near && c.vel.x > 9 && P.pos.x + 2.2 + c.vel.x * dt * 2 > GX - .6 && P.pos.x < GX + 3 || F.push > (c ? .9 : 1.6) || P.pos.x > GX + 5)) { F.open = 1; gate(true, true); fx('x_gate'); P.shake = 1; burst(V(GX, 1.5, P.pos.z), '#ffd9a0', 120, 14, 5); if (c) c.vel.x = Math.max(c.vel.x, 14); if (cur === 'b7' || cur === 't2') hush(); }
      if (!c) fetchCar(); return F.open && P.pos.x > GX + 3;
    }, marker: () => P.car || dist(car().pos.x, car().pos.z) > 70 ? { x: GX, y: 3, z: 29 } : at(car().pos, 2.6), left: () => Math.max(0, GX - P.pos.x),
  },
  { // 6 cesta v hrib, harpije
    at() { const s = ROAD[9], c = car(); if (c === P.car) P.car = null; parkCar(s.x, s.z, Math.atan2(s.tx, s.tz)); put(s.x, s.z - 3, Math.atan2(s.tx, s.tz)); }, enter(re) { gate(true); F.g = 0; if (re) enterCar(car()); clearMobs(); if (!re) tell('z3'); tell(['b8', () => story.i === 6 && left(ROAD) > 90]); hasBoss('kiklop'); },
    tick() {
      const i = pathAt(P.pos.x, P.pos.z, ROAD).i, g = [[8, 1], [34, 2], [58, 2]][F.g]; if (g && i > g[0] && (F.g || cur === 'b8' || i > 40)) { F.g++; const s = ROAD[Math.min(ROAD.length - 1, i + 15)]; for (let k = 0; k < g[1]; k++) mob('harpija', s.x + rr(-9, 9), s.z + rr(-9, 9), { dmg: 5, hp: 40 }); }
      const l = dist(T1.x + 14, T1.z); if (l < 72 && !F.b9) { F.b9 = 1; tell(['b9', () => !F.hit]); } if (dist(T1.x, T1.z) < 40 || boss('kiklop')?.agro) return true;
    }, marker: () => ahead(ROAD), left: () => left(ROAD), path: 1,
  },
  { // 7 kiklop
    at: () => put(356, -58, -2.0), enter() { gate(true); if (!F.starUp) { hasBoss('kiklop'); } else starAt(...F.starUp); for (const e of [...G.enemies]) if (e.type === 'harpija') vanish(e); },
    tick(dt) {
      fell(dt); const e = F.boss; if (!F.starUp) { if (e.agro && !F.roar) { F.roar = 1; fx('x_giant'); tell(['b10', () => !e.dead]); } if (e.hp < e.max) F.hit = 1; if (!e.dead) return false; if (cur === 'b10' || cur === 'b9') hush(); tell('z4'); F.starUp = [T1.x, G.temples[0].top + 1, T1.z]; starAt(...F.starUp); }
      if (!star.taken) return false; noStar(); tell('b11'); return true;
    }, marker: () => star ? { x: star.x, y: star.y + 2.6, z: star.z } : F.boss && !F.boss.dead ? { x: F.boss.pos.x, y: F.boss.pos.y + 6.4, z: F.boss.pos.z } : null, left: () => star ? dist(star.x, star.z) : null,
  },
  { // 8 Father Frost.exe na robu
    at: () => put(T1.x, T1.z - 17, Math.PI), enter() { },
    tick(dt) { if (!F.met) fell(dt); const s = spot('frost'); if (!F.met && dist(s.x, s.z) < 6) { F.met = 1; run(quiet, 'f1', () => { G.items.glider = true; sfx('gift'); burst(V(s.x, H(s.x, s.z) + 1.6, s.z), '#33d6ff', 60, 5, 4); }, 'f2', () => { F.done = 1; }); } if (F.met && P.pos.y < 24) { G.items.glider = true; seq = null; return true; } return F.done; },
    marker: () => F.met ? null : at(spot('frost'), 2.8), left: () => dist(spot('frost').x, spot('frost').z),
  },
  { // 9 let v dolino
    at() { const s = LIP.at(-3); put(s.x, s.z, Math.atan2(VALE[0].x - s.x, VALE[0].z - s.z), floorAt(s.x, s.z, H(s.x, s.z) + 3)); },
    enter(re) {
      G.items.glider = true; F.air = 0; L.resetRings(); if (re || P.pos.y < 24 || dist(LIP.at(-1).x, LIP.at(-1).z) > 30) return; const p = P.pos, a = Math.atan2(VALE[0].x - p.x, VALE[0].z - p.z), s = Math.sin(a), c = Math.cos(a), k = G.camera, d = k.getWorldDirection(V());
      const A = VALE[6], B = VALE[26], C = VALE[vi]; P.yaw = P.face = a; P.pitch = -.12;
      cine([[0, k.position.x, k.position.y, k.position.z, k.position.x + d.x * 20, k.position.y + d.y * 20, k.position.z + d.z * 20, k.fov], [1.7, p.x + s * 5 + c * 5, p.y + 5, p.z + c * 5 - s * 5, B.x, 8, B.z, 60], [4.4, p.x + s * 26, p.y + 3, p.z + c * 26, C.x, 6, C.z, 50]], [4.5], () => { }, 1.4);
    },
    tick() { if (!P.grounded && P.pos.y < 34 && P.pos.z < -128 && !F.air) { F.air = 1; tell(['b12', () => story.i === 9]); } return dist(VILLAGE.x, VILLAGE.z) < 34; },
    marker: () => { const m = ahead(VALE, 13, 3); if (P.glide) m.y = Math.max(m.y, P.pos.y - 9); return m; }, left: () => left(VALE) - (VALE.length - 1 - vi) * 3, path: 1,
  },
  { // 10 vas, Sister Twig
    at() { const s = VALE[Math.max(0, vi - 7)]; put(s.x, s.z, Math.atan2(s.tx, s.tz)); }, enter() { light(0); },
    tick() { const s = spot('twig'); if (!F.met && dist(s.x, s.z) < 6.5) { F.met = 1; run(quiet, 'w1', () => { light(1); sfx('gift'); heal(); P.warm = P.food = 100; burst(V(P.pos.x, P.pos.y + 1, P.pos.z), '#1effa8', 60, 5, 4); }, 'w2', () => { F.done = 1; }); } return F.done; },
    marker: () => F.met ? null : at(spot('twig'), 2.8), left: () => dist(spot('twig').x, spot('twig').z),
  },
  { // 11 gozd, zasedi
    at() { const s = VALE[Math.min(VALE.length - 1, vi + 4)]; put(s.x, s.z, Math.atan2(s.tx, s.tz)); }, enter() { light(1); clearMobs(); F.a = F.b = 0; },
    tick() {
      if (!F.a && dist(85, -292) < 52) { F.a = [mob('meduza', 80, -292, { dmg: 9, keep: 60 }), mob('minotaver', 68, -297, { dmg: 13, keep: 60 })]; tell(['b13', () => F.a && !F.a[0].dead]); }
      if (!F.b && dist(20, -322) < 40) { F.b = [[-8, -332], [-2, -340], [2, -322]].map(([x, z]) => mob('kerber', x, z, { dmg: 8, keep: 60 })); }
      return dist(T4.x, T4.z) < 40;
    }, marker: () => near([...F.a || [], ...F.b || []], 26) || ahead(VALE), left: () => left(VALE), path: 1,
  },
  { // 12 hidra
    at() { put(T4.x + 25, T4.z + 3, yawTo(T4.x, T4.z)); P.yaw = P.face = yawTo(T4.x, T4.z); },
    enter(re) {
      clearMobs(0); clearShots(); if (F.starUp) return starAt(...F.starUp); const e = hasBoss('hidra'); if (re) { tell(['b14', () => !e.dead]); return; }
      if (P.hp < 60) P.hp = 60; const x = T4.x, y = T4.y, z = T4.z; S[12].at(); e.pos.y = y - 9.5; e.agro = false;
      cine([[0, x + 34, y + 13, z + 22, x, y + 2, z, 52], [4.5, x + 24, y + 5, z - 14, x - 4, y + 4, z, 50], [8.5, x + 13, y + 1.8, z - 13, x, y + 1.2, z, 48], [11.5, x + 14, y + 1.6, z - 8, x, y + 3.5, z, 54], [17, x + 13, y + 2.4, z + 2, x, y + 6, z, 56], [21, x + 20, y + 3.6, z + 3, x, y + 5, z, 62]], ['z5', () => {
        tween(3.4, () => { P.shake = .25; if (Math.random() < .5) { const a = rr(0, 6.28), r = rr(1, 6); burst(V(x + Math.sin(a) * r, y + .3, z + Math.cos(a) * r), '#1effa8', 8, 4, 5); } });
      }, 'z6', () => { F.roar = 1; fx('x_roar'); sfx('boom'); for (let i = 0; i < 6; i++) burst(V(x + rr(-4, 4), y + .5, z + rr(-4, 4)), pick(['#1effa8', '#cfefff']), 70, 9, 9); tween(2.4, k => { e.pos.y = lerp(y - 9.5, y + .1, 1 - (1 - k) ** 3); }); }, 2.2, 'h1', .2], () => { e.pos.y = y + .1; e.agro = true; e.cd = 2.5; P.yaw = P.face = yawTo(x, z); P.pitch = .06; tell(['b14', () => !e.dead]); }, 1.3);
    },
    tick(dt) {
      const e = F.boss; if (!F.starUp) { const k = e.hp / e.max; if (k < .6 && !F.h2) { F.h2 = 1; tell(['h2', () => !e.dead]); } if (k < .25 && !F.z7) { F.z7 = 1; tell(['z7', () => !e.dead]); } if (!e.dead) return false; hush(); clearShots(); tell('b15'); F.starUp = [T4.x, T4.y + .1, T4.z]; F.w = 2; }
      if (!star && !F.done) { if ((F.w -= dt) > 0) return false; starAt(...F.starUp); }
      if (F.done) return true; if (!star.taken) return false; if (!F.z8) { F.z8 = 1; run(quiet, 'z8', () => { fadeTo(1, 1); }, 1.2, () => { noStar(); F.done = 1; }); } return F.done;
    }, marker: () => star && !star.taken ? { x: star.x, y: star.y + 2.6, z: star.z } : F.boss && !F.boss.dead && dist(T4.x, T4.z) > 20 ? { x: T4.x, y: T4.y + 9, z: T4.z } : null, left: () => star ? dist(T4.x, T4.z) : null,
  },
  { // 13 finale na trgu
    at: () => put(6.6, 15.6, -2.75, 0),
    enter() {
      clearMobs(); clearShots(); placeNpcs(false); S[13].at(); G.tree = 0; G.pow = 1; G.day = .93; heal(); fk = 1; fade(1); fadeTo(0, 1.4); const m = flyStar(), p = V(6.05, 1.12, 14.95), sm = t => t * t * (3 - 2 * t); m.position.copy(p); m.scale.setScalar(.1);
      cine([[0, 3.6, 1.5, 11.9, 6.9, 1.2, 15.6, 38], [3.4, 4.0, 1.4, 11.7, 6.9, 1.3, 15.6, 40]], [1.6, () => {
        fx('x_star', .8); setShot([[0, 3.7, 1.46, 11.8, 6.9, 1.24, 15.6, 39], [2.6, 12.5, 2.0, 23, 2, 12, 5, 58], [6, 15, 2.4, 28.5, 0, 27, 0, 66], [9, 17, 3.6, 30, 0, 26, 0, 66]]);
        tween(5.2, k => { const u = sm(k), a = Math.atan2(p.x, p.z) + u * 7.5, r = lerp(15.9, 0, u ** .8); m.position.set(Math.sin(a) * r, lerp(p.y, 47, u ** 1.35), Math.cos(a) * r); m.scale.setScalar(lerp(.1, .62, u)); m.rotation.y += .09; burst(m.position, '#ffd35c', 3, 1, 0); });
      }, 5.3, () => { fx('x_dawn'); burst(V(0, 47, 0), '#ffd35c', 200, 16, 2); tween(5.5, k => { G.tree = k; if (k > .5) m.visible = false; }); tell('br3'); setTimeoutG(4.2, () => { const c = shot.f(shot.t); setShot([[0, ...c], [5, 34, 13, 23, 0, 25, 0, 62], [12, 60, 27, 5, 0, 27, 0, 60], [22, 86, 42, -14, 0, 29, 2, 56]]); tween(13, k => { G.day = (.93 + .37 * k) % 1; }); }); }, 5, quiet, .6, 'b16', () => title(true), 5.5, () => { fadeTo(1, .9); }, 1.1],
      () => { G.scene.remove(m); title(false); G.tree = 1; G.day = .3; fk = 1; fade(1); fadeTo(0, 1.2); freeRoam(); G.save?.(); }, 0);
    }, tick: () => false,
  },
];
const setTimeoutG = (s, f) => { let on = 0; tween(s, k => { if (k >= 1 && !on) { on = 1; f(); } }); };
const near = (l, max = 1e9) => { const e = (l || []).filter(e => !e.dead && dist(e.pos.x, e.pos.z) < max).sort((a, b) => dist(a.pos.x, a.pos.z) - dist(b.pos.x, b.pos.z))[0]; return e ? { x: e.pos.x, y: e.pos.y + e.h + .7, z: e.pos.z } : null; };
// avto, ki ga je igralec izgubil, se vrne k Timu, ko nihče ne gleda
function fetchCar() { const c = car(), s = spot('car'); if (c !== P.car && P.pos.x < GX - 2 && Math.hypot(c.pos.x - s.x, c.pos.z - s.z) > 30 && dist(c.pos.x, c.pos.z) > 45) spotCar(); }
function flyStar() { const k = new Kit(); for (let i = 0; i < 5; i++) k.cone(.55, 2.6, '#ffd35c', { p: [Math.sin(i * 1.2566) * 1.2, Math.cos(i * 1.2566) * 1.2, 0], r: [0, 0, -i * 1.2566], glow: 3, seg: 4 }); const m = k.build(false); G.scene.add(m); return m; }

/* ---------- potek ---------- */
function enter(i, re) { story.i = i; story.t = 0; goalBest = 1e9; idle = 0; seq = null; tw = []; S[i].enter(re); }
function next() { const b = F.boss, c = F.car; F = { boss: b, car: c }; enter(story.i + 1, false); G.save?.(); }
export function beginStory(i = 0) {
  i = clamp(i | 0, 0, N - 1); hush(); if (P.car) { P.car.driver = null; P.car = null; } for (const e of [...G.enemies]) removeEnemy(e); clearShots(); noStar(); F = {}; cool = {}; tw = []; seq = null; shot = null; blend = 0; deadT = 0; G.cine = null; bars(false); title(false); fk = fTo = 0; fade(0);
  Object.assign(G, { story: true, tree: i ? 0 : 1, pow: 1, holdDay: true, day: .93 }); gate(i > 5); light(i > 10 ? 1 : 0); gold(false); placeNpcs(true); if (i > 1) G.items.snezinkomet = true; if (i > 8) G.items.glider = true; if (i < 6) spotCar();
  S[i].at(); heal(); G.camSnap = 1; enter(i, i > 3 && i < 8);
}
// glasba sledi stanju (deluje tudi po preskoku kadra); med spremembami jo lahko menja DJ
let want = 0;
function music() {
  const i = story.i, b = F.boss, w = !G.story ? 0 : i === 13 ? (G.tree > 0 ? 4 : 2) : (i === 7 || i === 12) && b && !b.dead && (b.agro || F.roar) ? 3 : i < 4 ? 0 : i < 10 ? 1 : 2;
  if (w !== want) setTrack(want = w);
}
export function freeRoam() { hush(); Object.assign(G, { story: false, holdDay: false, cine: null, pow: 1, tree: 1 }); story.marker = null; story.i = N; hint(hk = null); bars(false); noStar(); gate(true); light(1); gold(true); placeNpcs(false); if (P.pos.y < H(P.pos.x, P.pos.z)) P.pos.y = H(P.pos.x, P.pos.z) + .2; }
export function restage() {
  if (!G.story) return false; for (const e of [...G.enemies]) if (!(e.s.boss && F.starUp)) removeEnemy(e); clearShots(); const k = F; F = { car: k.car, starUp: k.starUp, tries: (k.tries || 0) + 1 }; G.inv.hrana = Math.max(2, G.inv.hrana); star = null; seq = null; S[story.i].at(); heal(); P.inv = 2.5; G.state = 'play'; G.camSnap = 1; enter(story.i, true); return true;
}

/* ---------- namigi, pomoč po radiu ---------- */
const HINTS = [
  ['f', () => P.hp < 40 && G.inv.hrana > 0, () => P.ate > 0], ['w', () => story.i === 1 && story.t > 1, () => F.p0 && story.i === 1 && P.pos.distanceTo(F.p0) > 4],
  ['lmb', () => story.i === 2, () => story.i > 1 && P.cd > 0], ['3', () => G.items.snezinkomet && story.i < 3 && (story.i > 1 || !!F.met), () => P.weapon === 2],
  ['rmb', () => story.i === 3, () => story.i > 2 && !!P.web], ['e', () => story.i === 4 && dist(car().pos.x, car().pos.z) < 7, () => !!P.car], ['shift', () => story.i === 5 && P.car, () => !!P.car?.boost],
  ['space', () => story.i === 9 && !P.glide && P.pos.y > 14, () => P.glide],
];
function hints() { let k = null; for (const [n, show, done] of HINTS) { if (story.did[n]) continue; if (done()) { story.did[n] = 1; continue; } if (!k && !G.cine && G.state === 'play' && show()) k = n; } if (k !== hk) hint(hk = k); }
function radio(dt) {
  const s = S[story.i]; if (G.cine || G.state !== 'play') { idle = 0; return; }
  if (P.hp < maxHp() * .3 && G.inv.hrana > 0 && quiet() && every('k4', 60)) tell('k4'); if (P.warm < 25 && P.coldRate > 0 && quiet() && every('k2', 60)) tell('k2');
  if (!s.left || F.met || star?.taken) { idle = 0; return; } const l = s.left(); if (l === null) { idle = 0; return; } if (l < goalBest - 2) { goalBest = l; idle = 0; } else if (!G.fight) idle += dt;
  if (s.path && l > goalBest + 45 && quiet() && every('k5', 45)) { tell('k5'); goalBest = l; idle = 0; } else if (idle > 25 && quiet() && every('k1', 50)) { idle = 0; tell('k1'); }
}

export function updateStory(dt) {
  tickFade(dt); if (!G.story) { if (Q.length || cur) speakQ(dt); return; } story.t += dt;
  if (G.state === 'dead') {
    if (!deadT) { hush(); seq = null; story.marker = null; hint(hk = null); tell('k3'); } deadT += dt; speakQ(dt); if (deadT > 1.3 && fTo < 1) fadeTo(1, .9); if (deadT > 2.7) { deadT = 0; restage(); fadeTo(0, .9); } return;
  }
  tickTw(dt); tickSeq(dt); speakQ(dt); music(); if (!G.story) return; const s = S[story.i]; if (!G.cine) { const i = story.i; if (s.tick(dt) && story.i === i) next(); }
  story.marker = G.cine || !G.story ? null : S[story.i].marker?.() || null; hints(); radio(dt);
}
