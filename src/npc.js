import { G, V, H, angDiff, pick, rr, PITCH, burst, NEON } from './core.js';
import { makeRig, animRig, SPECIES, HATS } from './models.js';
import { sfx, nextTrack, voice, sayAt } from './audio.js';
import { toast, ev, ui } from './ui.js';
import { P, maxHp } from './player.js';
import { giveCard, can, pay, RES } from './items.js';
import { TAGLIFE } from './build.js';
import { L } from './level.js';

const NPC = [
  { n: 'Mrs. Breda', sub: 'capybara, brews mulled wine on a car battery', at: [9.5, 12.5], v: ['n1'], look: { sp: 'kapibara', jacket: '#7a2340', neon: '#ffc23d', hat: 'kapa' }, say: ['The wine is 14 percent alcohol and 230 volts. Sip slowly.', 'My husband was an engineer. Now he is a heater. A very warm man.', 'If the fridge rings, do not answer. That is OLYMPUS.'], t: { c: { blago: 1 }, l: 'Mulled wine', f: () => { P.warm = 100; P.food = Math.min(100, P.food + 25); P.hp = Math.min(maxHp(), P.hp + 40); toast('You feel warm. Your left eye now shows the time in Tokyo.', 'good'); } } },
  { n: 'Baron Raccoon', sub: 'ichor collector, officially dead three times', at: [-12, 9], v: ['n2', 'n3'], look: { sp: 'rakun', jacket: '#3b2466', neon: '#ff5ad0', hat: 'vizir' }, say: ['The gods bleed gold. I own a sieve. We are business partners.', 'These cards are not stolen. They just changed owners very quickly.', 'I had nine lives. I rent them out.'], t: { c: { ihor: 4 }, l: 'Random tier II SD card', f: () => giveCard(1) } },
  { n: 'Father Frost.exe', sub: 'penguin, a backup of Father Frost from 2041', at: [4, -14.5], spot: 'frost', v: ['n4'], look: { sp: 'pingvin', jacket: '#c4163a', neon: '#33d6ff', hat: 'bozicna', bulk: 1.25 }, say: ['HO. HO. Error 404: third ho not found.', 'I have a list of who was nice. It contains one toaster.', 'They sold the North Pole. It is a car park now.'], t: { c: { hrana: 2 }, l: 'Swap cookies for a gift', f: () => { const k = pick(['blago', 'kovina', 'neon', 'les']), q = k === 'neon' ? 5 : 9; G.inv[k] += q; toast(`Gift: ${q} × ${RES[k][0].toLowerCase()}. The wrapping apologises.`, 'good'); sfx('gift'); if (Math.random() < .3) giveCard(); } } },
  { n: 'DJ Badger', sub: 'badger, runs a radio station with one listener', at: [-6, -13.5], look: { sp: 'jazbec', jacket: '#14342c', neon: '#1effa8', hat: 'slusalke' }, dance: 1, say: ['This is Radio Burrow. Today we play the song. That song.', 'My listener is called Marjan. Hello, Marjan.', 'The bass is so deep that a Cyclops lives in it.'], t: { c: {}, l: 'Change the song', f: () => { nextTrack(); toast('Radio Burrow: ' + ['Shchedryk 2099', 'Jingle Bells in Minor', 'Silent Night, Silent Server'][track]); } } },
  { n: 'Sister Twig', sub: 'owl, worships the last working traffic light', at: [15, -3], spot: 'twig', v: ['n6'], look: { sp: 'sova', jacket: '#d8d2c4', neon: '#ff2b4e', hat: 'brez' }, say: ['Red is patience. Green is salvation. Amber is doubt.', 'Your graffiti fades. Everything fades. Except twigs. Twigs stay.', 'The traffic light told me to wait. That was in 2087.'], t: { c: { neon: 2 }, l: 'Blessing: refresh graffiti', f: () => { G.tags.forEach(t => t.life = TAGLIFE); toast(G.tags.length ? 'All your tags last 10 minutes again.' : 'You have no tags. The blessing hit a pigeon.', G.tags.length ? 'good' : 'bad'); } } },
  { n: 'Tim Threequarters', sub: 'rabbit, 75% mechanic, 25% missing parts', at: [156, 38], face: Math.PI, v: ['n5'], look: { sp: 'zajec', jacket: '#31446b', neon: '#ffc23d', hat: 'kapa' }, say: ['A car from 1936 has no software. That is why it still works.', 'I traded my left leg for a carburettor. Good deal.', 'If it rattles, it is alive. If it does not, it is electric. Yuck.'], t: { c: { kovina: 5 }, l: 'Fresh cabriolet, kerbside', f: () => { const c = G.cars.find(q => q.type === 'kadilak' && !q.ai && q !== P.car); if (c) { const s = L.spots.car; c.pos.set(s.x, 0, s.z); c.vel.set(0, 0, 0); c.yaw = s.yaw; c.f = 0; c.set = false; burst(c.pos, '#ffc23d', 60, 6); toast('Your cabriolet is by the road. The key is in your head.', 'good'); } } } },
];
export function initNpcs() {
  for (const d of NPC) { const x = d.at[0], z = d.at[1], r = makeRig(d.look); G.scene.add(r.root); r.root.position.set(x, .08, z); G.npcs.push({ d, r, pos: V(x, .08, z), yaw: d.face ?? Math.atan2(x, z), home: d.face ?? Math.atan2(x, z), i: 0 }); }
  const sp = Object.keys(SPECIES), hats = Object.keys(HATS); for (let i = 0; i < 18; i++) { const r = makeRig({ sp: sp[i % 8], jacket: pick(['#a5162f', '#1d4e7a', '#6a4a8c', '#2f6b4a', '#c98a2c', '#3a3d4c']), neon: pick(NEON), hat: hats[i % 5], scale: rr(.85, 1.08) }); G.scene.add(r.root); const b = [(i % 5) - 2, (i / 5 | 0) - 1]; G.npcs.push({ ped: 1, r, b, c: 0, dir: i % 2 ? 1 : -1, pos: V(b[0] * PITCH + rr(-18, 18), .08, b[1] * PITCH + 20.2), yaw: 0, sp: rr(1.3, 2.1) }); }
}
// med zgodbo stojita Father Frost in Sister Twig ob poti, sicer na trgu
export function placeNpcs(st) { for (const n of G.npcs) if (n.d?.spot) { const s = st && L.spots[n.d.spot], x = s ? s.x : n.d.at[0], z = s ? s.z : n.d.at[1]; n.pos.set(x, s ? H(x, z) : .08, z); n.home = n.yaw = s ? s.yaw : Math.atan2(x, z); n.r.root.position.copy(n.pos); } }
const CORN = [[20.2, 20.2], [20.2, -20.2], [-20.2, -20.2], [-20.2, 20.2]];
export function updateNpcs(dt) {
  for (const n of G.npcs) {
    const dx = P.pos.x - n.pos.x, dz = P.pos.z - n.pos.z, d = Math.hypot(dx, dz); n.r.root.visible = d < 130; if (d > 150) continue; n.bub = Math.max(0, (n.bub || 0) - dt); let sp = 0, ty = n.yaw;
    if (n.ped) { if (n.bub > 0 && d < 5) ty = Math.atan2(dx, dz); else { const t = CORN[n.c], ex = n.b[0] * PITCH + t[0] - n.pos.x, ez = n.b[1] * PITCH + t[1] - n.pos.z, l = Math.hypot(ex, ez), panic = G.enemies.some(e => Math.hypot(e.pos.x - n.pos.x, e.pos.z - n.pos.z) < 12); sp = n.sp * (panic ? 3.4 : 1); if (l < .6) n.c = (n.c + n.dir + 4) % 4; else { ty = Math.atan2(ex, ez); n.pos.x += ex / l * sp * dt; n.pos.z += ez / l * sp * dt; } } }
    else ty = d < 7 ? Math.atan2(dx, dz) : n.home ?? ty;
    n.yaw += angDiff(n.yaw, ty) * (1 - Math.exp(-6 * dt)); n.r.root.position.copy(n.pos); n.r.root.rotation.y = n.yaw; animRig(n.r, dt, { speed: sp, dance: n.d?.dance && d > 5, talk: n.bub > 0 || ui.talk === n });
  }
  if (ui.talk && Math.hypot(ui.talk.pos.x - P.pos.x, ui.talk.pos.z - P.pos.z) > 4.5) ui.endTalk();
}
// povedo na glas; besedilo le, če so vklopljeni podnapisi. Radio in zgodba imata prednost.
let pv = 0; const speak = (n, id) => { if (voice.id || voice.busy) return; n.bub = 4; sayAt(n.pos, id); };
export function talk(n) {
  sfx('pick', .5); if (n.ped) { n.bub = 3; speak(n, 'p' + (pv++ % 4 + 1)); return; }
  if (n.d.v) speak(n, n.d.v[n.i % n.d.v.length]); n.i++; if (G.story) { n.bub = Math.max(n.bub || 0, 1.5); return; } ui.startTalk(n, G.sub ? n.d.say[(n.i - 1) % n.d.say.length] : ''); ev('talk');
}
export function trade() { const n = ui.talk; if (!n) return false; const t = n.d.t; if (!can(t.c)) { sfx('deny'); toast('Not enough resources for this trade.', 'bad'); return true; } pay(t.c); t.f(); ev('trade'); ui.startTalk(n, G.sub ? n.d.say[n.i % 3] : ''); return true; }
