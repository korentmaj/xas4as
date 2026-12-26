import { THREE, G, V, clamp, initParticles, updateParticles, burst } from './core.js';
import { loadAssets, HDR } from './assets.js';
import { initPost, setPostSize, setPostQuality, renderFrame, warmUp, envGen, precompile } from './post.js';
import { prebuild } from './models.js';
import { initWorld, updateWorld, updateNodes } from './world.js';
import { P, rebuildPlayer, updatePlayer, updateCamera, attack, startSwing, endSwing, zipOrWeb, jump, eat, respawn, openPresent, has, WEAPONS, hurt } from './player.js';
import { updateEnemies, updateShots, spawnEnemy, hurtEnemy } from './enemies.js';
import { initCars, updateCars, enterCar, exitCar } from './cars.js';
import { initNpcs, updateNpcs, talk, trade } from './npc.js';
import { updateGhost, place, demolish, addBuild, updateBuilds, spray, addTag, updateTags, PIECES } from './build.js';
import { newGame, calcMods, giveCard } from './items.js';
import { ui, act, updateUI, toast, lookH, drawPanel, ev } from './ui.js';
import { track, initAudio, updateAudio, updateVoice, voice, sfx, toggleMusic } from './audio.js';
import { story, beginStory, updateStory, storyCam, skipCine, freeRoam } from './story.js';
import { L } from './level.js';

const $ = id => document.getElementById(id), KEY = 'xas4as', cv = $('c');
const ren = new THREE.WebGLRenderer({ canvas: cv, antialias: false, powerPreference: 'high-performance' }); ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFShadowMap; ren.toneMapping = THREE.NoToneMapping;
async function boot() {
const pm = envGen(ren), bar = $('loadb'); await loadAssets(f => { if (bar) bar.style.width = f * 85 + '%'; });
G.scene = new THREE.Scene(); G.camera = new THREE.PerspectiveCamera(70, 1, .07, 1400); G.camera.layers.enable(1); G.scene.add(G.camera);
{ // okolje za odseve na kromu
  const s = new THREE.Scene(), b = (c, i, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); }; s.background = HDR; s.backgroundIntensity = .55; b('#ff2b4e', 5, 8, 2, 0, 3, 8); b('#1effa8', 4, -8, 3, 2, 3, 8); b('#33d6ff', 4, 0, 3, -8, 8, 2); b('#ffc890', 6, 0, 9, 3, 6, 6); b('#aab8e0', 1.4, 0, -6, 0, 20, 20); G.scene.environment = pm.fromScene(s, .03).texture; G.scene.environmentIntensity = .38;
}
initPost(ren); G.q = +(localStorage.xas4asQ ?? 2); setPostQuality(G.q); G.setQ = q => { G.q = q; localStorage.xas4asQ = q; setPostQuality(q); if (G.sun) { G.sun.shadow.mapSize.setScalar(q ? 4096 : 2048); G.sun.shadow.map?.dispose(); G.sun.shadow.map = null; } size(); };
let pr = Math.min(devicePixelRatio, 1.5); const size = () => { ren.setPixelRatio(pr); ren.setSize(innerWidth, innerHeight, false); setPostSize(innerWidth, innerHeight, pr); G.camera.aspect = innerWidth / innerHeight; G.camera.updateProjectionMatrix(); }; addEventListener('resize', size); size();

/* ---- shranjevanje ---- */
const save = () => { if (G.state === 'menu') return; try { localStorage[KEY] = JSON.stringify({ v: 1, stage: G.story ? story.i : 14, hints: story.did, look: P.look, pos: P.pos.toArray(), hp: P.hp, warm: P.warm, food: P.food, third: P.third, day: G.day, inv: G.inv, items: G.items, cards: G.cards, equip: G.equip, quest: G.quest, done: G.done, opened: G.opened, kills: G.kills, tent: G.tent, tagN: G.tagN, builds: G.builds.map(({ id, x, y, z, r }) => ({ id, x, y, z, r })), tags: G.tags.map(({ m, lamp, ...t }) => t), away: Date.now() }); } catch { /* brez shrambe igra še vedno dela */ } };
const load = () => { try { return JSON.parse(localStorage[KEY] || 'null'); } catch { return null; } };
newGame(); initWorld(); precompile(); initParticles(); initCars(); initNpcs(); const sv = load(); if (sv) P.look = { ...P.look, ...sv.look }; rebuildPlayer(); P.rig.root.rotation.y = P.face = P.yaw = -.5; G.camSnap = 1;
$('mlook').innerHTML = lookH(); $('cont').style.display = sv ? '' : 'none';
G.save = save;
// stage: od katerega odseka zgodbe (14 = prosta igra)
function start(s, stage = s?.stage ?? 0) {
  initAudio(); newGame(); if (s) { P.pos.fromArray(s.pos); P.pos.y += .3; Object.assign(P, { hp: Math.max(30, s.hp), warm: Math.max(40, s.warm), food: Math.max(20, s.food), third: s.third }); Object.assign(G, { day: s.day, inv: s.inv, items: s.items, cards: s.cards, equip: s.equip, quest: s.quest, done: s.done, opened: s.opened, kills: s.kills, tent: s.tent, tagN: s.tagN }); s.builds.forEach(addBuild); s.tags.forEach(addTag); } calcMods(); if (P.hp > 100 + (G.mod.hp || 0)) P.hp = 100 + (G.mod.hp || 0);
  P.yaw = 2.65; P.pitch = .16; $('menu').classList.remove('on'); $('hud').classList.add('on'); G.state = 'play'; story.did = { ...s?.hints }; if (stage < 14) beginStory(stage); else freeRoam(); G.lock();
}

/* ---- vnos ---- */
const auto = new URLSearchParams(location.search).has('test'); let locked = false;
G.lock = () => { if (auto || (navigator.webdriver && /\[native code\]/.test(String(cv.requestPointerLock)))) { locked = true; return; } try { const p = cv.requestPointerLock(); p?.catch?.(() => { }); } catch { } }; G.unlock = () => { if (auto) return; if (document.pointerLockElement) document.exitPointerLock(); };
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === cv; if (!locked) { for (const k in G.keys) G.keys[k] = false; atk = false; G.rmb = false; endSwing(); if (G.state === 'play') { G.state = 'pause'; $('pause').classList.add('on'); save(); } } else { $('pause').classList.remove('on'); if (G.state === 'pause') G.state = 'play'; } });
const resume = () => { $('pause').classList.remove('on'); G.state = 'play'; G.lock(); setTimeout(() => { if (!locked && G.state === 'play') { G.state = 'pause'; $('pause').classList.add('on'); $('ph').textContent = 'The browser is not ready to lock the mouse yet. Click once more.'; } }, 400); };
addEventListener('mousemove', e => { if (!locked || G.state !== 'play') return; if (G.cine) return; const s = .0021 * (G.camera.fov / 80); P.yaw -= clamp(e.movementX, -250, 250) * s; P.pitch = clamp(P.pitch - clamp(e.movementY, -250, 250) * s, -1.45, 1.45); G.mouseT = G.t; });
let atk = false;
addEventListener('mousedown', e => { if (G.state !== 'play' || e.target !== cv) return; if (!locked) { G.lock(); return; } if (G.cine) return; if (e.button === 0) { if (G.build && !P.car) place(); else { atk = true; attack(); } } if (e.button === 2) { if (G.build) demolish(); else { G.rmb = true; startSwing(); } } }); addEventListener('mouseup', e => { if (e.button === 0) atk = false; if (e.button === 2) { G.rmb = false; endSwing(); } }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (G.state !== 'play' || G.cine) return; const s = Math.sign(e.deltaY); if (G.build) G.sel = (G.sel + s + PIECES.length) % PIECES.length; else { let i = P.weapon; do i = (i + s + 4) % 4; while (!has(i)); P.weapon = i; } }, { passive: true });
addEventListener('keydown', e => {
  const k = e.code; if (k === 'Tab' || (k === 'Space' && G.state !== 'menu')) e.preventDefault(); if (e.repeat) return; if (G.state === 'panel' && (k === 'Tab' || k === 'KeyI') || G.state === 'map' && k === 'KeyM') return ui.close(); if (G.state !== 'play') return; if (G.cine) { if (k === 'Space') skipCine(); return; } G.keys[k] = true; const n = k.startsWith('Digit') ? +k[5] - 1 : -1;
  if (n >= 0) { if (G.build) { if (n < PIECES.length) G.sel = n; } else if (n < 4) { if (has(n)) { P.weapon = n; P.cd = Math.max(P.cd, 0); sfx('build', .3); } else toast(`${WEAPONS[n].n}: craft it first (Tab → Craft).`); } }
  ({ Space: () => { if (!P.car) jump(); }, KeyE: interact, KeyQ: zipOrWeb, KeyV: () => { P.third = !P.third; }, KeyB: () => { G.build = !G.build; sfx('build', .4); }, KeyR: () => { G.rot = (G.rot + 1) % (PIECES[G.sel].free ? 8 : 4); }, KeyX: () => G.build && demolish(), KeyG: spray, KeyF: eat, KeyT: trade, KeyM: () => ui.open('map'), Tab: () => ui.open('panel'), KeyI: () => ui.open('panel'), KeyH: () => P.car && sfx('horn'), KeyN: () => toast(toggleMusic() ? 'Music on.' : 'Music off.') })[k]?.();
});
addEventListener('keyup', e => { G.keys[e.code] = false; }); addEventListener('blur', () => { for (const k in G.keys) G.keys[k] = false; }); addEventListener('beforeunload', save); setInterval(save, 15000);
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) { e.stopPropagation(); return act(b.dataset, b); } const i = e.target.closest('button')?.id; if (i === 'new') start(null); if (i === 'cont') start(sv); if (i === 'resume') resume(); if (i === 'again') { $('dead').classList.remove('on'); respawn(); G.lock(); } if (i === 'reset') { G.state = 'menu'; localStorage[KEY] = 'null'; location.reload(); } });

/* ---- interakcija ---- */
function target() {
  if (P.car) return null; let b = null, bd = 1e9; const c = (o, d, label, f) => { if (d < bd) { bd = d; b = { o, label, f }; } }, D = o => Math.hypot(o.x - P.pos.x, (o.y - P.pos.y) * 1.2, o.z - P.pos.z);
  for (const n of G.nodes) if (!n.dead && (n.kind === 'present' || n.kind === 'gold')) { if (Math.abs(n.x - P.pos.x) > 3) continue; const d = D(n); if (d < 2.6) c(n, d, 'Open present', () => openPresent(n)); }
  for (const n of G.npcs) { const d = D(n.pos); if (d < 3) c(n, d - .4, n.ped ? 'Chat' : `Talk to ${n.d.n}`, () => talk(n)); } for (const q of G.cars) { const d = D(q.pos); if (d < 3.4) c(q, d - .3, `${q.ai ? 'Borrow' : 'Drive'}: ${q.m.spec.n}`, () => enterCar(q)); }
  for (const q of G.builds) if (q.id === 'sotor') { const d = D(q); if (d < 3) c(q, d, 'Sleep until morning (you wake here if you fall)', () => { G.tent = { x: q.x + Math.sin(q.r) * 2.4, y: q.y, z: q.z + Math.cos(q.r) * 2.4 }; if (G.fight) { toast('No naps during a boss fight.', 'bad'); return; } if (!G.story) G.day = .3; P.hp = 100 + (G.mod.hp || 0); P.warm = 100; P.en = 100; P.food = Math.max(10, P.food - 18); ui.warp(); sfx('warp', .5); toast("Good morning. Today's sunrise is sponsored.", 'good'); save(); }); } return b;
}
function interact() { if (P.car) return exitCar(); if (ui.talk) return talk(ui.talk); target()?.f(); }

/* ---- zanka ---- */
ren.shadowMap.autoUpdate = false; ren.shadowMap.needsUpdate = true; let shF = 0, prev = performance.now(), acc = 0, slow = 0, fr = 0, tgT = 0, tg = null;
function step(dt) {
  document.body.classList.toggle('ui', G.state === 'panel' || G.state === 'map');
  G.dt = dt; const live = G.state === 'play' || G.state === 'dead'; if (live || G.state === 'menu' || G.state === 'panel') G.t += dt;
  if (live) { if (atk && !G.build) attack(); updateStory(dt); updateNodes(dt); updateCars(dt); updatePlayer(dt); updateEnemies(dt); updateShots(dt); updateBuilds(dt); updateTags(dt); updateNpcs(dt); updateGhost(); }
  else if (G.state !== 'pause' && G.state !== 'map') { const s = P.pos.clone(); P.vel.set(0, 0, 0); updatePlayer(dt * .999); if (G.state !== 'play') P.pos.copy(s); updateNpcs(dt); if (G.state === 'menu') updateCars(dt); }
  updateParticles(dt); updateWorld(dt, P.pos); if (!live || !storyCam(dt)) updateCamera(dt); updateAudio(P.car ? 0 : P.vel.length(), P.car); updateVoice(dt);
  if (live) { if ((tgT -= dt) < 0) { tgT = .1; tg = target(); } updateUI(dt, P.car || ui.talk || G.cine || !tg ? '' : `<kbd>E</kbd> ${tg.label}`); }
}
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - prev) / 1000; prev = now; step(Math.min(.05, raw)); ren.shadowMap.needsUpdate = ++shF % 2 === 0; renderFrame(Math.min(.05, raw));
  // samodejna prilagoditev ločljivosti
  acc += raw; fr++; if (acc > 3) { const f = fr / acc; G.fps = f; if (f < 42 && f > 5 && pr > .7 && document.hasFocus()) { if (++slow > 1) { pr = Math.max(.7, pr - .2); size(); slow = 0; } } else slow = 0; acc = 0; fr = 0; }
}
step(.016); await warmUp(prebuild(), f => { if (bar) bar.style.width = 85 + f * 15 + '%'; });
for (let i = 0; i < 2; i++) { step(.016); renderFrame(.016); await new Promise(r => setTimeout(r)); } prev = performance.now(); $('load').remove(); G.ready = true; requestAnimationFrame(frame);
window.GAME = { G, P, step, V, start, spawnEnemy, giveCard, addBuild, ren, renderFrame, attack, startSwing, endSwing, jump, zipOrWeb, enterCar, exitCar, spray, place, updateGhost, ui, act, talk, trade, target, burst, story, voice, get track() { return track; }, L, beginStory, skipCine, freeRoam, hurtEnemy, eat };
window.GAME.ready = true;
}
boot().catch(e => { console.error(e); const l = $('load'); if (l) l.textContent = 'XAS4AS could not start: ' + e.message; });
