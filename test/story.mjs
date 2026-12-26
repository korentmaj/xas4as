// Bot odigra zgodbo s hitrim korakanjem GAME.step. node test/story.mjs <mapa> <od> <do> [HTML=...]   (NAIVE=1 začetnik, EXTRA=1 smrti, peš, preskok, shranjevanje, FIGHT=1 šefa, CINE=t1,t2 slike kinematike)
import { noMouse } from './nomouse.mjs';
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core'), out = process.argv[2], A = +process.argv[3] || 0, B = +(process.argv[4] ?? A), errs = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
let bad = 0;
try {
  const cx = await b.newContext({ viewport: { width: 1280, height: 720 } }), open = async () => { const p = await cx.newPage(); p.on('pageerror', e => errs.push((e.stack || e.message).slice(0, 500))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 400)));
  await noMouse(p); return p; }; const boot = async p => { await p.goto(pathToFileURL(resolve(process.env.HTML || 'XAS4AS.html')).href + '?test'); await p.waitForFunction('window.GAME && GAME.ready', null, { timeout: 40000 }); return p; }; let p = await boot(await open());
  await p.evaluate(({ A, naive }) => {
    const g = GAME, { G, P, step, story, voice } = g, K = G.keys; g.start(null, A); window.log = []; window.naive = naive; window.rnd = 1; let lv = null, wasDead = 0, turn = 1, tT = 0, stk = 0, last = [0, 0];
    const press = (k, on) => { K[k] = !!on; }, face = (x, y, z) => { const dx = x - P.pos.x, dz = z - P.pos.z; P.yaw = Math.atan2(dx, dz); P.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(y - P.pos.y - 1.4, Math.hypot(dx, dz)))); };
    window.bot = () => {
      for (const k of ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'ShiftLeft', 'Space']) K[k] = false; if (G.cine || G.state !== 'play') return; const m = story.marker, i = story.i, near = G.enemies.filter(e => !e.dead && !e.s.fly && Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < (e.s.boss ? 45 : 22)).sort((a, b) => Math.hypot(a.pos.x - P.pos.x, a.pos.z - P.pos.z) - Math.hypot(b.pos.x - P.pos.x, b.pos.z - P.pos.z))[0];
      if (P.hp < 45 && G.inv.hrana > 0) g.eat();
      if (P.car) { if (!m) return; const w = Math.atan2(m.x - P.pos.x, m.z - P.pos.z), d = Math.atan2(Math.sin(w - P.car.yaw), Math.cos(w - P.car.yaw)); press('KeyW', Math.abs(d) < .9 || P.car.f < 9); press('KeyA', d > .06); press('KeyD', d < -.06); press('ShiftLeft', i === 5); if (Math.abs(P.car.f) < 1) stk++; else stk = 0; if (stk > 240) { stk = 0; g.exitCar(); } return; }
      if (near && !(story.marker && i === 3)) {
        const e = near, d = Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) - e.r; face(e.pos.x, e.pos.y + e.h * .5, e.pos.z); if ((tT -= 1 / 60) < 0) { tT = .8 + Math.random(); turn = Math.random() < .5 ? 1 : -1; window.on = !window.naive || Math.random() < .55; }
        if (e.s.boss && P.weapon !== 2 && G.items.snezinkomet && window.gun) P.weapon = 2; if (!window.gun) P.weapon = 0;
        const run = e.st === 'wind' && e.type === 'kiklop' && !window.naive; if (run) { press('KeyS', 1); press('ShiftLeft', 1); P.yaw += Math.PI; K.KeyS = false; press('KeyW', 1); return; }
        if (P.weapon === 0 ? d > 2.3 : d > 14) press('KeyW', 1); if (e.type === 'meduza' || e.s.boss) press(turn > 0 ? 'KeyA' : 'KeyD', 1); if (window.on && (P.weapon === 2 || d < 4)) g.attack(); return;
      }
      if (window.nocar && i === 5) { face(230, 1, 29); press('KeyW', 1); press('ShiftLeft', P.pos.x < 200); if (P.pos.x > 206) g.attack(); return; }
      if (i === 4 && m && Math.hypot(m.x - P.pos.x, m.z - P.pos.z) < 3.4) { g.target()?.f(); return; }
      if (!m) return; face(m.x, m.y, m.z); const d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z);
      if (i === 3 && !P.web && P.pos.x < 135) { P.pitch = .5; press('KeyW', 1); if (P.grounded || P.vel.y < -4) g.startSwing(); return; } if (P.web) { press('KeyW', 1); if (P.vel.y > 8 || P.pos.y > 40) g.endSwing(true); return; }
      if (i === 9 && !window.nocar) { press('KeyW', 1); press('ShiftLeft', 1); if (!P.grounded && !P.glide && P.vel.y < -2 && P.pos.y > 12) g.jump(); if (P.glide) P.pitch = -.12; return; }
      if (d > 1.2) press('KeyW', 1); press('ShiftLeft', d > 6); if (Math.hypot(last[0] - P.pos.x, last[1] - P.pos.z) < .02) { if (++stk > 20) { stk = 0; g.jump(); } } last = [P.pos.x, P.pos.z];
    };
    window.go = (sec, until) => { for (let n = 0; n < sec * 60; n++) { bot(); step(1 / 60); const tk = g.track; if (tk !== window.ltk) { log.push('GLASBA' + tk + '@' + story.i); window.ltk = tk; } const id = voice.id; if (id && id !== lv) log.push(`${story.i}:${id}`); lv = id; if (G.state === 'dead' && !wasDead) log.push('SMRT@' + story.i); wasDead = G.state === 'dead'; if (!isFinite(P.pos.x + P.pos.y + P.pos.z)) throw new Error('NaN'); if (until && until()) return n / 60; } return -1; };
  }, { A, naive: !!process.env.NAIVE }); if (process.env.GUN) await p.evaluate(() => { window.gun = 1; });
  const shot = async n => { await p.evaluate(() => { GAME.step(1 / 60); GAME.renderFrame(1 / 60); }); await p.screenshot({ path: `${out}/${n}.png`, timeout: 20000 }); };
  if (process.env.CINE) { for (const t of process.env.CINE.split(',').map(Number)) { const r = await p.evaluate(t => { while ((window.ct ||= 0) < t) { ct += 1 / 60; go(1 / 60); } const c = GAME.G.camera; return [GAME.story.i, !!GAME.G.cine, GAME.voice.id, c.position.toArray().map(v => v.toFixed(1)).join()].join(' '); }, t); await shot(`cine-${A}-${t}`); console.log(t, r); } }
  else if (process.env.EXTRA) {
    const ok = (n, v, x) => { console.log(v ? 'OK  ' : 'FAIL', n, JSON.stringify(x)); bad += !v; };
    for (const d of [2, 7, 12]) { const r = await p.evaluate(d => { const { G, P, story } = GAME; GAME.beginStory(d); go(1); GAME.skipCine(); go(d === 2 ? .2 : 3); const inv = JSON.stringify(G.inv); P.inv = 0; P.hp = -1; GAME.step(1 / 60); go(.1); const dead = G.state, n = log.length, t = go(8, () => G.state === 'play'), hp = P.hp | 0, i = story.i, same = JSON.stringify(G.inv) === inv; go(1); const t2 = go(300, () => story.i > d); return { dead, t, hp, i, same, glas: log.slice(n - 1, n + 4).join(' '), konec: t2 | 0, zdaj: story.i }; }, d); ok('smrt ' + d, r.dead === 'dead' && r.t > 0 && r.hp > 90 && r.i === d && r.same && r.zdaj === d + 1, r); }
    for (const d of [5, 6, 9]) { const r = await p.evaluate(d => { const { G, P, story } = GAME; window.nocar = 1; GAME.beginStory(d); go(.2); GAME.exitCar(); const t = go(200, () => story.i > d); window.nocar = 0; return { t: t | 0, i: story.i, open: GAME.L.gateOpen, at: P.pos.toArray().map(v => v | 0).join() }; }, d); ok('peš ' + d, r.i > d, r); }
    const sk = await p.evaluate(() => { const { G, P, story, skipCine, beginStory } = GAME, o = []; beginStory(0); go(2); skipCine(); go(.1); o.push([story.i, G.tree, G.pow, !!G.cine]); beginStory(12); go(2); skipCine(); go(.2); const h = G.enemies.find(e => e.type === 'hidra'); o.push([story.i, +(h.pos.y - G.temples[3].y).toFixed(1), !!G.cine]); beginStory(13); go(2); skipCine(); go(.2); o.push([G.story, G.tree, +G.day.toFixed(2), !!G.cine]); return o; }); ok('preskok', JSON.stringify(sk) === '[[1,0,1,false],[12,0.1,false],[false,1,0.3,false]]', sk);
    const cont = async (n, sv, want) => { await p.evaluate(sv => { GAME.G.state = 'menu'; localStorage.polnocnica2099 = 'staro'; localStorage.xas4as = JSON.stringify(sv); }, sv); await p.close({ runBeforeUnload: false }); p = await boot(await open()); const r = await p.evaluate(() => { const v = getComputedStyle(document.getElementById('cont')).display; document.getElementById('cont').click(); for (let i = 0; i < 60; i++) GAME.step(1 / 60); return { v, i: GAME.story.i, story: GAME.G.story, st: GAME.G.state, old: localStorage.polnocnica2099, at: GAME.P.pos.toArray().map(v => v | 0).join() }; }); ok(n, r.i === want && r.st === 'play' && r.old === 'staro', r); };
    const sv = await p.evaluate(() => { GAME.beginStory(8); go(1); GAME.G.save(); return JSON.parse(localStorage.xas4as); }); ok('stage v zapisu', sv.stage === 8, sv.stage); await cont('nadaljuj 8', sv, 8); await cont('nadaljuj konec', { ...sv, stage: 14 }, 14); delete sv.stage; await cont('star zapis', sv, 0);
  }
  else if (process.env.FIGHT) for (const [gun, nv] of [[0, 0], [1, 0], [0, 1], [1, 1], [0, 1], [1, 1]]) { // šefa: rezila ali pištola, izurjen ali začetnik
    const r = await p.evaluate(([i, gun, nv]) => { const { G, P } = GAME; window.naive = nv; window.gun = gun; P.weapon = 0; log.length = 0; G.inv.hrana = 3; GAME.beginStory(i); if (i === 12) { go(2); GAME.skipCine(); } let t0 = 0, n = 0, mn = 100; const e = G.enemies.find(e => e.s.boss); let b = e; go(400, () => { n += 1 / 60; const c = G.enemies.find(e => e.s.boss); if (c && c !== b) { b = c; t0 = n; } mn = Math.min(mn, P.hp); return b.dead; }); return { gun, nv, boj: +(n - t0).toFixed(1), smrti: log.filter(l => l.startsWith('SMRT')).length, hp: P.hp | 0, min: mn | 0, hrana: G.inv.hrana }; }, [A, gun, nv]); console.log(A, JSON.stringify(r)); }
  else {
    for (let i = A; i <= B; i++) {
      const c0 = await p.evaluate(() => GAME.story.i); if (c0 > i) continue; await p.evaluate(() => { go(1.2); }); if (!process.env.NOSHOT) await shot('s' + String(i).padStart(2, '0'));
      const r = await p.evaluate(i => { const { G, P, story } = GAME, h = P.hp; let mn = 100, mw = 100; const t = go(260, () => { mn = Math.min(mn, P.hp); mw = Math.min(mw, P.warm); return story.i > i; }); return { t: +(t + 1.2).toFixed(1), hp: mn | 0, warm: mw | 0, at: P.pos.toArray().map(v => v | 0).join(), st: G.state, m: story.marker && [story.marker.x | 0, story.marker.y | 0, story.marker.z | 0].join(), en: G.enemies.map(e => e.type + (e.hp | 0)).join() }; }, i);
      console.log(r.t > 1 ? 'OK  ' : 'FAIL', i, JSON.stringify(r)); if (r.t <= 1) { bad++; await shot('fail' + i); break; }
    }
    if (B === 13) { const r = await p.evaluate(() => { const { G, P } = GAME; let n = 0; go(4); GAME.start; for (let k = 0; k < 60 * 60; k++) { P.hp = 100; P.warm = 100; GAME.step(1 / 60); n = Math.max(n, G.enemies.length); } return [G.story, G.cine, G.holdDay, G.tree, n, P.pos.toArray().map(v => v | 0).join()]; }); await shot('prosta'); console.log(r[0] === false && r[4] > 0 ? 'OK  ' : 'FAIL', 'prosta igra', JSON.stringify(r)); }
  }
  console.log('glas', (await p.evaluate(() => (window.log || []).join(' '))));
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 500)); } finally { await b.close(); }
console.log('napake', errs.length, [...new Set(errs)].slice(0, 4).join('\n')); process.exit(bad || errs.length ? 1 : 0);
