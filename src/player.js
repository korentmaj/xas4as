import { THREE, G, V, H, clamp, damp, lerp, angDiff, moveBody, raycast, floorAt, burst, rr, pick, } from './core.js';
import { makeRig, animRig, bladeKit, weaponKit, membrane, fpArm, bake } from './models.js';
import { sfx } from './audio.js';
import { ui, toast, num, ev } from './ui.js';
import { hurtEnemy, shoot, boom } from './enemies.js';
import { giveCard, RES } from './items.js';

export const P = { pos: V(-7, .1, 13), vel: V(), r: .36, h: 1.65, yaw: 2.65, pitch: .12, face: -.5, grounded: true, hp: 100, warm: 100, food: 90, en: 100, weapon: 0, third: true, car: null, web: null, zip: null, glide: false, climb: false, stone: 0, frozen: 0, cd: 0, inv: 0, shake: 0, look: { sp: 'lisica', fur: null, jacket: '#a5162f', neon: '#1effa8', hat: 'bozicna' } };
export const WEAPONS = [{ id: 'rezila', n: 'Paw blades', dmg: 26, cd: .34, range: 3.3 }, { id: 'lizika', n: 'Candy club', dmg: 55, cd: .72, range: 4, knock: 13 }, { id: 'snezinkomet', n: 'Flakegun', dmg: 21, cd: .19 }, { id: 'bunkice', n: 'Bauble bombs', dmg: 90, cd: .8 }];
const keys = G.keys = {}, look = V(), eye = V(), tmp = V(); let rig, view, webMesh, webMesh2, bladeS = 0, fov = 70, glideT = 0, gs = 0, cam = V(), hidden = 0;
G.P = P;
export const has = i => i === 0 || (i === 3 ? G.items.bunkice > 0 : G.items[WEAPONS[i].id]);

export function rebuildPlayer() {
  const o = P.look; if (rig) G.scene.remove(rig.root); if (view) G.camera.remove(view.g);
  rig = P.rig = makeRig({ ...o }); G.scene.add(rig.root); rig.mem = membrane(o.neon); rig.mem.visible = false; rig.torso.add(rig.mem);
  rig.blades = [rig.foreR, rig.foreL].map(f => { const b = bake(bladeKit(o.neon).build()); b.position.y = -.12; b.rotation.y = f === rig.foreR ? Math.PI / 2 : -Math.PI / 2; f.add(b); return b; });
  rig.wp = WEAPONS.map((w, i) => { if (!i) return null; const g = bake(weaponKit(w.id, o.neon).build()); if (i !== 1) g.rotation.x = Math.PI / 2; rig.handR.add(g); return g; });
  // pogled iz prve osebe
  const g = new THREE.Group(), fa = [1, -1].map(x => fpArm(rig, x)), arms = fa.map((f, i) => { const a = new THREE.Group(), q = f.g; a.add(q); g.add(a); a.q = q; return a; });
  const blades = fa.map((f, i) => { const b = bladeKit(o.neon).build(false); b.position.y = -.12; b.rotation.y = i ? Math.PI / 2 : -Math.PI / 2; f.fore.add(b); return b; });
  const wp = WEAPONS.map((w, i) => { if (!i) return null; const m = weaponKit(w.id, o.neon).build(false); if (i !== 1) m.rotation.x = Math.PI / 2; if (i === 3) m.scale.setScalar(.62); fa[1].hand.add(m); return m; });
  view = { g, arms, blades, wp }; G.camera.add(g);
  if (!webMesh) { const mk = () => { const c = new THREE.CylinderGeometry(.028, .028, 1, 5); c.translate(0, .5, 0); c.rotateX(Math.PI / 2); const m = new THREE.Mesh(c, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.9, 2.2) })); m.visible = false; m.frustumCulled = false; G.scene.add(m); return m; }; webMesh = mk(); webMesh2 = mk(); }
}
const line = (m, a, b) => { m.visible = true; m.position.copy(a); m.lookAt(b); m.scale.z = a.distanceTo(b); };
const mod = k => G.mod[k] || 0;
export const lookDir = () => look.set(Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch));
const chest = () => eye.set(P.pos.x, P.pos.y + 1.2, P.pos.z);
// začetek ciljanja: na žarku kamere, a pred likom
function aimFrom() { const d = lookDir(), o = G.camera.position.clone(); const t = Math.max(0, chest().sub(o).dot(d)); return o.addScaledVector(d, t); }
export function aimPoint(max = 80) { const o = aimFrom(), h = raycast(o, look, max); return h ? h.point : o.addScaledVector(look, max); }

function findWeb() {
  const r = 95 * (1 + mod('web')), h = raycast(aimFrom(), lookDir(), r, 'web', false); if (h && h.point.y > P.pos.y + 4) return h;
  let best = null, bs = 1e9; const c = chest().clone(), d = V();
  for (const p of [.5, .75, 1]) for (const y of [0, .25, -.25, .5, -.5, .85, -.85, 1.2, -1.2]) { d.set(Math.sin(P.yaw + y) * Math.cos(p), Math.sin(p), Math.cos(P.yaw + y) * Math.cos(p)); const q = raycast(c, d, r, 'web', false); if (q && q.point.y > P.pos.y + 6) { const s = Math.abs(y) + Math.abs(p - .75) * .5 + Math.abs(q.t - 38) / 60; if (s < bs) { bs = s; best = q; } } }
  return best;
}
export function startSwing(auto) {
  if (P.car || G.cine || P.frozen > 0) return; const h = findWeb(); if (!h) { if (auto) return; sfx('deny'); toast('No web anchor. Get closer to a building or a tree.', 'bad'); return; }
  // sidrišče je malo pred steno, da nihaš po ulici in ne po fasadi
  const a = h.point.clone().addScaledVector(h.normal.setY(0), 4.5); P.glide = false; P.zip = null; P.web = { a, v: h.point, len: chest().distanceTo(a) * .94 }; if (P.grounded) { P.vel.y = 9; P.grounded = false; tmp.copy(lookDir()).setY(0).normalize(); P.vel.addScaledVector(tmp, 6); } sfx('thwip'); burst(h.point, '#cfefff', 8, 2, 0); ev('swing');
}
export function endSwing(jump) { if (!P.web) return; P.web = null; webMesh.visible = false; const s = P.vel.length(); if (s < 46) P.vel.multiplyScalar(1.07); P.vel.y += jump ? 9 : 4; if (jump) sfx('swish', .6); }
const enemyInSight = (max, dot = .965) => { const o = aimFrom(); let b = null, bd = dot; for (const e of G.enemies) { if (e.dead) continue; tmp.set(e.pos.x, e.pos.y + e.h * .55, e.pos.z).sub(o); const l = tmp.length(); if (l > max) continue; const k = tmp.dot(look) / l; if (k > bd - Math.min(.05, .4 / l * .1)) { bd = k; b = e; } } return b; };
export function zipOrWeb() {
  if (P.car || G.cine || P.frozen > 0) return; const e = enemyInSight(40);
  if (e) { if (e.type === 'hidra' || (e.webCd || 0) > G.t) { sfx('deny'); return; } e.web = e.s.boss ? 1.8 : 4.5 * (1 + mod('web')); if (e.s.boss) e.webCd = G.t + 9; e.cocoon(); if (e.type !== 'kiklop') { tmp.copy(P.pos).sub(e.pos); const l = tmp.length(); e.vel.addScaledVector(tmp.normalize(), Math.min(22, l * 1.6)); e.vel.y += 4; } P.webFx = { e, t: .25 }; sfx('thwip'); ev('webenemy'); return; }
  const h = raycast(aimFrom(), lookDir(), 85 * (1 + mod('web')), 'web'); if (!h || h.t < 3) { sfx('deny'); return; }
  endSwing(); P.glide = false; P.zip = { a: h.point, t: 0 }; sfx('thwip');
}
export function jump() {
  if (P.frozen > 0 || G.cine) return; if (P.web) return endSwing(true);
  if (P.climb) { const w = P.climb; P.vel.set(w.x * 9, 11, w.z * 9); P.climb = null; sfx('swish', .5); return; }
  if (P.grounded) { P.vel.y = 10.5 * (1 + mod('jump')); P.grounded = false; sfx('swish', .4); return; }
  if (P.glide) { P.glide = false; return; }
  if (G.items.glider) { P.glide = true; gs = Math.max(9, Math.hypot(P.vel.x, P.vel.z)); glideT = 0; sfx('glide'); } else toast('Craft the squirrel glider to glide (Tab → Craft).');
}
export function hurt(d, from) {
  if (P.inv > 0 || G.state !== 'play' || G.cine) return; P.hp -= d; P.inv = .35; P.shake = Math.min(1, .3 + d / 40); sfx('hurt'); ui.flash(); if (from) { tmp.set(P.pos.x - from.x, 0, P.pos.z - from.z).normalize(); if (P.car) P.car.f *= .7; else { P.vel.addScaledVector(tmp, 6); P.vel.y += 3; } } if (P.hp <= 0) die();
}
export function die() {
  P.hp = 0; G.state = 'dead'; P.web = P.zip = null; P.glide = false; if (P.car) { P.car.driver = null; P.car = null; } webMesh.visible = false; sfx('die'); if (G.story) { G.rmb = false; return; } for (const k in G.inv) G.inv[k] = Math.floor(G.inv[k] * .75); ui.death();
}
export function respawn() {
  const t = [...G.tags].sort((a, b) => b.born - a.born)[0], s = t || G.tent || { x: -7, y: .1, z: 13 };
  P.pos.set(s.x, s.y + .3, s.z); P.vel.set(0, 0, 0); Object.assign(P, { hp: maxHp(), warm: 80, food: Math.max(50, P.food), en: 100, stone: 0, frozen: 0, inv: 3 }); G.state = 'play';
}
export const maxHp = () => 100 + mod('hp');
export function teleport(x, y, z) { P.pos.set(x, y + .2, z); P.vel.set(0, 0, 0); P.web = P.zip = null; P.glide = false; if (P.car) { P.car.driver = null; P.car = null; } sfx('warp'); ui.warp(); burst(P.pos, P.look.neon, 60, 7, 3); }

export function attack() {
  if (P.cd > 0 || G.cine || P.car || P.frozen > 0 || P.zip) return; if (!has(P.weapon)) P.weapon = 0; const i = P.weapon, w = WEAPONS[i]; P.cd = w.cd / (1 + mod('atk')); P.face = P.yaw; const dmg = w.dmg * (1 + mod('dmg'));
  if (i === 2) { const hand = chest().clone(); hand.y += .2; hand.x += -Math.cos(P.yaw) * .3; hand.z += Math.sin(P.yaw) * .3; const a = aimPoint(); shoot(hand, a.sub(hand).normalize().multiplyScalar(75), 'bolt', dmg, true); P.aim = 1; P.kick = 1; sfx('shoot'); return; }
  if (i === 3) { G.items.bunkice--; const hand = chest().clone(); hand.y += .5; shoot(hand, lookDir().clone().multiplyScalar(24).add(V(P.vel.x * .5, 6, P.vel.z * .5)), 'bomb', dmg, true); rig.atk = 1; rig.pa = 0; rig.act = 'throw'; rig.combo = 0; P.kick = 1; sfx('swish'); return; }
  rig.atk = 1; rig.pa = 0; rig.act = i ? 'chop' : null; rig.combo = i ? 0 : rig.combo + 1; P.kick = 1; sfx('swish'); P.hitT = i ? .2 : .09; P.hitW = w; P.hitD = dmg;
  // zalet k tarči
  const e = nearestFront(6.5, .4); if (e && !i) { tmp.set(e.pos.x - P.pos.x, 0, e.pos.z - P.pos.z); const l = tmp.length(); if (l > 2) P.vel.addScaledVector(tmp.normalize(), 9); }
}
const nearestFront = (range, dot) => { let b = null, bd = range; lookDir(); const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw); for (const e of G.enemies) { if (e.dead) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || .01, dy = e.pos.y + e.h / 2 - P.pos.y - .9; if (l - e.r > bd || Math.abs(dy) > e.h / 2 + 2.2) continue; if ((dx * fx + dz * fz) / l < dot && l > e.r + .8) continue; bd = l - e.r; b = e; } return b; };
function strike() {
  const w = P.hitW; let n = 0; const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
  for (const e of [...G.enemies]) { if (e.dead) continue; const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, l = Math.hypot(dx, dz) || .01, dy = e.pos.y + e.h / 2 - P.pos.y - .9; if (l - e.r > w.range || Math.abs(dy) > e.h / 2 + 2 || ((dx * fx + dz * fz) / l < .25 && l > e.r + .7)) continue; hurtEnemy(e, P.hitD * rr(.85, 1.2), fx * (w.knock || 4), fz * (w.knock || 4)); n++; }
  if (n) { P.shake = Math.max(P.shake, w.knock ? .5 : .22); return; }
  let b = null, bd = 9; for (const q of G.nodes) { if (q.dead) continue; const dx = q.x - P.pos.x, dz = q.z - P.pos.z, l = Math.hypot(dx, dz) - q.r; if (l > 2.4 || Math.abs(q.y - P.pos.y) > 3 || l > bd || (dx * fx + dz * fz) / (l + q.r) < .3 && l > .5) continue; bd = l; b = q; } if (b) harvest(b, w.knock ? 2 : 1);
}
const YIELD = { tree: ['les', 'wood', '#c98a55'], scrap: ['kovina', 'scrap', '#9fb4cc'], crystal: ['neon', 'neon', '#1effa8'] };
export function harvest(n, power = 1) {
  const p = V(n.x, n.y + (n.kind === 'tree' ? 1.4 : .7), n.z);
  if (n.kind === 'present' || n.kind === 'gold') return openPresent(n);
  const y = YIELD[n.kind], q = (n.kind === 'crystal' ? 1 : 2) * power; n.hp -= power; G.inv[y[0]] += q; num(p, `+${q} ${y[1]}`, y[2]); burst(p, y[2], 12, 4); sfx(n.kind === 'tree' ? 'chop' : 'hit', .8); P.shake = Math.max(P.shake, .12); ev('gather');
  if (n.hp <= 0) { n.dead = 200; n.show(false); burst(p, y[2], 40, 7, 4); if (n.kind !== 'tree') { G.inv.kovina += 1; if (Math.random() < .15) giveCard(); } else { G.inv.les += 4; num(p.clone().setY(p.y + 1), '+4 wood', y[2]); } }
}
export function openPresent(n) {
  n.dead = n.kind === 'gold' ? 900 : 420; n.show(false); const p = V(n.x, n.y + .6, n.z); burst(p, '#ffd35c', 40, 6, 4); burst(p, '#ff2b4e', 30, 5, 5); sfx('gift'); ev('present');
  if (n.kind === 'gold') { G.inv.ihor += 5; G.inv.neon += 8; giveCard(2); giveCard(1); toast('Golden present: 5 ichor, 8 neon, 2 SD cards.', 'good'); return; }
  const got = { blago: 2 + (Math.random() * 3 | 0), hrana: Math.random() < .7 ? 1 + (Math.random() * 2 | 0) : 0, neon: Math.random() < .5 ? 2 : 0, kovina: Math.random() < .4 ? 3 : 0 }; let i = 0; for (const k in got) if (got[k]) { G.inv[k] += got[k]; num(p.clone().setY(p.y + .4 + i++ * .4), `+${got[k]} ${RES[k][0].toLowerCase()}`, '#ffd35c'); }
  G.opened = (G.opened || 0) + 1; if (G.opened === 1 || Math.random() < .28) giveCard();
}
export function eat() { if (G.inv.hrana <= 0) { toast('No food. Open presents or bake a potica.', 'bad'); sfx('deny'); return; } if (P.food > 97 && P.hp >= maxHp()) return; G.inv.hrana--; P.food = Math.min(100, P.food + 30); P.hp = Math.min(maxHp(), P.hp + 18); P.warm = Math.min(100, P.warm + 6); P.ate = G.t; sfx('pick'); toast('Crunch. Gingerbread with traces of neon.', 'good'); }

let stepT = 0, foot = 1;
export function updatePlayer(dt) {
  const d = lookDir(), I = P.input = { x: 0, z: 0 }; if (G.state === 'play' && P.frozen <= 0 && !G.cine) { I.z = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0); I.x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0); }
  P.cd -= dt; P.inv -= dt; P.frozen -= dt; P.aim = Math.max(0, (P.aim || 0) - dt * 1.4); P.kick = Math.max(0, (P.kick || 0) - dt * 4.5); if (P.hitT > 0 && (P.hitT -= dt) <= 0) strike();
  // držanje desnega klika veže nihaje enega za drugim
  if (P.web || P.grounded) P.reT = .3; else if (G.rmb && !P.zip && !P.glide && !P.climb && (P.reT -= dt) < 0) { P.reT = .3; startSwing(true); }
  if (P.car) { P.pos.copy(P.car.pos); P.vel.set(0, 0, 0); P.climb = null; }
  else {
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), w = tmp.set(sy * I.z - cy * I.x, 0, cy * I.z + sy * I.x).clone(); if (w.lengthSq() > 1) w.normalize();
    const v = P.vel, run = keys.ShiftLeft && P.en > 1 && w.lengthSq() > .1, sp = (run ? 11 : 6.4) * (1 + mod('speed')) * (P.stone > .3 ? .5 : 1); P.running = run && P.grounded;
    if (P.web) {
      v.y -= 23 * dt; v.addScaledVector(w, 15 * dt); v.addScaledVector(d, 5 * dt); const a = P.web.a, c = chest(); let L = P.web.len; const fl = floorAt(P.pos.x, P.pos.z, P.pos.y); L -= (P.pos.y - fl < 3.5 ? 16 : 3.2) * dt; P.web.len = Math.max(4, L);
      tmp.copy(c).sub(a); const l = tmp.length(); if (l > P.web.len) { tmp.divideScalar(l); const vr = v.dot(tmp); if (vr > 0) v.addScaledVector(tmp, -vr); v.addScaledVector(tmp, -(l - P.web.len) * 7); }
      const s = v.length(), mx = 44 * (1 + mod('web') * .5); if (s > mx) v.multiplyScalar(mx / s); moveBody(P, dt); if (P.web && P.pos.y > a.y - 2) endSwing();
    } else if (P.zip) {
      const z = P.zip; z.t += dt; tmp.copy(z.a).sub(chest()); const l = tmp.length(); v.lerp(tmp.normalize().multiplyScalar(46), 1 - Math.exp(-9 * dt)); const bx = P.pos.clone(); moveBody(P, dt); if (l < 2.6 || z.t > 2.6 || (P.wall && z.t > .15 && bx.distanceTo(P.pos) < 9 * dt)) { v.multiplyScalar(.3); v.y = 10; P.zip = null; webMesh.visible = false; }
    } else if (P.glide) {
      const lf = 1 + mod('glide'); glideT += dt; gs = clamp(gs + (-Math.sin(P.pitch) * 21 - (gs - 13) * .12) * dt, 5, 46); const k = clamp((gs - 7) / 7, 0, 1), vy = gs * Math.sin(P.pitch) * (P.pitch > 0 ? k : 1) - 1.7 / lf - (1 - k) * 4; tmp.set(sy * gs * Math.cos(P.pitch), vy, cy * gs * Math.cos(P.pitch)); v.lerp(tmp, 1 - Math.exp(-3.4 * dt)); moveBody(P, dt); if (P.grounded || P.wall) P.glide = false; ev('glide', dt);
    } else {
      if (P.grounded) { const k = 1 - Math.exp(-(w.lengthSq() ? 11 : 13) * dt); v.x += (w.x * sp - v.x) * k; v.z += (w.z * sp - v.z) * k; }
      else { const s = v.x * w.x + v.z * w.z; if (s < Math.max(sp, 9)) { v.x += w.x * 26 * dt; v.z += w.z * 26 * dt; } v.x *= 1 - .12 * dt; v.z *= 1 - .12 * dt; }
      v.y = Math.max(-58, v.y - 25 * dt); const pw = P.climb; moveBody(P, dt); P.climb = null;
      // tek po steni
      if (!P.grounded && P.wall && -(P.wall.x * w.x + P.wall.z * w.z) > .3 && P.en > 0) { P.climb = P.wall; v.y = Math.max(v.y, 8.2 * (1 + mod('speed'))); v.x = -P.wall.x * 2; v.z = -P.wall.z * 2; P.en -= 11 * dt / (1 + mod('energy')); }
      else if (pw && !P.grounded && v.y > 0 && w.lengthSq() > .1) { v.y = 7.5; v.x = -pw.x * 5; v.z = -pw.z * 5; }
    }
    if (P.land < -34) { const q = (-P.land - 34) * 2.2 * (1 - clamp(mod('fall'), 0, 1)); if (q > 1) hurt(q); } if (P.land < -13) { burst(P.pos, '#e6f0ff', 26, 4, 2); G.trail?.(P.pos.x, P.pos.z, .75); P.shake = Math.max(P.shake, .3); sfx('hit', .4); }
    const hs = Math.hypot(v.x, v.z); if (P.climb) P.face = Math.atan2(-P.climb.x, -P.climb.z); else if (P.glide || P.aim > 0 || rig.atk > 0) P.face = P.yaw; else if (hs > .6 && (w.lengthSq() > .05 || !P.grounded)) P.face = Math.atan2(v.x, v.z);
    if (P.grounded && hs > 2 && (stepT -= dt * hs) < 0) { stepT = hs > 8 ? 2.6 : hs > 3 ? 1.7 : 1.1; foot = -foot; G.trail?.(P.pos.x + Math.cos(P.face) * .11 * foot, P.pos.z - Math.sin(P.face) * .11 * foot, .13); sfx('step'); }
  }
  // preživetje
  if (G.state === 'play' && !G.cine) {
    let near = 0; const ez = G.story ? .35 : 1; for (const h of G.heat) if ((h.x - P.pos.x) ** 2 + (h.z - P.pos.z) ** 2 < h.r * h.r && Math.abs(h.y - P.pos.y) < 5) near = 1; P.nearHeat = near; let roof = 0; if ((G.roofT = (G.roofT || 0) - dt) < 0) { G.roofT = .5; const u = raycast(chest(), V(0, 1, 0), 7, 'solid', false); P.roof = !!u; } roof = P.roof;
    const cold = (.2 + G.night * .16 + G.storm * .5) * (1 - clamp(mod('cold') + (G.items.kozuh ? .35 : 0), 0, .9)) * (roof ? .3 : 1); P.coldRate = near || P.car ? -7 : cold * ez; P.warm = clamp(P.warm - P.coldRate * dt, 0, 100); P.food = clamp(P.food - .13 * ez * (P.running ? 1.7 : 1) * (1 - clamp(mod('hunger'), 0, .8)) * dt, 0, 100);
    P.en = clamp(P.en + (P.running ? -7 / (1 + mod('energy')) : P.climb ? 0 : 19) * dt, 0, 100); if (!G.story || P.hp > 25) { if (P.warm <= 0) P.hp -= 2.2 * dt; if (P.food <= 0) P.hp -= 1.4 * dt; } if (P.warm > 35 && P.food > 35) P.hp = Math.min(maxHp(), P.hp + (1 + mod('regen')) * dt); if (P.hp <= 0) die(); P.stone = Math.max(0, P.stone - dt * .25);
    if (P.stone >= 1) { P.stone = 0; P.frozen = 1.6; P.web = P.zip = null; P.glide = false; hurt(14); toast('Medusa turned you to stone!', 'bad'); }
  }
  // model
  const v = P.vel, hs = Math.hypot(v.x, v.z); rig.root.position.copy(P.pos); if (P.car) { const c = P.car, s = c.m.spec.seat; rig.root.scale.setScalar(c.m.spec.ds); rig.root.position.set(...s).applyEuler(c.m.g.rotation).add(c.pos); rig.root.rotation.copy(c.m.g.rotation); } else { rig.root.scale.setScalar(1); rig.root.rotation.set(0, rig.root.rotation.y + angDiff(rig.root.rotation.y, P.face) * (1 - Math.exp(-13 * dt)), 0); }
  animRig(rig, P.frozen > 0 ? 0 : dt, { speed: P.car ? 0 : hs, air: !P.grounded && !P.car, glide: P.glide, swing: !!P.web || !!P.zip, web: P.web ? P.web.v : P.zip?.a, dead: G.state === 'dead', climb: P.climb, sit: !!P.car, aim: P.aim > 0, pitch: P.pitch, lean: clamp(hs / 60, 0, .5), roll: P.glide ? clamp(angDiff(P.yaw, P.lastYaw ?? P.yaw) / Math.max(dt, .001) * .35, -.8, .8) : 0 }); P.lastYaw = damp(P.lastYaw ?? P.yaw, P.yaw, 12, dt);
  rig.mem.visible = P.glide; const out = P.weapon === 0 && (!P.third || P.cd > -4 || G.enemies.some(e => e.agro)); bladeS = damp(bladeS, out ? 1 : .02, 14, dt); for (const b of [...rig.blades, ...view.blades]) { const s = b.parent === rig.foreR || b.parent === rig.foreL ? .84 : .62; b.scale.set(s, s * Math.max(.02, bladeS), s); b.visible = bladeS > .06; }
  WEAPONS.forEach((_, i) => { if (i) rig.wp[i].visible = view.wp[i].visible = P.weapon === i && has(i) && !P.car; });
  const fp = !P.third && G.state !== 'menu' && !G.preview && !G.cine; if (P.look.sp && !G.preview) rig.root.visible = !!G.cine || !fp && !hidden; view.g.visible = fp && !P.car;
  if (fp) { const bob = P.grounded ? Math.sin(rig.ph) * Math.min(1, hs / 8) * .018 : 0, u = P.kick; view.g.position.set(0, bob - (P.running ? .03 : 0), 0); view.arms.forEach((a, i) => { const s = i ? 1 : -1, gun = P.weapon && i, on = P.weapon ? i === 1 : rig.combo % 3 === 2 || (rig.combo + i) % 2 === 0, q = on ? Math.sin(u * Math.PI) : 0; a.q.rotation.z = damp(a.q.rotation.z, gun ? 0 : s * .85, 10, dt); a.position.set(s * (.27 - q * .2), -.25 + q * .1 + (P.web && i ? .2 : 0) - (P.weapon && !i ? .16 : 0), -.42 + (gun && P.weapon === 2 ? q * .07 : q * -.28)); if (gun && P.weapon === 2) { a.position.x = .24; a.position.y = -.24; a.rotation.y = .1; a.rotation.x = .04 + q * .16; } a.rotation.set(q * -.5 + (P.web && i ? .9 : .06) + (P.weapon === 0 ? .25 * bladeS : 0), s * (.12 + q * (gun && P.weapon > 1 ? 0 : .7)), gun && P.weapon > 1 ? 0 : s * q * -.5); }); }
  // mreža
  const hand = V(); if (fp) view.arms[1].getWorldPosition(hand); else rig.handR.getWorldPosition(hand); if (P.web) line(webMesh, hand, P.web.v); else if (P.zip) line(webMesh, hand, P.zip.a); else webMesh.visible = false;
  if (P.webFx && (P.webFx.t -= dt) > 0) line(webMesh2, hand, tmp.set(P.webFx.e.pos.x, P.webFx.e.pos.y + P.webFx.e.h / 2, P.webFx.e.pos.z)); else webMesh2.visible = false;
}

export function updateCamera(dt) {
  const c = G.camera, d = lookDir().clone(); P.shake = Math.max(0, P.shake - dt * 1.8);
  if (G.preview || G.state === 'menu') { const f = P.rig.root.rotation.y, a = f, w = innerWidth > 900 ? -.95 : 0; const t = V(P.pos.x + Math.sin(a) * 3.7, P.pos.y + 1.15, P.pos.z + Math.cos(a) * 3.7); c.position.lerp(t, G.camSnap ? 1 : 1 - Math.exp(-7 * dt)); G.camSnap = 0; c.lookAt(P.pos.x + Math.cos(a) * w, P.pos.y + 1.02, P.pos.z - Math.sin(a) * w); c.fov = damp(c.fov, 46, 8, dt); c.updateProjectionMatrix(); return; }
  let far = P.car ? 8.2 + Math.abs(P.car.f) * .06 : P.glide ? 6 : P.web || P.zip ? 6.4 : 4.3; const s = P.vel.length();
  if (P.car && !P.third) { const k = P.car.m.spec.seat; const q = P.car.m.spec.ds; const o = P.car.m.spec.fp; o ? cam.set(...o) : cam.set(k[0], k[1] + 1.2 * q, k[2] - .1 * q); cam.applyEuler(P.car.m.g.rotation).add(P.car.pos); c.position.copy(cam); hidden = 1; }
  else if (!P.third) { c.position.set(P.pos.x, P.pos.y + 1.52, P.pos.z).addScaledVector(d, .08); hidden = 1; }
  else { hidden = 0; const r = P.car || P.glide ? 0 : .62, e = V(P.pos.x, P.pos.y + (P.car ? 1.5 : 1.55), P.pos.z), side = V(-Math.cos(P.yaw), 0, Math.sin(P.yaw)); const hs = raycast(e, side, r + .3, 'cam', false); e.addScaledVector(side, hs ? Math.max(0, hs.t - .3) : r); d.negate(); const h = raycast(e, d, far + .3, 'cam'); if (h) far = Math.max(.5, h.t - .25); P.camD = Math.min(far, damp(P.camD || far, far, 6, dt)); c.position.copy(e).addScaledVector(d, P.camD); d.negate(); const g = H(c.position.x, c.position.z) + .25; if (c.position.y < g) c.position.y = g; hidden = P.camD < .8 && !P.car ? 1 : 0; }
  if (P.shake > 0) c.position.add(tmp.set(rr(-1, 1), rr(-1, 1), rr(-1, 1)).multiplyScalar(P.shake * .09));
  c.lookAt(tmp.copy(c.position).add(d)); fov = damp(fov, 72 + clamp((P.car ? Math.abs(P.car.f) * 1.1 : s) - 9, 0, 34) * .6, 5, dt); c.fov = fov; c.updateProjectionMatrix();
}
