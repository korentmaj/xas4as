import { THREE, G, V, H, clamp, damp, angDiff, moveBody, raycast, floorAt, burst, rr, pick, CITY } from './core.js';
import { makeMonster, animMonster, hydraPose } from './models.js';
import { sfx } from './audio.js';
import { toast, num, ev } from './ui.js';
import { P, hurt } from './player.js';
import { giveCard } from './items.js';

export const TYPES = {
  kerber: { n: 'Cerberus', hp: 65, sp: 10.5, dmg: 11, r: .6, h: 1.4, reach: 1.9, wind: .35, cd: 1.1, ihor: 1 },
  minotaver: { n: 'Minotaur', hp: 150, sp: 5.4, dmg: 22, r: .75, h: 2.6, reach: 2.8, wind: .55, cd: 1.7, ihor: 3 },
  harpija: { n: 'Harpy', hp: 48, sp: 9, dmg: 10, r: .6, h: 1.7, fly: 1, wind: .5, cd: 3, ihor: 2 },
  meduza: { n: 'Medusa', hp: 100, sp: 4.2, dmg: 14, r: .5, h: 1.8, reach: 2.2, wind: .5, cd: 1.8, ihor: 3 },
  kiklop: { n: 'Cyclops', hp: 420, sp: 3.6, dmg: 30, r: 1.4, h: 5.2, reach: 5, wind: .9, cd: 2.6, ihor: 8 },
  hidra: { n: 'HYDRA, product no. 1', hp: 1100, sp: 0, dmg: 20, r: 3.4, h: 6, wind: .6, cd: 1.5, ihor: 25 },
};
const pools = {}, tmp = V(), cocoonG = new THREE.IcosahedronGeometry(1, 1), cocoonM = new THREE.MeshBasicMaterial({ color: '#dff2ff', wireframe: true, transparent: true, opacity: .75 }), beamM = new THREE.MeshBasicMaterial({ color: new THREE.Color(.35, .6, .08), transparent: true, opacity: .13, side: THREE.DoubleSide, depthWrite: false });
// o: posebne vrednosti za zgodbo (hp, dmg, boss, keep = razdalja, pri kateri se vrne k igralcu)
export function spawnEnemy(type, x, y, z, home, o) {
  const s = o ? { ...TYPES[type], ...o } : TYPES[type], rig = (pools[type] ||= []).pop() || makeMonster(type), e = { type, s, pos: V(x, y, z), vel: V(), r: s.r, h: s.h, hp: s.hp, max: s.hp, yaw: rr(0, 6), st: 'idle', t: 0, cd: rr(.5, 1.5), web: 0, rig, home, stun: 0, flash: 0, grounded: true, wt: 0, wx: 0, wz: 0 };
  G.scene.add(rig.root); rig.root.visible = true; rig.root.rotation.set(0, 0, 0); rig.dis.value = rig.fl.value = 0; rig.done = 0; rig.tq2 = null; if (rig.an) rig.an.play('idle', { fade: 0, t: rr(0, 2) }); if (rig.necks) for (const n of rig.necks) { n.dead = n.st = 0; n.h.visible = true; n.t.W.uCut.value = 1.1; }
  e.cocoon = () => { if (!e.cc) { e.cc = new THREE.Mesh(cocoonG, cocoonM); G.scene.add(e.cc); } }; G.enemies.push(e); return e;
}
export function removeEnemy(e) { const i = G.enemies.indexOf(e); if (i >= 0) G.enemies.splice(i, 1); setFlash(e, false); if (e.dead) dying.push(e); else { G.scene.remove(e.rig.root); pools[e.type].push(e.rig); } if (e.cc) G.scene.remove(e.cc); if (e.beam) G.scene.remove(e.beam); }
// ugasne brez nagrade (konec odseka zgodbe)
export function vanish(e) { if (e.dead) return; e.dead = true; removeEnemy(e); }
export function clearShots() { for (const s of G.shots) G.scene.remove(s.m); G.shots.length = 0; }
// pošast, ki jo zgodba potrebuje, se vrne blizu igralca
function comeBack(e) { e.lost = 0; for (let i = 0; i < 24; i++) { const a = rr(0, 6.283), r = rr(17, 25), x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r, y = H(x, z); if (floorAt(x, z, y + 200, 1) > y + .6 || i < 16 && Math.abs(angDiff(P.yaw, a)) < 1.2) continue; e.pos.set(x, y + (e.s.fly ? 9 : .1), z); e.vel.set(0, 0, 0); e.st = 'idle'; e.cd = 1; e.web = 0; e.agro = true; return; } }
const dying = [], setFlash = (e, on) => { e.rig.fl.value = on ? .4 : 0; };
// padla pošast se sesede in razžari v pepel
function updateDying(dt) { for (let i = dying.length - 1; i >= 0; i--) { const e = dying[i], R = e.rig, D = R.giant ? .7 : R.hydra ? .2 : .3; e.dt = (e.dt || 0) + dt; if (R.fl.value) R.fl.value = Math.max(0, .4 - e.dt * 3); animMonster(R, dt, e, 0); if (R.quad) R.root.rotation.z = damp(R.root.rotation.z, 1.4, 7, dt); if (e.s.fly) { e.vy = (e.vy || 0) - 14 * dt; R.root.position.y = Math.max(floorAt(R.root.position.x, R.root.position.z, R.root.position.y + 1, .2), R.root.position.y + e.vy * dt); } const k = clamp((e.dt - D) / 1.2, 0, 1); R.dis.value = k; if (k > 0 && k < .9 && Math.random() < .7) burst(V(R.root.position.x + rr(-1, 1) * e.r, R.root.position.y + Math.random() * e.h, R.root.position.z + rr(-1, 1) * e.r), Math.random() < .5 ? '#ffc23d' : '#ff5a2b', 2, 1.2, 2.5); if (k >= 1) { G.scene.remove(R.root); R.dis.value = 0; pools[e.type].push(R); dying.splice(i, 1); } } }
export function hurtEnemy(e, d, kx = 0, kz = 0) {
  if (e.dead) return; if (e.web > 0) d *= 1.35; e.hp -= d; e.flash = .09; setFlash(e, true); e.agro = true; const p = V(e.pos.x, e.pos.y + e.h * .7, e.pos.z); num(p, Math.round(d), '#ffe08a'); burst(p, '#ffc23d', 14, 5); sfx('hit'); if (e.type !== 'hidra') { const k = e.type === 'kiklop' ? .15 : 1; e.vel.x += kx * k; e.vel.z += kz * k; if (d > 40) e.stun = .35 * k; }
  if (e.rig.necks) { const alive = Math.ceil(e.hp / e.max * 5); e.rig.necks.forEach((n, i) => { if (i >= alive && !n.dead) { n.dead = 1; n.h.visible = false; n.t.W.uCut.value = .46; burst(n.h.position.clone().add(e.pos), '#1effa8', 80, 9, 4); sfx('roar'); P.shake = .8; if (e.s.boss) P.hp = Math.min(100 + (G.mod.hp || 0), P.hp + 14); } }); }
  if (e.hp <= 0) kill(e);
}
function kill(e) {
  e.dead = true; const p = V(e.pos.x, e.pos.y + e.h / 2, e.pos.z); burst(p, '#ffc23d', 70, 8, 4); burst(p, '#ff2b4e', 30, 6, 3); sfx('boom', .5); G.inv.ihor += e.s.ihor; num(p, `+${e.s.ihor} ichor`, '#ffc23d'); G.kills = (G.kills || 0) + 1; ev('kill'); if (Math.random() < .3) { G.inv.hrana++; num(p.clone().setY(p.y + .5), '+1 food', '#fff'); }
  if (e.type === 'kiklop' || e.type === 'hidra') { giveCard(e.type === 'hidra' ? 3 : 2); if (e.type === 'hidra') { giveCard(3); ev('hidra'); toast('The Hydra is down. OLYMPUS Inc. warranty has expired.', 'good'); } if (e.home) e.home.cool = 600; } else if (Math.random() < .3) giveCard(); removeEnemy(e);
}

/* ---- izstrelki ---- */
const sg = new THREE.IcosahedronGeometry(1, 1), mats = {}; const KIND = { bolt: ['#33d6ff', .13, 0], bomb: ['#ff2b4e', .17, 18], scream: ['#ff5ad0', .28, 0], rock: ['#ff8a1e', .5, 14], acid: ['#1effa8', .34, 5] };
export function shoot(p, v, kind, dmg, mine) { const k = KIND[kind], m = new THREE.Mesh(sg, mats[kind] ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(k[0]).multiplyScalar(2.4) })); m.scale.setScalar(k[1]); if (kind === 'bolt') { m.scale.z = .8; m.lookAt(v); } m.position.copy(p); G.scene.add(m); G.shots.push({ m, v: v.clone(), kind, dmg, mine, life: 4, g: k[2], r: k[1] }); }
export function boom(p, r, dmg) { burst(p, '#ffc23d', 110, 12, 5); burst(p, '#ff2b4e', 60, 9, 5); sfx('boom'); P.shake = Math.max(P.shake, clamp(1 - p.distanceTo(P.pos) / 30, 0, .8)); for (const e of [...G.enemies]) { const d = Math.hypot(e.pos.x - p.x, e.pos.y + e.h / 2 - p.y, e.pos.z - p.z) - e.r; if (d < r) hurtEnemy(e, dmg * (1 - Math.max(0, d) / r * .6), (e.pos.x - p.x) * 3, (e.pos.z - p.z) * 3); } }
export function updateShots(dt) {
  for (let i = G.shots.length - 1; i >= 0; i--) {
    const s = G.shots[i]; s.v.y -= s.g * dt; const l = s.v.length() * dt; let end = (s.life -= dt) <= 0; const p = s.m.position, d = tmp.copy(s.v).normalize().clone();
    if (!s.mine) { const c = V(P.pos.x, P.pos.y + .9, P.pos.z); if (c.distanceTo(p) < s.r + .75 + l * .5) { hurt(s.dmg, p); end = true; } }
    else for (const e of G.enemies) { const c = V(e.pos.x - p.x, e.pos.y + e.h * .5 - p.y, e.pos.z - p.z), t = clamp(c.dot(d), 0, l), hd = Math.hypot(c.x - d.x * t, c.z - d.z * t); if (hd < e.r + .3 && Math.abs(c.y - d.y * t) < e.h * .5 + .3) { if (s.kind !== 'bomb') hurtEnemy(e, s.dmg * (e.s.bolt || 1), d.x * 3, d.z * 3); end = true; break; } }
    if (!end) { const h = raycast(p, d, l + .05); if (h) { end = true; p.copy(h.point); } else p.addScaledVector(s.v, dt); }
    if (s.kind === 'bomb' && Math.random() < .6) burst(p, '#ffd35c', 1, .5, 0);
    if (end) { if (s.kind === 'bomb') boom(p.clone(), 6.5, s.dmg); else burst(p, KIND[s.kind][0], s.kind === 'rock' ? 40 : 12, 4); G.scene.remove(s.m); G.shots.splice(i, 1); }
  }
}

/* ---- pojavljanje ---- */
let spT = 4;
function spawner(dt) {
  if (G.story) return; if ((spT -= dt) > 0) return; spT = 2.5; const p = P.pos; const city = Math.max(Math.abs(p.x), Math.abs(p.z)) < CITY;
  for (const t of G.temples) { t.cool = Math.max(0, (t.cool || 0) - 2.5); const d = Math.hypot(t.x - p.x, t.z - p.z), up = G.enemies.some(e => e.home === t); if (d < 110 && !up && !t.cool) { if (t.boss) spawnEnemy('hidra', t.x, t.y + .1, t.z, t); else { spawnEnemy('kiklop', t.x + 15, t.y + 1, t.z + 15, t); } } }
  const n = G.enemies.filter(e => !e.home).length, cap = city ? 1 + Math.round(G.night * 3) : 4 + Math.round(G.night * 4); if (n >= cap || G.t < 45 && city) return;
  const a = rr(0, 6.283), r = rr(42, 75), x = clamp(p.x + Math.cos(a) * r, -480, 480), z = clamp(p.z + Math.sin(a) * r, -480, 480); if (Math.hypot(x, z) < 34) return; const y = H(x, z), out = Math.max(Math.abs(x), Math.abs(z)) > CITY; if (floorAt(x, z, y + 200, 1) > y + .6) return; if (G.builds.some(b => Math.hypot(b.x - x, b.z - z) < 14)) return;
  const type = out ? pick(['kerber', 'kerber', 'minotaver', 'meduza', 'harpija']) : pick(['kerber', 'harpija', 'harpija', 'minotaver']); const c = type === 'kerber' ? 2 : 1; for (let i = 0; i < c; i++) spawnEnemy(type, x + i * 2, y + (type === 'harpija' ? 9 : 0), z + i);
}

export function updateEnemies(dt) {
  spawner(dt); updateDying(dt); let mus = false; const alive = G.state === 'play' && !G.cine;
  for (const e of [...G.enemies]) {
    const s = e.s, dx = P.pos.x - e.pos.x, dz = P.pos.z - e.pos.z, dy = P.pos.y - e.pos.y, d = Math.hypot(dx, dz), v = e.vel, R = e.rig;
    if (e.home && s.boss) { if (d > 190) { R.root.visible = false; continue; } R.root.visible = true; if (e.type !== 'hidra' && (Math.abs(e.pos.y - e.home.y) > 9 || Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > 50)) { e.pos.set(e.home.x + 14, H(e.home.x + 14, e.home.z - 14) + .1, e.home.z - 14); v.set(0, 0, 0); } }
    else if (s.keep) { e.lost = d > 15 && alive ? (e.lost || 0) + dt : 0; if (d > s.keep || e.lost > 14 || e.pos.y < H(e.pos.x, e.pos.z) - 3) { comeBack(e); continue; } }
    else if (d > (e.home ? 190 : 150)) { removeEnemy(e); continue; }
    if (e.flash > 0 && (e.flash -= dt) <= 0) setFlash(e, false);
    if (e.cc) { e.cc.visible = e.web > 0; e.cc.position.set(e.pos.x, e.pos.y + e.h / 2, e.pos.z); e.cc.scale.set(e.r * 1.5, e.h * .6, e.r * 1.5); }
    e.atkT = (e.atkT || 0) - dt; e.cd -= dt; e.stun -= dt; const see = alive && d < (s.see || (e.home ? 34 : 30)) && Math.abs(dy) < 26; if (see && !e.agro) { e.agro = true; sfx(e.type === 'harpija' ? 'scream' : 'roar', .35); } if (d > 60) e.agro = false; if (!alive) e.agro = false;
    let mv = 0; const face = (k = 6) => { e.yaw += angDiff(e.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-k * dt)); };
    if (e.web > 0) { e.web -= dt; v.x *= Math.exp(-4 * dt); v.z *= Math.exp(-4 * dt); v.y -= 24 * dt; moveBody(e, dt); }
    else if (e.type === 'hidra') { hydra(e, dt, d, dx, dz); }
    else if (s.fly) {
      const ty = e.agro ? P.pos.y + 6.5 + Math.sin(G.t * 1.6 + e.wx) * 1.6 : floorAt(e.pos.x, e.pos.z, 300, .2) + 9; const dist = e.agro ? (e.st === 'dive' ? 0 : 11) : 0; let tx = dx, tz = dz; if (!e.agro) { if ((e.wt -= dt) < 0) { e.wt = rr(2, 5); e.wx = rr(-1, 1); e.wz = rr(-1, 1); } tx = e.wx; tz = e.wz; } else face();
      if (e.st === 'dive') { e.t -= dt; tmp.set(dx, dy + 1, dz).normalize().multiplyScalar(19); v.lerp(tmp, 1 - Math.exp(-4 * dt)); if (Math.hypot(dx, dy + .5, dz) < 1.9) { hurt(s.dmg + 4, e.pos); e.st = 'idle'; e.cd = s.cd; v.y = 12; } if (e.t < 0) { e.st = 'idle'; e.cd = s.cd; } }
      else { const l = Math.hypot(tx, tz) || 1, dir = e.agro ? clamp((l - dist) / 4, -1, 1) : .4; const sx = -tz / l * .6 * (e.agro ? 1 : 0), sz = tx / l * .6 * (e.agro ? 1 : 0); v.x = damp(v.x, (tx / l * dir + sx) * s.sp, 2.5, dt); v.z = damp(v.z, (tz / l * dir + sz) * s.sp, 2.5, dt); v.y = damp(v.y, clamp((ty - e.pos.y) * 1.5, -8, 8), 3, dt); if (!e.agro) e.yaw = Math.atan2(v.x, v.z); if (e.agro && e.cd < 0 && d < 24) { if (Math.random() < .5) { e.st = 'dive'; e.t = 1.7; sfx('scream', .8); } else { e.cd = s.cd; sfx('scream'); for (const o of [-.12, 0, .12]) { const a = Math.atan2(dx, dz) + o, q = V(e.pos.x, e.pos.y + 1, e.pos.z), l3 = Math.hypot(d, dy - .2); shoot(q, V(Math.sin(a) * d / l3, (dy - .1) / l3, Math.cos(a) * d / l3).multiplyScalar(19), 'scream', s.dmg, false); } } } }
      moveBody(e, dt);
    } else {
      if (e.st === 'wind') { e.t -= dt; if (e.type !== 'kiklop' || e.t > .4) face(3); if (e.t <= 0) { if (e.type === 'minotaver' && e.far) { e.st = 'charge'; e.t = 1; e.cx = dx / (d || 1); e.cz = dz / (d || 1); sfx('roar', .7); } else if (e.type === 'kiklop' && e.far) { const q = V(e.pos.x, e.pos.y + 4.4, e.pos.z), T = clamp(d / 22, .5, 1.6); shoot(q, V(dx / T, (dy + .8 - 4.4 + 7 * T * T) / T, dz / T), 'rock', s.rock || 24, false); e.st = 'idle'; e.cd = s.cd; } else { e.atkT = .45; if (e.type === 'kiklop') { G.trail?.(e.pos.x + Math.sin(e.yaw) * 2.6, e.pos.z + Math.cos(e.yaw) * 2.6, 1.6); burst(V(e.pos.x + dx * .5, e.pos.y + .3, e.pos.z + dz * .5), '#ffb06b', 60, 9, 3); sfx('boom', .6); P.shake = Math.max(P.shake, .5); } if (d - e.r < s.reach + .5 && Math.abs(dy) < e.h * .7 + 1 && (e.type !== 'kiklop' || (Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz) / (d || 1) > -.1)) hurt(s.dmg, e.pos); else sfx('swish', .5); e.st = 'idle'; e.cd = s.cd; if (s.rest) e.stun = s.rest; } } }
      else if (e.st === 'charge') { e.t -= dt; v.x = e.cx * 19; v.z = e.cz * 19; mv = 19; e.yaw = Math.atan2(e.cx, e.cz); if (Math.random() < .5) burst(e.pos, '#e6f0ff', 3, 3, 1); if (d < 2 && Math.abs(dy) < 2) { hurt(s.dmg + 8, e.pos); e.st = 'idle'; e.cd = s.cd; } if (e.t < 0) { e.st = 'idle'; e.cd = s.cd; } if (e.wall) { e.st = 'idle'; e.stun = 1.6; e.cd = 2; burst(e.pos, '#ffe08a', 30, 5); sfx('hit'); } }
      else if (e.stun <= 0) {
        let tx = 0, tz = 0, sp = s.sp;
        if (e.agro) { face(); mus = true; if (d - e.r > s.reach * .8) { tx = dx / d; tz = dz / d; } if (e.cd < 0) { if (d - e.r < s.reach && Math.abs(dy) < e.h) { e.st = 'wind'; e.t = s.wind; e.far = false; } else if ((e.type === 'minotaver' && d > 7 && d < 20 && Math.abs(dy) < 3) || (e.type === 'kiklop' && d > 9 && d < 34)) { e.st = 'wind'; e.t = s.wind; e.far = true; sfx('roar', .6); } } if (e.home && Math.hypot(e.pos.x - e.home.x, e.pos.z - e.home.z) > 42) { const hx = e.home.x - e.pos.x, hz = e.home.z - e.pos.z, l = Math.hypot(hx, hz), k = s.boss ? 1 : 0; tx = hx / l * k; tz = hz / l * k; } }
        else { if ((e.wt -= dt) < 0) { e.wt = rr(2, 6); const a = rr(0, 6.28), g = Math.random() < .4 ? 0 : 1; e.wx = Math.sin(a) * g; e.wz = Math.cos(a) * g; if (e.home) { const hx = e.home.x - e.pos.x, hz = e.home.z - e.pos.z, l = Math.hypot(hx, hz); if (l > 22) { e.wx = hx / l; e.wz = hz / l; } } } tx = e.wx; tz = e.wz; sp *= .3; if (tx || tz) e.yaw += angDiff(e.yaw, Math.atan2(tx, tz)) * (1 - Math.exp(-4 * dt)); }
        // ne tlačijo se eden v drugega; oviro obidejo
        for (const o of G.enemies) if (o !== e) { const ox = e.pos.x - o.pos.x, oz = e.pos.z - o.pos.z, l = Math.hypot(ox, oz); if (l < e.r + o.r + .5 && l > .01) { tx += ox / l * .7; tz += oz / l * .7; } }
        if (e.wall && e.agro) { if (e.wall.x) { tz += (e.side ||= Math.random() < .5 ? 1 : -1) * 1.1; } else tx += (e.side ||= Math.random() < .5 ? 1 : -1) * 1.1; if (e.grounded && e.type === 'kerber') v.y = 11; } else if (Math.random() < dt * .3) e.side = 0;
        const k = 1 - Math.exp(-7 * dt); v.x += (tx * sp - v.x) * k; v.z += (tz * sp - v.z) * k; mv = Math.hypot(v.x, v.z);
      } else { v.x *= Math.exp(-5 * dt); v.z *= Math.exp(-5 * dt); }
      v.y -= 25 * dt; moveBody(e, dt);
      if (e.type === 'meduza') gaze(e, d, dx, dz, dt, see);
    }
    // animacija
    R.root.position.copy(e.pos); R.root.rotation.y = e.yaw; 
    if (e.web > 0) R.root.rotation.z = Math.sin(G.t * 22) * .05; else R.root.rotation.z = 0; if (R.quad) R.root.rotation.order = 'YXZ'; animMonster(R, e.web > 0 ? dt * .15 : dt, e, mv);
    // sledi v snegu, težki koraki
    if (e.grounded && !s.fly && mv > .3 && (e.tr = (e.tr || 0) + mv * dt) > (e.type === 'kiklop' ? 2.1 : R.giant ? 1.1 : R.quad ? .55 : .3)) { e.tr = 0; e.ft = -(e.ft || 1); const w = R.giant ? e.r * .55 : R.quad ? .14 : 0; G.trail?.(e.pos.x + Math.cos(e.yaw) * w * e.ft, e.pos.z - Math.sin(e.yaw) * w * e.ft, e.type === 'kiklop' ? .55 : R.giant ? .3 : R.quad ? .12 : .24); if (e.type === 'kiklop' && d < 24) { P.shake = Math.max(P.shake, .16 * (1 - d / 24)); sfx('hit', .3 * (1 - d / 24)); } }
  }
  G.fight = mus;
}
function gaze(e, d, dx, dz, dt, see) {
  if (!e.beam) { const g = new THREE.ConeGeometry(4.5, 17, 18, 1, true); g.translate(0, -8.5, 0); g.rotateX(-Math.PI / 2); e.beam = new THREE.Mesh(g, beamM); G.scene.add(e.beam); }
  const on = e.agro && see && d < 17 && Math.sin(G.t * .9 + e.max) > -.2; e.beam.visible = on; if (!on) return; e.beam.position.set(e.pos.x, e.pos.y + 1.6, e.pos.z); e.beam.rotation.set(0, e.yaw, 0);
  const l = d || 1, back = Math.sin(P.yaw) * -dx / l + Math.cos(P.yaw) * -dz / l, inb = (Math.sin(e.yaw) * dx + Math.cos(e.yaw) * dz) / l; if (inb > .95 && back > .55 && P.frozen <= 0 && !P.car) { P.stone += dt * .75; }
}
function hydra(e, dt, d, dx, dz) {
  if (e.agro) e.yaw = 0; const alive = e.rig.necks.filter(n => !n.dead);
  e.rig.necks.forEach((n, i) => { const a = (i / 5) * 6.283 + Math.sin(G.t * .5) * .2, bx = Math.sin(a) * 1.7, bz = Math.cos(a) * 1.7, w = Math.sin(G.t * 1.4 + i * 1.7), l = d || 1, ax = e.agro ? dx / l : Math.sin(a), az = e.agro ? dz / l : Math.cos(a), st = n.st || 0; n.st = Math.max(0, st - dt * (e.s.boss ? 1.1 : 1.6)); const rch = 2.6 + Math.sin(st * Math.PI) * 4.5;
    hydraPose(e.rig, i, (m, u) => { m.set(bx * (1 - u * .2) * 1 + ax * u * u * rch + Math.cos(a) * w * u * 1.3 + bx * u * .9, 1.4 + Math.sin(u * 1.9) * 5.2 - Math.sin(st * Math.PI) * u * 3.4, bz * (1 - u * .2) + az * u * u * rch - Math.sin(a) * w * u * 1.3 + bz * u * .9); }); const h = n.seg8; n.h.position.copy(h).add(tmp.set(ax * .1, .05, az * .1)); n.h.lookAt(tmp.set(e.agro ? P.pos.x : e.pos.x + ax * 20, e.agro ? P.pos.y + 1 : e.pos.y + 4, e.agro ? P.pos.z : e.pos.z + az * 20));
    if (!n.dead && st > .3 && st < .62 && !n.bit) { n.bit = 1; if (V(h.x + e.pos.x - P.pos.x, h.y + e.pos.y - P.pos.y - 1, h.z + e.pos.z - P.pos.z).length() < 3) hurt(e.s.dmg, e.pos); } });
  if (e.agro && e.cd < 0 && alive.length) { e.cd = e.s.boss ? .8 + alive.length * .17 : .55 + alive.length * .16; const n = pick(alive); if (d < 10.5) { n.st = 1; n.bit = 0; sfx('roar', .5); } else if (d < 45) { const q = n.h.position.clone().add(e.pos), T = clamp(d / 24, .45, 1.6), ld = T * (e.s.boss ? rr(.35, 1.05) : .5), t = V(P.pos.x + P.vel.x * ld, P.pos.y + 1, P.pos.z + P.vel.z * ld).sub(q); shoot(q, V(t.x / T, t.y / T + 2.5 * T, t.z / T), 'acid', e.s.acid || 13, false); sfx('shoot', .6); } }
}
