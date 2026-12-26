import { THREE, G, V, H, R as RND, clamp, damp, angDiff, moveBody, floorAt, burst, PITCH, NEON, pick, rr } from './core.js';
import { makeCar, CARS } from './models.js';
import { sfx } from './audio.js';
import { toast, ev } from './ui.js';
import { P } from './player.js';
import { hurtEnemy } from './enemies.js';
import { blocks } from './world.js';

let lamp; const node = (a, b) => ({ x: (a - 3.5) * PITCH, z: (b - 3.5) * PITCH });
function add(type, x, z, yaw, ai) { const s = CARS[type], neon = pick(NEON), m = makeCar(type, s.cols[RND() * s.cols.length | 0], neon), c = { m, type, neon, pos: V(x, H(x, z), z), vel: V(), yaw, f: 0, r: 1.05, h: 1.4, steer: 0, ai, grounded: true, nitro: 100, spin: 0 }; m.g.rotation.order = 'YXZ'; G.scene.add(m.g); G.cars.push(c); return c; }
export function initCars() {
  const T = Object.keys(CARS); add('hrosc', 5.4, 31.5, Math.PI / 2); add('kadilak', -9, 31.5, -Math.PI / 2); add('fico', 31.5, 10, 0);
  for (let i = 0; i < 17; i++) { const b = blocks[RND() * blocks.length | 0], s = RND() < .5 ? 1 : -1, e = RND() < .5, o = (RND() - .5) * 34; add(T[i % 5], b.cx + (e ? s * 24.2 : o), b.cz + (e ? o : s * 24.2), (e ? 0 : Math.PI / 2) + (RND() < .5 ? Math.PI : 0)); }
  for (let i = 0; i < 9; i++) { const a = i * 3 % 7, b = i * 5 % 8, A = node(a, b), B = node(a + 1, b); add(T[(i + 2) % 5], A.x + 20, A.z + 3, Math.PI / 2, { a: [a, b], b: [a + 1, b] }); }
  lamp = new THREE.SpotLight('#ffe9b8', 0, 60, .5, .6, 1.2); G.carLamp = lamp; lamp.position.set(0, -50, 0); G.scene.add(lamp, lamp.target);
}
export function enterCar(c) { c.ai = null; P.car = c; c.driver = P; P.web = P.zip = null; P.glide = false; P.yaw = c.yaw; P.pitch = -.12; sfx('build'); toast(`${c.m.spec.n}: W/S throttle, A/D steer, Space handbrake, Shift nitro, H horn, E get out`); ev('drive'); }
export function exitCar() { const c = P.car; if (!c) return; c.driver = null; P.car = null; const s = 1.7; P.pos.set(c.pos.x + Math.cos(c.yaw) * s, c.pos.y + .3, c.pos.z - Math.sin(c.yaw) * s); P.vel.set(Math.sin(c.yaw) * c.f * .5, 2, Math.cos(c.yaw) * c.f * .5); P.grounded = false; }
export function updateCars(dt) {
  const K = G.keys;
  for (const c of G.cars) {
    const far = Math.hypot(c.pos.x - P.pos.x, c.pos.z - P.pos.z), s = c.m.spec, mine = c === P.car; if (far > 170 && !c.ai) { c.m.g.visible = false; continue; } c.m.g.visible = far < 170; c.m.lod(mine ? 0 : far); c.m.drv.visible = !!c.ai && far < 80 && c.type !== 'kombi';   // kombi ima neprosojna okna
   
    if (!mine && !c.ai && Math.abs(c.f) < .05 && c.grounded && c.set && c.vel.lengthSq() < .01) continue;
    let gas = 0, st = 0, hb = false;
    if (mine && G.state === 'play') { gas = (K.KeyW ? 1 : 0) - (K.KeyS ? 1 : 0); st = (K.KeyA ? 1 : 0) - (K.KeyD ? 1 : 0); hb = K.Space; const n = K.ShiftLeft && c.nitro > 0 && gas > 0; c.nitro = clamp(c.nitro + (n ? -32 : 9) * dt, 0, 100); c.boost = n; if (n) for (const x of [-.4, .4]) burst(V(c.pos.x - Math.sin(c.yaw) * s.L + Math.cos(c.yaw) * x, c.pos.y + .4, c.pos.z - Math.cos(c.yaw) * s.L - Math.sin(c.yaw) * x), pick(['#ff2b4e', '#1effa8', '#ffc23d']), 2, 1.5, .5); }
    else if (c.ai) drive(c, dt);
    if (c.ai) { c.vel.set(Math.sin(c.yaw) * c.f, c.vel.y - 25 * dt, Math.cos(c.yaw) * c.f); }
    else {
      const mx = s.v * (c.boost ? 1.55 : 1), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); let f = c.vel.x * fx + c.vel.z * fz, l = c.vel.x * fz - c.vel.z * fx;
      if (c.grounded) { if (gas > 0) f += (f < 0 ? 26 : 13 * (c.boost ? 2 : 1) * Math.max(0, 1 - f / mx)) * dt; else if (gas < 0) f -= (f > 1 ? 28 : 10 * Math.max(0, 1 + f / 9)) * dt; f *= Math.exp(-(gas ? .06 : mine ? .55 : 2) * dt); if (hb) f *= Math.exp(-.9 * dt); l *= Math.exp(-(hb ? 1.1 : 6.5) * dt); if (Math.abs(l) > 4 && Math.random() < .6) burst(V(c.pos.x - fx * s.L * .7, c.pos.y + .1, c.pos.z - fz * s.L * .7), '#dfe9ff', 2, 1.6, 1); }
      c.steer = damp(c.steer, st, 7, dt); if (c.grounded) c.yaw += c.steer * (hb ? 2.9 : 2.1) * clamp(f / 9, -1, 1) * (1 - clamp(Math.abs(f) / 70, 0, .5)) * dt; c.vel.x = Math.sin(c.yaw) * f + Math.cos(c.yaw) * l; c.vel.z = Math.cos(c.yaw) * f - Math.sin(c.yaw) * l; c.vel.y -= 25 * dt; c.f = f; c.roll = damp(c.roll || 0, clamp(l * .012 + c.steer * f * .0025, -.12, .12), 6, dt);
    }
    const pv = Math.hypot(c.vel.x, c.vel.z), wasG = c.grounded, vy = c.vel.y; moveBody(c, dt); const nv = Math.hypot(c.vel.x, c.vel.z); if (c.wall && pv - nv > 6 && mine) { sfx('hit'); P.shake = Math.min(.8, (pv - nv) / 30); burst(V(c.pos.x + Math.sin(c.yaw) * s.L, c.pos.y + .6, c.pos.z + Math.cos(c.yaw) * s.L), '#ffe08a', 30, 6); c.vel.x += c.wall.x * 4; c.vel.z += c.wall.z * 4; } if (c.wall && !c.ai) c.f = c.vel.x * Math.sin(c.yaw) + c.vel.z * Math.cos(c.yaw); c.set = c.grounded;
    // trki med avti in s pošastmi
    for (const o of G.cars) if (o !== c && Math.abs(o.pos.y - c.pos.y) < 2) { const dx = c.pos.x - o.pos.x, dz = c.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < 2.3 && d > .01) { const p = (2.3 - d) / 2 / d; if (!c.ai) { c.pos.x += dx * p * 1.2; c.pos.z += dz * p * 1.2; if (mine && pv > 4) { if (o.ai) { o.ai.wait = 1.5; o.f = 0; } else { o.vel.x += c.vel.x * .6; o.vel.z += c.vel.z * .6; o.set = false; } c.vel.multiplyScalar(.6); sfx('hit', .7); } } } }
    if (mine && pv > 7) for (const e of [...G.enemies]) if (Math.hypot(e.pos.x - c.pos.x, e.pos.z - c.pos.z) < e.r + 1.7 && Math.abs(e.pos.y - c.pos.y) < 2.4 && (e.runT || 0) < G.t) { e.runT = G.t + .5; hurtEnemy(e, pv * 4, c.vel.x, c.vel.z); e.vel.y = 8; c.vel.multiplyScalar(e.r > 1 ? .2 : .82); P.shake = .5; }
    // položaj in naklon modela
    const g = c.m.g, fx = Math.sin(c.yaw), fz = Math.cos(c.yaw), q = s.wb; let pit = 0, rol = 0; if (c.grounded) { const y = c.pos.y + .3, a = floorAt(c.pos.x + fx * q, c.pos.z + fz * q, y, .1), b = floorAt(c.pos.x - fx * q, c.pos.z - fz * q, y, .1), l = floorAt(c.pos.x + fz * .7, c.pos.z - fx * .7, y, .1), r = floorAt(c.pos.x - fz * .7, c.pos.z + fx * .7, y, .1); pit = -Math.atan2(a - b, 2 * q); rol = Math.atan2(l - r, 1.4); } else pit = clamp(-c.vel.y * .02, -.4, .5);
    c.pit = damp(c.pit || 0, pit, 9, dt); c.rol = damp(c.rol || 0, rol, 9, dt); g.position.copy(c.pos); g.rotation.set(c.pit, c.yaw, c.rol); c.m.body.rotation.z = c.roll || 0; c.m.body.position.y = Math.sin(G.t * 28) * .006 * (mine || c.ai ? 1 : 0); c.spin += c.f * dt / s.wr; for (const w of c.m.wheels) { w.rotation.order = 'YXZ'; w.rotation.x = c.spin; if (w.front) w.rotation.y = (c.steer || 0) * .45; }
    if (c.grounded && far < 80 && pv > .3 && (c.tr = (c.tr || 0) + pv * dt) > .16) { c.tr = 0; for (const z of s.wz) for (const x of [-s.tx, s.tx]) G.trail?.(c.pos.x + fx * z + fz * x, c.pos.z + fz * z - fx * x, .1, .7); }
  }
  const c = P.car; lamp.intensity = c ? 260 : 0; if (c) { const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); lamp.position.set(c.pos.x + fx * (c.m.spec.L + .3), c.pos.y + .8, c.pos.z + fz * (c.m.spec.L + .3)); lamp.target.position.set(c.pos.x + fx * 20, c.pos.y - .5, c.pos.z + fz * 20);
    if (G.t - (G.mouseT || 0) > .9 && Math.abs(c.f) > 3) { P.yaw += angDiff(P.yaw, c.f < -2 ? c.yaw : c.yaw) * (1 - Math.exp(-2.6 * dt)); P.pitch = damp(P.pitch, -.12, 2, dt); } }
}
function drive(c, dt) {
  const A = c.ai, B = node(...A.b), dx = Math.sign(A.b[0] - A.a[0]), dz = Math.sign(A.b[1] - A.a[1]), tx = B.x - dz * 3, tz = B.z + dx * 3, ex = tx - c.pos.x, ez = tz - c.pos.z;
  if (Math.hypot(ex, ez) < 6.5) { const o = []; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = A.b[0] + i, b = A.b[1] + j; if (a < 0 || b < 0 || a > 7 || b > 7 || (a === A.a[0] && b === A.a[1])) continue; o.push([a, b]); } A.a = A.b; A.b = pick(o); }
  const w = angDiff(c.yaw, Math.atan2(ex, ez)); c.steer = clamp(w * 1.5, -1, 1); c.yaw += clamp(w, -1, 1) * 2.4 * dt; let v = Math.abs(w) > .5 ? 5 : 10.5; const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw); if ((A.wait = (A.wait || 0) - dt) > 0) v = 0;
  const block = (p, r) => { const x = p.x - c.pos.x, z = p.z - c.pos.z, f = x * fx + z * fz, l = Math.abs(x * fz - z * fx); return f > 0 && f < 9 && l < r; }; if (Math.abs(P.pos.y - c.pos.y) < 2 && block(P.pos, 1.7)) { v = 0; if (Math.random() < dt * .25) sfx('horn', .35); } for (const o of G.cars) if (o !== c && block(o.pos, 1.5)) { const same = Math.cos(o.yaw - c.yaw) > .3; if (same || !o.ai) v = Math.min(v, o.ai ? o.f * .8 : 0); } if (v < .5) { A.stuck = (A.stuck || 0) + dt; if (A.stuck > 6) { v = 6; if (A.stuck > 8) A.stuck = 0; } } else if (A.stuck < 6) A.stuck = 0; c.f = damp(c.f, v, 2.6, dt);
}
