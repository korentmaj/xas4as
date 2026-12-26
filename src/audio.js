import { G, clamp } from './core.js';
import { snd } from './assets.js';
import { LINES } from './lines.js';
// Glasba in zvoki nastanejo sproti (WebAudio, melodije so v javni lasti), glasovi zgodbe so posnetki s filtrom za vsakega govorca.
// Pot: glasba → duck → master, učinki → master, glas → master; master = kompresor → limiter → mehka omejitev (nikoli čez 0 dB).
let ac, off = false, out, mus, duck, fxb, vox, eng, wind, nb, RV = {}, TR = [], mdl, musOn = true, duckT = 0, revN = 0;
export let track = 0;
const N = m => 440 * 2 ** ((m - 69) / 12), rnd = (a, b) => a + Math.random() * (b - a), live = () => ac && (off || ac.state === 'running');

/* ---- gradniki ---- */
const gn = v => { const g = ac.createGain(); g.gain.value = v; return g; };
const bq = (type, f, q = .7, g = 0) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.automationRate = 'k-rate'; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };
const dl = (t, max = 1) => { const d = ac.createDelay(max); d.delayTime.value = t; return d; };
const pn = v => { const p = ac.createStereoPanner(); p.pan.value = v; return p; };
const sh = (f, r = 1) => { const w = ac.createWaveShaper(), n = 2049, c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = f((i / (n - 1) * 2 - 1) * r); w.curve = c; return w; };
const ch = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[n.length - 1]; };
const osc = (t, d, type, f, dst, det = 0) => { const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.detune.value = det; o.connect(dst); o.start(t); o.stop(t + d); return o; };
const env = (t, v, a, d, dst) => { const g = ac.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setTargetAtTime(0, t + a, d / 4.5); g.connect(dst); return g; };
const comp = (th, ra, at, re, kn = 6) => { const c = ac.createDynamicsCompressor(); c.threshold.value = th; c.ratio.value = ra; c.attack.value = at; c.release.value = re; c.knee.value = kn; return c; };
// sintetični odmev: šum z eksponentnim upadom, vedno temnejši; slaps = razločni odboji (mestni zvočniki)
function rev(len, dark, pre, slaps = []) {
  const sr = ac.sampleRate, n = len * sr | 0, b = ac.createBuffer(2, n, sr), c = ac.createConvolver(), fill = () => { for (let k = 0; k < 2; k++) { const d = b.getChannelData(k); let y = 0; for (let i = pre * sr | 0; i < n; i++) { const u = i / n, a = clamp(1 - dark * (.35 + u * .6), .02, 1); y += a * (Math.random() * 2 - 1 - y); d[i] = y * Math.exp(-6.2 * u) * Math.min(1, (i - pre * sr) / (.012 * sr)); } for (const [t, v, p] of slaps) { const o = (t + k * .004) * sr | 0; for (let i = 0; i < 90; i++) d[o + i] += (Math.random() * 2 - 1) * v * (1 - i / 90) * (k ? 1 + p : 1 - p); } } c.buffer = b; };
  off ? fill() : setTimeout(fill, 90 * ++revN); return c;
}
const noiseSrc = (t, d) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; s.start(t, Math.random() * 2.5); if (d) s.stop(t + d); return s; };

export function initAudio(ctx) {
  if (ac && !ctx) { if (ac.state === 'suspended' && !paus) ac.resume(); return; }
  last = {}; recent = []; off = !!ctx; ac = ctx || new AudioContext({ latencyHint: 'interactive' }); if (!off) ac.resume();
  out = gn(.8); const cp = comp(-16, 2.5, .006, .18, 10), li = comp(-4, 20, .001, .09, 0), pre = gn(.5), clip = sh(x => { const a = Math.abs(x), k = .78; return Math.sign(x) * (a < k ? a : k + (.96 - k) * Math.tanh((a - k) / (.96 - k))); }, 2);
  ch(out, bq('highpass', 28), cp, li, pre, clip, ac.destination);
  mus = gn(musOn ? .24 : 0); duck = gn(1); ch(mus, duck, out); fxb = gn(.75); fxb.connect(out); vox = gn(1); vox.connect(out);
  nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const rv = (k, c, hp, v, dst) => { RV[k] = gn(1); ch(RV[k], bq('highpass', hp), c, gn(v), dst); };
  rv('city', rev(3.6, .75, .06, [[.17, 5, -.7], [.29, 4, .7], [.43, 2.5, -.4]]), 260, .9, vox); rv('glow', rev(3.2, .25, .03), 500, .8, vox); rv('room', rev(1.1, .55, .008), 220, .7, vox);
  rv('fx', rev(2.2, .7, .02, [[.12, 3, .5]]), 120, .7, fxb); rv('mus', rev(2.6, .55, .02), 240, .75, mus);
  mdl = gn(1); { const a = dl(.27), b = dl(.27), f = gn(.38), l = bq('lowpass', 3200); ch(mdl, l, a, b, f, l); ch(a, pn(-.7), gn(.5), mus); ch(b, pn(.7), gn(.5), mus); }
  // veter: nizko bučanje, žvižg, snežni pršec
  const w = (type, f, q, pan) => { const b = bq(type, f, q), g = gn(0); ch(noiseSrc(0), b, g, pn(pan), fxb); return { f: b, g }; }; wind = { lo: w('lowpass', 220, .5, 0), l: w('bandpass', 500, 1.6, -.6), r: w('bandpass', 620, 1.6, .6), hiss: w('highpass', 5200, .5, 0) };
  // motor: dva oscilatorja in sub skozi grobost, plin odpira filter; sesanje zraka
  { const o = ac.createOscillator(), o2 = ac.createOscillator(), o3 = ac.createOscillator(), f = bq('lowpass', 300, 1.2), g = gn(0), lum = gn(.75), lfo = ac.createOscillator(), lg = gn(.25), air = bq('bandpass', 900, .8), ag = gn(0), mix = gn(.5); o.type = 'sawtooth'; o2.type = 'square'; o3.type = 'sine'; ch(o, mix); ch(o2, mix); ch(mix, sh(x => Math.tanh(x * 2.6 + .25) - .24), lum, f, g, fxb); ch(o3, gn(.6), g); ch(lfo, lg, lum.gain); ch(noiseSrc(0), air, ag, fxb); for (const q of [o, o2, o3, lfo]) q.start(); eng = { o, o2, o3, lfo, f, g, air, ag }; }
  TR = PLAY.map((p, i) => { const g = gn(i === track ? 1 : 0), s = gn(i === track ? 1 : 0), pump = gn(1), dv = gn(1), rv = gn(1); g.connect(mus); pump.connect(g); ch(dv, s); ch(rv, s); const r = { p, g, s, pump, dl: gn(1), rv: gn(1), next: ac.currentTime + .15, step: 0, till: i === track ? 1e9 : 0 }; ch(r.dl, gn(1), mdl); ch(r.rv, RV.mus); r.fades = [g, r.dl, r.rv]; for (const q of [r.dl, r.rv]) q.gain.value = i === track ? 1 : 0; return r; });
  if (!off) { setInterval(sched, 60); document.addEventListener('visibilitychange', () => { document.hidden ? ac.suspend() : paus || ac.resume(); }); (async () => { for (const id of [...FXS.keys(), ...Object.keys(LINES).slice(0, 4)]) await load(id); })(); }
}

/* ---- glasba ---- */
// bus T: g = suho, pump = dihanje ob bobnu, dl = odmev ping-pong, rv = dvorana
const bell = (T, t, m, v, d = 1.1, pan = 0) => { const p = pn(pan), g = env(t, v, .003, d, p), f = N(m), mg = ac.createGain(); p.connect(T.g); ch(p, gn(.35), T.dl); ch(p, gn(.5), T.rv); const c = osc(t, d * 1.6, 'sine', f, g); mg.gain.setValueAtTime(f * 2.2, t); mg.gain.setTargetAtTime(0, t, d / 9); osc(t, d, 'sine', f * 3.01, mg); mg.connect(c.frequency); osc(t, d * 1.2, 'sine', f * 2.003, ch(gn(.25), g)); };
const pluck = (T, t, m, v, cut = 3200, d = .24, pan = 0, type = 'sawtooth') => { const p = pn(pan), g = env(t, v, .004, d, p), f = bq('lowpass', cut, 3); f.frequency.setValueAtTime(cut, t); f.frequency.setTargetAtTime(cut * .15, t, d / 3); f.connect(g); p.connect(T.g); ch(p, gn(.3), T.dl); ch(p, gn(.18), T.rv); osc(t, d * 1.5, type, N(m), f, -8); osc(t, d * 1.5, type, N(m), f, 9); };
const pad = (T, t, ms, d, v, cut = 1100, a = .35, vow = 0) => { const g = ac.createGain(), f = bq('lowpass', cut, .8); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - .1)); g.gain.linearRampToValueAtTime(0, t + d + .5); f.frequency.setValueAtTime(cut * .5, t); f.frequency.linearRampToValueAtTime(cut, t + d * .6); if (vow) { f.connect(ch(bq('bandpass', 620, 2.2), g)); f.connect(ch(bq('bandpass', 1080, 3), gn(.8), g)); f.connect(ch(gn(.25), g)); } else f.connect(g); g.connect(T.pump); ch(g, gn(.35), T.rv); const L = pn(-.6), R = pn(.6); for (const p of [L, R]) p.connect(f); f.channelCount = 2; for (const m of ms) { osc(t, d + .55, 'sawtooth', N(m), L, -7); osc(t, d + .55, 'sawtooth', N(m), R, 7); } };
const bass = (T, t, m, d, v, cut = 700, drv = 0) => { const g = env(t, v, .005, d, T.pump), f = bq('lowpass', cut, 4), s = drv ? sh(x => Math.tanh(x * (1 + drv * 3)) * .8) : gn(1); f.frequency.setValueAtTime(cut, t); f.frequency.setTargetAtTime(cut * .22, t, d / 3); ch(f, s, g); osc(t, d * 1.5, 'sawtooth', N(m), f); osc(t, d * 1.5, 'square', N(m), f, 6); osc(t, d * 1.5, 'sine', N(m), ch(gn(.7), g)); };
const kick = (T, t, v = .8, deep = 46) => { const g = env(t, v, .002, .3, T.g), o = osc(t, .4, 'sine', 170, g); o.frequency.exponentialRampToValueAtTime(deep, t + .07); hit(T.g, t, .012, 'highpass', 2500, v * .25); T.pump.gain.setValueAtTime(.35, t); T.pump.gain.linearRampToValueAtTime(1, t + .22); };
const hit = (dst, t, d, type, f, v, q = .7, to = 0, pan = 0) => { const b = bq(type, f, q), p = pan ? pn(pan) : 0, g = env(t, v, .0015, d, p || dst); if (p) p.connect(dst); if (to) { b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); } ch(noiseSrc(t, d * 1.6), b, g); return g; };
const snare = (T, t, v) => { ch(hit(T.g, t, .16, 'bandpass', 2300, v, .5), gn(.5), T.rv); const g = env(t, v * .7, .002, .1, T.g); osc(t, .15, 'triangle', 200, g).frequency.exponentialRampToValueAtTime(130, t + .1); };
const hat = (T, t, v, d = .035) => hit(T.g, t, d, 'highpass', 8200, v, .7, 0, .25);
const tom = (T, t, m, v) => { const g = env(t, v, .003, .42, T.g), o = osc(t, .6, 'sine', N(m) * 1.9, g); o.frequency.exponentialRampToValueAtTime(N(m), t + .09); ch(g, gn(.5), T.rv); hit(T.g, t, .05, 'lowpass', 900, v * .7); };
const O = 0, MOT = [70, O, 69, 70, 67, O]; // Ščedrik: štirje toni v ponavljanju
const JB = [64, 64, 64, O, 64, 64, 64, O, 64, 67, 60, 62, 64, O, O, O, 65, 65, 65, 65, 65, 64, 64, 64, 67, 67, 65, 62, 60, O, O, O], SN = [67, 69, 67, 64, O, O, 67, 69, 67, 64, O, O, 74, O, 74, 71, O, O, 72, O, 72, 67, O, O, 69, O, 69, 72, 71, 69, 67, 69, 67, 64, O, O];
const CB = [[55, 58, 62, 67], [53, 57, 60, 65], [51, 55, 58, 63], [50, 54, 57, 62]], CTR = [[74, O, O, 72, O, O], [72, O, O, 69, O, O], [70, O, O, 67, O, O], [69, O, O, 66, O, 69]];
const PLAY = [
  (T, t, s) => { // 0: Ščedrik 2099, gradnja v osmih delih po štiri takte
    const d = 60 / 330, i = s % 6, bar = s / 6 | 0, sec = (bar / 4 | 0) % 8, b = bar % 4, m = MOT[i], r = [43, 41, 39, 38][b], big = sec === 3 || sec > 5, brk = sec === 4;
    if (m) { bell(T, t, m + (big ? 12 : 0), .2, .7, i ? .25 : -.25); if (sec > 1 && !brk) pluck(T, t, m, .07, 2600, .2, .3); if (big) pluck(T, t, m + 7 * (i === 0), .05, 4200, .2, -.4, 'square'); }
    if (i === 0) pad(T, t, CB[b], d * 6, brk ? .055 : .04, brk ? 1500 : 900 + sec * 130); if (sec > 2 && CTR[b][i]) bell(T, t, CTR[b][i] + (brk ? 12 : 0), .13, 1.6, -.35);
    if (sec > 0 && !brk) { if (i % 2 === 0 || sec > 1) bass(T, t, r - 12 + (i % 2 ? 12 : 0), .17, i % 2 ? .13 : .24, 500 + sec * 60); } else if (i === 0) bass(T, t, r - 12, d * 5, .2, 260);
    if (sec > 1 && !brk) { if (i === 0 || big && i === 4) kick(T, t, .7); if (i === 3) snare(T, t, .3); } if (sec > 0 && !brk) hat(T, t, i % 2 ? .1 : .055); if (sec === 5 && b === 3) snare(T, t, .06 + i * .04); if (i === 0 && b === 0 && big) hit(T.g, t, 1.4, 'highpass', 5000, .13); return d; },
  (T, t, s) => { // 1: Jingle Bells v molu, synthwave
    const d = 60 / 118 / 2, i = s % 8, bar = s >> 3, sec = (bar >> 3) % 4, m = JB[(s >> 1) % 32], q = { 64: 63, 69: 68 }[m] || m, c = (s >> 4) % 4, r = [36, 36, 41, 43][c];
    if (m && s % 2 === 0) { pluck(T, t, q, .12, 3400, .34, -.12, 'square'); bell(T, t, q + 12, .09, .6, .2); if (sec > 1) pluck(T, t, q + 12, .05, 5000, .25, .35); } if (s % 16 === 0) pad(T, t, [[48, 51, 55, 58], [48, 51, 55, 60], [53, 56, 60, 63], [55, 59, 62, 65]][c], d * 16, .045, 1000 + sec * 300);
    bass(T, t, r + (s % 2 ? 12 : 0), .2, .22, 620 + (s % 4) * 90); if (i % 2 === 0 && (sec || i % 4 === 0)) kick(T, t, i % 4 ? .5 : .72); if (i % 4 === 2) snare(T, t, .3); hat(T, t, s % 2 ? .12 : .05, s % 2 ? .06 : .03); hat(T, t + d * .56, .035); if (sec % 2) pluck(T, t + d / 2, [60, 63, 67, 72][s % 4] + (c === 2 ? 5 : c === 3 ? 7 : 0), .03, 2400, .14, i % 2 ? .6 : -.6); return d; },
  (T, t, s) => { // 2: Sveta noč, glasbena skrinjica v snegu
    const d = 60 / 84 / 1.5, m = SN[s % 36], i = s % 6, c = (s / 6 | 0) % 6, b = [48, 48, 43, 48, 41, 48][c], v = (s / 36 | 0) % 2;
    if (m) { bell(T, t + rnd(0, .012), m + 12, .15, 1.7, .15); if (v) pluck(T, t, m, .06, 1400, .9, -.2, 'triangle'); } if (i === 0) { pad(T, t, [b, b + 7, b + 12, b + 16], d * 6, .05, 820, .6); bass(T, t, b - 12, d * 5, .17, 240); } if (i % 2 === 0) bell(T, t, b + [12, 19, 24][i / 2], .045, 1.3, -.45); if (i === 3) hit(T.g, t, .3, 'highpass', 6500, .02); return d; },
  (T, t, s) => { // 3: boss, Ščedrik v d-molu, nizek in grob
    const d = 60 / 372, i = s % 6, bar = s / 6 | 0, sec = (bar >> 3) % 4, b = bar % 8, m = MOT[i] && MOT[i] - 5, r = [26, 26, 26, 27, 26, 26, 24, 25][b] + (sec === 2 ? 1 : 0), up = sec === 2 ? 1 : 0;
    bass(T, t, r + 12, .15, [.34, .15, .2, .3, .15, .22][i], 520 + sec * 130, 1.6); if (m) { pluck(T, t, m + up - 12, .11, 1900, .16, -.3); pluck(T, t, m + up, .1, 3000 + sec * 500, .16, .3, 'square'); if (sec % 2) bell(T, t, m + up + 12, .12, .4, i ? .4 : -.4); }
    if (i === 0) { kick(T, t, .9, 40); if (b % 2 === 0) pad(T, t, [r + 24, r + 31, r + 36, r + 39], d * 12, .075, 2200, .12, 1); } if (i === 3) { kick(T, t, .6, 40); snare(T, t, .38); } hat(T, t, i % 3 ? .06 : .12); if (i === 4 || b === 7) tom(T, t, 45 - i, .34); if (b % 4 === 3 && (i === 0 || i === 3)) pluck(T, t, r + 36 + (i ? 6 : 0), .16, 1500, .5, 0); if (b === 0 && i === 0) { hit(T.g, t, 1.8, 'highpass', 3800, .16); tom(T, t, 31, .6); } if (b === 6 && i === 0) { const g = ac.createGain(), f = bq('bandpass', 400, 1.5); g.gain.setValueAtTime(.001, t); g.gain.exponentialRampToValueAtTime(.16, t + d * 12); g.gain.linearRampToValueAtTime(0, t + d * 12 + .03); f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + d * 12); ch(noiseSrc(t, d * 12 + .05), f, g, T.g); } return d; },
  (T, t, s) => { // 4: zora, isti štirje toni, a v duru
    const d = 60 / 236, i = s % 6, bar = s / 6 | 0, sec = Math.min(3, bar >> 3), b = bar % 4, m = MOT[i], r = [39, 41, 43, 34][b], c = [[51, 58, 63, 67], [53, 57, 60, 65], [55, 58, 62, 67], [53, 58, 62, 65]][b];
    if (i === 0) { pad(T, t, c, d * 6, .06, 1300 + sec * 260, .5); bass(T, t, r, d * 5, .22, 300); if (sec > 1) kick(T, t, .32, 50); } if (m && (sec !== 1 || b < 2)) bell(T, t, m + (sec > 1 ? 12 : 0), .13, 1.4, i ? .25 : -.25); if (sec) pluck(T, t, c[[0, 2, 1, 3, 2, 1][i]] + 12, .035, 1700, .5, i % 2 ? .5 : -.5, 'triangle');
    if (sec > 1 && (i === 0 || i === 3)) pluck(T, t, [[79, 77], [77, 75], [74, 75], [77, 74]][b][i / 3], .1, 1800, .9, 0, 'triangle'); if (sec > 1 && i % 2) hat(T, t, .03); return d; }];
function sched(until) {
  if (!live()) return; const now = ac.currentTime, h = until > 0 ? until : now + .22;
  for (const T of TR) { if (now > T.till) continue; if (T.next < now) T.next = now + .03; while (T.next < h && T.next < T.till) T.next += T.p(T, T.next, T.step++); }
}
// 0..4: Ščedrik, Jingle v molu, Sveta noč, boss, zora. Mehak prehod.
export function setTrack(i) {
  i = (i % 5 + 5) % 5; if (i === track) return; const a = TR[track], b = TR[i], sl = i === 4 || track === 4 ? 4 : 2; track = i; if (!ac) return; const t = ac.currentTime, to = (T, v, d) => T.fades.forEach(g => { g.gain.cancelAndHoldAtTime(t); g.gain.linearRampToValueAtTime(v, t + d); });
  if (t > b.till) { b.step = 0; b.next = t + .1; } b.till = 1e9; to(b, 1, sl * .6); a.till = t + sl; to(a, 0, sl);
}
export const nextTrack = () => setTrack(track < 2 ? track + 1 : 0); // DJ: samo 0..2
export const toggleMusic = () => { musOn = !musOn; if (mus) mus.gain.setTargetAtTime(musOn ? .24 : 0, ac.currentTime, .08); return musOn; };

/* ---- učinki ---- */
let last = {}, recent = []; // isti učinek največ na 30 ms, skupaj največ 6 na 250 ms
// sfx(ime, glasnost, pos?) – pos {x,z} doda smer in razdaljo
export function sfx(n, v = 1, pos) {
  if (!live()) return; const t = ac.currentTime + .003; if (t - (last[n] ?? -1) < .03) return; recent = recent.filter(u => t - u < .25); if (recent.length > 5 && n !== 'boom' && n !== 'die') return; recent.push(t); last[n] = t; const o = gn(v), k = rnd(.94, 1.06), w = gn(0); let dst = fxb; if (pos && G.camera) { const c = G.camera, dx = pos.x - c.position.x, dz = pos.z - c.position.z, D = Math.hypot(dx, dz), e = c.matrixWorld.elements; dst = pn(D > .5 ? clamp((dx * e[0] + dz * e[2]) / D, -1, 1) * .8 : 0); dst.connect(fxb); o.gain.value = v / (1 + (D / 14) ** 1.5); } o.connect(dst); ch(o, w, RV.fx);
  const T = (m, d, ty, g, sl = 0, dt = 0, a = .003) => { const q = osc(t + dt, d * 1.3, ty, N(m) * k, env(t + dt, g, a, d, o)); if (sl) q.frequency.exponentialRampToValueAtTime(N(m + sl) * k, t + dt + d); }, Z = (d, f, g, ty = 'highpass', to = 0, dt = 0, q = .8) => hit(o, t + dt, d, ty, f * k, g, q, to && to * k), R = x => { w.gain.value = x; }, grit = (n, sp, f, g) => { for (let i = 0; i < n; i++) Z(rnd(.008, .03), rnd(f * .6, f * 1.7), g * rnd(.4, 1), 'bandpass', 0, rnd(0, sp), 2.5); };
  ({
    // mreža: tlesk ventila, žvižg niti, napeta struna
    thwip: () => { Z(.018, 5200, .5, 'highpass'); Z(.15, 1800, .5, 'bandpass', 7800, .008, 1.4); T(91, .1, 'triangle', .12, -22); T(62, .28, 'sawtooth', .035, .6, .07); T(74.1, .22, 'sine', .07, -1, .08); R(.12); },
    swish: () => { Z(.2, 700, .7, 'bandpass', 3600, 0, 1.2); Z(.1, 5200, .1, 'highpass', 0, .05); },
    // udarec: klik, telo, sub, drobci, kovinski rob
    hit: () => { Z(.012, 3800, .55); Z(.1, 1300, .65, 'lowpass', 180); T(45, .17, 'sine', .75, -20); T(57, .07, 'square', .13, -14); T(86, .16, 'triangle', .05, -.4); T(93.3, .11, 'sine', .04); grit(5, .11, 3000, .22); R(.16); },
    chop: () => { Z(.015, 2600, .6, 'bandpass'); Z(.07, 1100, .5, 'bandpass', 500); T(57, .1, 'triangle', .45, -12); T(64, .05, 'square', .06, -5); grit(6, .16, 2200, .3); R(.1); },
    pick: () => { [76, 83, 88].forEach((m, i) => { T(m, .3, 'sine', .2 - i * .04, 0, i * .06); T(m + 12, .16, 'triangle', .05, 0, i * .06); }); R(.35); },
    gift: () => { [72, 76, 79, 84, 88].forEach((m, i) => { T(m, .5, 'triangle', .17, 0, i * .07); T(m + 12.03, .4, 'sine', .07, 0, i * .07); }); grit(8, .6, 7500, .06); R(.5); }, card: () => { [60, 67, 72, 79, 84].forEach((m, i) => T(m, .18, 'square', .1, 0, i * .045)); Z(.3, 2000, .08, 'bandpass', 9000); R(.3); },
    hurt: () => { Z(.02, 2500, .4); Z(.2, 700, .6, 'lowpass', 140); T(43, .25, 'sawtooth', .22, -9); T(38, .3, 'sine', .55, -10); T(80, .3, 'sine', .035, -.3, .04); R(.1); }, shoot: () => { Z(.02, 4500, .5); T(86, .2, 'square', .13, -32); T(79, .16, 'sawtooth', .1, -26); T(48, .12, 'sine', .5, -16); Z(.22, 5000, .16, 'bandpass', 1400); grit(5, .2, 6500, .12); R(.25); },
    boom: () => { Z(.03, 3000, .8); Z(1, 1500, 1, 'lowpass', 50); T(40, .9, 'sine', 1, -20); T(33, .5, 'triangle', .4, -9, .02); grit(9, .7, 1800, .35); Z(.9, 260, .5, 'bandpass', 90, .08); R(.6); },
    build: () => { T(43, .1, 'sine', .5, -8); Z(.05, 1500, .5, 'bandpass'); T(67, .12, 'triangle', .13, 0, .08); T(74, .16, 'sine', .1, 0, .13); Z(.03, 3500, .25, 'bandpass', 0, .08); R(.1); },
    scream: () => { T(86, .75, 'sawtooth', .1, -9, 0, .04); T(87.4, .75, 'square', .06, -7, 0, .04); T(93.6, .6, 'sawtooth', .05, -14, .05, .05); Z(.7, 3200, .3, 'bandpass', 1500, 0, 3); R(.5); },
    roar: () => { const s = ch(gn(1), sh(x => Math.tanh(x * 3) * .5), bq('lowpass', 1300), o), g = env(t, .8, .07, .95, s), l = osc(t, 1.3, 'sawtooth', 31, gn(.45)); const am = gn(.6); l.connect(ch(gn(.4), am.gain)); am.connect(g); for (const [m, d] of [[36, 0], [37.3, -8], [29, 12], [43.4, 0]]) osc(t, 1.3, 'sawtooth', N(m) * k, am, d).frequency.exponentialRampToValueAtTime(N(m - 8) * k, t + 1.1); Z(.9, 700, .55, 'bandpass', 260, .02, 1.2); T(30, .8, 'sine', .5, -5); R(.45); },
    glide: () => { Z(.5, 260, .5, 'bandpass', 1500); Z(.07, 900, .5, 'lowpass', 200); Z(.35, 3000, .1, 'highpass', 0, .06); }, spray: () => { for (let i = 0; i < 3; i++) Z(.03, 1900 + i * 300, .2, 'bandpass', 0, i * .05, 4); Z(.75, 5200, .22, 'highpass', 0, .14); }, warp: () => { T(40, .9, 'sawtooth', .1, 40); T(52, .9, 'sine', .2, 36); T(59, .9, 'triangle', .1, 33, .05); Z(.9, 300, .3, 'bandpass', 7000, 0, 2); R(.7); }, deny: () => { T(50, .09, 'square', .1, -1); T(47, .15, 'square', .1, -2, .1); },
    horn: () => { [0, .18, .36, .72, .9, 1.08].forEach(q => { T(64, .15, 'square', .09, 0, q, .01); T(68, .15, 'sawtooth', .07, 0, q, .01); }); R(.25); }, die: () => { [64, 60, 55, 48].forEach((m, i) => { T(m, .8, 'sawtooth', .1, -2, i * .24, .02); T(m - 12, .9, 'sine', .22, -2, i * .24, .02); }); R(.7); },
    // korak v snegu: tup pritisk in več zrn hrustanja
    step: () => { T(36, .07, 'sine', .2, -8); Z(.07, 620, .16, 'lowpass', 200); for (let i = 0; i < 6; i++) Z(rnd(.012, .03), rnd(1500, 4200), rnd(.05, .13), 'bandpass', 0, i * .013 + rnd(0, .01), 2); Z(.06, 5200, .035, 'highpass', 0, .02); },
  })[n]?.();
}
export function updateAudio(speed, car) {
  if (!ac) return; const t = ac.currentTime, S = G.storm || 0, gust = .75 + .25 * Math.sin(t * .7) * Math.sin(t * .31 + 1) + .15 * Math.sin(t * 2.3) * S, k = clamp((speed - 7) / 42, 0, 1), s = (p, v, c = .15) => p.setTargetAtTime(v, t, c);
  s(wind.lo.g.gain, (.06 + S * .4 + k * .3) * gust); s(wind.lo.f.frequency, 140 + speed * 9 + S * 120); s(wind.l.g.gain, (.02 + S * .2 + k * k * .34) * gust); s(wind.r.g.gain, (.02 + S * .2 + k * k * .34) * (1.5 - gust)); s(wind.l.f.frequency, 330 + speed * 24 + 260 * S * gust); s(wind.r.f.frequency, 420 + speed * 27 + 340 * S * (1.4 - gust)); s(wind.hiss.g.gain, S * .05 * gust + k * .035);
  const v = car ? Math.abs(car.f || 0) : 0, gear = v % 9 / 9, b = car?.boost ? 1 : 0, r = car ? 34 + v * 1.5 + gear * 34 + b * 14 : 34; s(eng.g.gain, car ? .05 + Math.min(.02, v * .0008) + b * .015 : 0, .1); s(eng.o.frequency, r, .05); s(eng.o2.frequency, r * .502, .05); s(eng.o3.frequency, r, .05); s(eng.lfo.frequency, r / 4, .05); s(eng.f.frequency, 260 + v * 24 + gear * 420 + b * 900, .08); s(eng.ag.gain, car ? Math.min(.05, v * .0017) + b * .06 : 0, .1); s(eng.air.frequency, 500 + v * 30 + b * 1500, .1);
}

/* ---- glasovi ---- */
// lead/tail: tišina pred in za glasom (klik radia, rep odmeva); rate: hitrost; g: poravnana glasnost po filtru
const SP = { badger: { lead: .16, tail: .16, g: .34 }, zeus: { rate: .95, lead: .05, tail: .35, g: .44 }, frost: { lead: .05, tail: .15, g: .42 }, hydra: { rate: .95, lead: .05, tail: .4, g: .42 }, breda: { g: .42 }, tim: { g: .42 }, twig: { tail: .2, g: .42 }, baron: { g: .42 }, ped1: { g: .42 }, ped2: { g: .42 } };
// višina glasu brez spremembe trajanja: zrna z najboljšim ujemanjem valov (WSOLA)
const rest = () => new Promise(r => setTimeout(r));
async function shift(x, sr, r) {
  const n = x.length, H = sr * .021 | 0, W = H * 2, S = sr * .009 | 0, y = new Float32Array(n + W), at = p => { const i = p | 0; return i < 0 || i >= n - 1 ? 0 : x[i] + (x[i + 1] - x[i]) * (p - i); }; let prev = 0, T = performance.now();
  for (let k = 0; k < n; k += H) { if (performance.now() - T > 5) { await rest(); T = performance.now(); } let b = k; if (k) { let best = -1e9; for (let o = -S; o <= S; o += 6) { let c = 0, e = 1e-6; for (let j = 0; j < H; j += 9) { const q = at(k + o + j * r); c += q * at(prev + (H + j) * r); e += q * q; } c /= Math.sqrt(e); if (c > best) { best = c; b = k + o; } } } for (let j = 0; j < W; j++) y[k + j] += at(b + j * r) * (.5 - .5 * Math.cos(Math.PI * 2 * j / W)); prev = b; } return y.subarray(0, n);
}
// priprava enkrat po dekodiranju: poravnava glasnosti in obdelava, ki je z vozlišči ni mogoče narediti
async function prep(who, ab) {
  const sr = ab.sampleRate, x = new Float32Array(ab.getChannelData(0)), F = sr * .02 | 0, E = []; let mx = 0; for (let i = 0; i + F < x.length; i += F) { let e = 0; for (let j = 0; j < F; j++) e += x[i + j] ** 2; E.push(e /= F); mx = Math.max(mx, e); }
  const act = E.filter(e => e > mx * .004), g = Math.min(3.5, .12 / Math.sqrt(act.reduce((a, e) => a + e, 0) / (act.length || 1) + 1e-9)); for (let i = 0; i < x.length; i++) x[i] *= g;
  let L = [x], n = x.length; const mk = () => { const b = ac.createBuffer(L.length, n, sr); L.forEach((c, i) => b.copyToChannel(c, i)); return b; };
  if (who === 'zeus') { const lo = await shift(x, sr, .5); for (let i = 0; i < n; i++) x[i] = x[i] * .85 + (i > 700 ? lo[i - 700] * .4 : 0); }
  if (who === 'twig') L = [x, await shift(x, sr, 2)]; // oktava višje samo v odmev
  if (who === 'frost') { // jecljanje samo VRINE kopijo začetka besede po premoru, besede ostanejo cele
    const on = []; for (let i = 6; i < E.length - 8; i++) if (E[i] > mx * .03 && Math.max(...E.slice(i - 5, i)) < mx * .01) on.push(i * F); const pick = on.filter((_, i) => i % 3 === 1).slice(0, 2), cut = sr * .075 | 0, seg = []; let p = 0;
    for (const o of pick) { const a = Math.max(0, o - F); seg.push(x.subarray(p, a)); for (let q = 0; q < 2; q++) { const s = x.slice(a, a + cut); for (let i = 0; i < 200; i++) { s[i] *= i / 200; s[cut - 1 - i] *= i / 200; } seg.push(s); } p = a; } seg.push(x.subarray(p)); n = seg.reduce((a, s) => a + s.length, 0); const y = new Float32Array(n); let o = 0; for (const s of seg) { y.set(s, o); o += s.length; }
    const hd = sr / 11000; let c = 0, h = 0; for (let i = 0; i < n; i++) { if (i >= c) { h = Math.round(y[i] * 22) / 22; c += hd; } y[i] = y[i] * .5 + h * .5; } L = [y]; }
  if (who === 'hydra') { // pet grl: sredinsko je razločno, ostala so zamaknjena za 14..45 ms in razporejena po prostoru
    const l = new Float32Array(n), r = new Float32Array(n), V = [[.87, 0, .8, 0], [.72, .012, .3, -.7], [.95, .02, .24, .7], [.5, .008, .34, .15], [1.12, .03, .1, -.4]]; for (const [p, d, v, pan] of V) { const y = await shift(x, sr, p), o = d * sr | 0, a = v * Math.min(1, 1 - pan), b = v * Math.min(1, 1 + pan); for (let i = o; i < n; i++) { l[i] += y[i - o] * a; r[i] += y[i - o] * b; } } L = [l, r]; }
  return mk();
}
const FXS = new Map([['x_off', 1], ['x_roar', .55], ['x_gate', .8], ['x_star', 1.5], ['x_dawn', .85], ['x_giant', .6]]), CA = new Map();
function load(id) {
  let c = CA.get(id); if (c) { CA.delete(id); CA.set(id, c); return c.p; } c = { buf: null }; CA.set(id, c); if (CA.size > 26) for (const k of CA.keys()) { if (FXS.has(k) || q.includes(k) || cur?.id === k || npc?.id === k || k === id) continue; CA.delete(k); break; }
  return c.p = (async () => { try { const a = snd('v_' + id); if (!a || !ac) { CA.delete(id); return null; } const b = await ac.decodeAudioData(a); return c.buf = LINES[id] ? await prep(LINES[id][0], b) : b; } catch (e) { console.warn('zvok', id, e); return null; } })();
}
// tremolo/obročna modulacija: d = delež, f = frekvenca
const ring = (f, d, t, e, os, type = 'sine') => { const g = gn(1 - d), o = osc(t, e - t, type, f, ch(gn(d), g.gain)); os.push(o); return g; };
const combF = (t, fb, wet) => { const i = gn(1), o = gn(1), d = dl(t, .05); ch(i, o); ch(i, d, gn(wet), o); ch(d, gn(fb), d); return [i, o]; };
const chorus = (t0, e, os, base, depth, rate, wet) => { const i = gn(1), o = gn(1), d = dl(base, .06); ch(i, o); ch(i, d, gn(wet), o); os.push(osc(t0, e - t0, 'sine', rate, ch(gn(depth), d.delayTime))); return [i, o]; };
function speak(id, buf, pos) {
  const who = LINES[id][0], s = SP[who], t = ac.currentTime + .01, t0 = t + (s.lead || 0), d = buf.duration / (s.rate || 1), e = t0 + d + .1, os = [], src = ac.createBufferSource(), end = gn(s.g), A = gn(1); src.buffer = buf; src.playbackRate.value = s.rate || 1; src.start(t0); os.push(src);
  let pan = null; if (pos) { pan = new PannerNode(ac, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 7, rolloffFactor: .7, maxDistance: 200 }); setPos(pan, pos); ch(end, pan, vox); } else end.connect(vox); const send = (n, r, v) => ch(n, gn(v), r), S = v => send(end, RV.room, v);
  if (who === 'badger') { // piratski radio
    ch(src, bq('highpass', 330, .8), bq('highpass', 280, .7), bq('peaking', 1900, .9, 5), sh(x => Math.tanh(x * 3.2) * .62, 1), bq('lowpass', 3700, .9), bq('lowpass', 4600, .6), comp(-20, 4, .004, .12), end);
    const bed = ac.createGain(), z = noiseSrc(t, e - t + .1); os.push(z); bed.gain.setValueAtTime(0, t); bed.gain.linearRampToValueAtTime(.017, t + .03); bed.gain.setValueAtTime(.017, t0 + d); bed.gain.linearRampToValueAtTime(0, t0 + d + .06); ch(z, bq('bandpass', 2400, .5), bed, end); for (let i = 0; i < d * 5; i++) hit(bed, t0 + rnd(0, d), .006, 'bandpass', rnd(1200, 3800), rnd(1, 5), 1.5);
    const sq = (u, v) => { hit(end, u, .012, 'bandpass', 1700, v * 1.3, 1); hit(end, u + .012, .055, 'bandpass', 2900, v, .8); }; sq(t + .01, .16); sq(t0 + d + .015, .2); osc(t0 + d + .06, .05, 'sine', 1250, env(t0 + d + .06, .035, .004, .05, end));
  } else if (who === 'zeus') { // korporativni bog na mestnih zvočnikih
    const [ci, co] = combF(.0068, .42, .3), [di, dq] = combF(.0113, .3, .18); ch(src, bq('highpass', 70), bq('lowshelf', 160, .7, 4), ring(47, .11, t0, e, os), ci); ch(co, di); ch(dq, bq('peaking', 2600, .8, 4), comp(-18, 3, .005, .2), end); const x = gn(.11), y = gn(.5); ch(end, bq('lowpass', 2600), x); ch(x, dl(.19), pn(-.8), vox); ch(x, y, dl(.33), pn(.8), vox); send(end, RV.city, .3);
  } else if (who === 'frost') { // pokvarjena kopija
    const [ci, co] = combF(.0041, .35, .22); ch(src, bq('highpass', 160), ring(83, .3, t0, e, os), ci); ch(co, bq('peaking', 2300, 1, 3), bq('lowpass', 7000), comp(-18, 3, .004, .15), end); S(.22); for (let i = 0; i < 3; i++) { const u = t0 + d * (.25 + i * .3) + rnd(0, .2); osc(u, .05, 'square', rnd(900, 2600), env(u, .012, .002, .05, end)); }
  } else if (who === 'hydra') { // pet ust, ena jeza
    ch(src, bq('highpass', 45), bq('lowshelf', 170, .7, 4), ring(29, .15, t0, e, os, 'triangle'), sh(x => Math.tanh(x * 2 + .1) * .72 - .07), bq('peaking', 2700, .7, 7), bq('lowpass', 7500), comp(-18, 3, .004, .2), end); send(end, RV.city, .34);
  } else { // glas iz bližine z rahlim kibernetskim robom
    const [f1, g1, wet, hp, ct, cf, cw, room] = { breda: [240, 3.5, .2, 80, .0052, .15, .08, .16], tim: [1500, 3, .16, 130, .0024, .45, .28, .2], twig: [5200, 5, .22, 190, .003, .2, .1, .08], baron: [190, 2.5, .18, 85, .0083, .25, .12, .15], ped1: [2800, 4, .32, 150, .0031, .35, .2, .2], ped2: [1200, 4, .22, 130, .0047, .5, .32, .2] }[who], [a, b] = chorus(t0, e, os, .013, .0022, .8, wet), [c1, c2] = combF(ct, cf, cw); let h = ch(src, A); if (who === 'twig') { const sp = ac.createChannelSplitter(2), m = gn(1), up = gn(.5); src.disconnect(); src.connect(sp); sp.connect(m, 0); sp.connect(up, 1); h = m; ch(m, gn(.35), RV.glow); ch(up, RV.glow); }
    if (who === 'ped2') h = ch(h, ring(70, .28, t0, e, os)); if (who === 'tim') h = ch(h, sh(x => Math.tanh(x * 1.8) * .7)); ch(h, bq('highpass', hp), bq(f1 < 300 ? 'lowshelf' : 'peaking', f1, .8, g1), a); ch(b, c1); ch(c2, comp(-20, 2.5, .005, .15), end); S(room);
  }
  return { pan, pos, dur: (s.lead || 0) + d + (s.tail || .08), stop() { const u = ac.currentTime; end.gain.setTargetAtTime(0, u, .02); for (const o of os) try { o.stop(u + .12); } catch { } } };
}
const setPos = (p, v) => { p.positionX.value = v.x; p.positionY.value = (v.y || 0) + 1.3; p.positionZ.value = v.z; };
function listen() { const c = G.camera, l = ac.listener; if (!c) return; const e = c.matrixWorld.elements, p = c.position; l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = -e[8]; l.forwardY.value = -e[9]; l.forwardZ.value = -e[10]; l.upX.value = e[4]; l.upY.value = e[5]; l.upZ.value = e[6]; }
// kje stoji govorec: voice.at[ime] (nastavi zgodba) ali NPC v bližini; radio, Zevs in Hidra so povsod
const WHO = { breda: 'Mrs. Breda', tim: 'Tim Threequarters', frost: 'Father Frost.exe', twig: 'Sister Twig', baron: 'Baron Raccoon' };
function where(who) { const a = voice.at[who], c = G.camera; if (a) return a; if (!WHO[who] || !c) return null; const n = G.npcs?.find(n => n.d?.n === WHO[who]); return n && Math.hypot(n.pos.x - c.position.x, n.pos.z - c.position.z) < 45 ? n.pos : null; }
export const voice = { id: null, busy: false, at: {} };
let q = [], cur = null, npc = null, gap = 0, paus = false;
const ids = Object.keys(LINES), estim = id => { const s = SP[LINES[id][0]]; return LINES[id][2] / (s.rate || 1) + (s.lead || 0) + (s.tail || .08); };
const flags = () => { voice.id = cur?.id || npc?.id || null; voice.busy = !!(cur || q.length); };
function ducking() { if (!ac) return; const t = ac.currentTime, on = !!(cur || npc || t < duckT); if (on === ducking.on) return; ducking.on = on; duck.gain.cancelScheduledValues(t); duck.gain.setTargetAtTime(on ? .3 : 1, t, on ? .07 : .45); fxb.gain.cancelScheduledValues(t); fxb.gain.setTargetAtTime(cur || npc ? .5 : .75, t, on ? .07 : .3); }
// v = { id, t, dur, w: čakanje na dekodiranje, h: ročica zvoka }
const open = (id, pos) => { load(id); const i = ids.indexOf(id); if (live()) for (let k = 1; k < 4; k++) if (/^[a-z]+\d+$/.test(ids[i + k] || '')) load(ids[i + k]); return { id, pos, t: 0, w: 0, dur: estim(id), h: null }; };
function run(v, dt) { if (!v.h && live()) { const b = CA.get(v.id)?.buf; if (b) { v.h = speak(v.id, b, v.pos || where(LINES[v.id][0])); v.dur = v.h.dur; v.t = 0; } else if ((v.w += dt) < .8) return false; } if (v.h?.pan) setPos(v.h.pan, v.h.pos); v.t += dt; if (v.t < v.dur) return false; if (v.h && !off) setTimeout(v.h.stop, 400); return true; }
export function say(...a) { for (const id of a.flat()) { if (!LINES[id]) { console.warn('ni vrstice', id); continue; } if (cur?.id === id || q.includes(id)) continue; q.push(id); if (ac) load(id); } flags(); }
export function sayAt(pos, id) { if (!LINES[id] || cur || q.length || npc) return false; npc = open(id, pos); flags(); return true; }
export function hush() { cur?.h?.stop(); npc?.h?.stop(); cur = npc = null; q = []; gap = 0; flags(); ducking(); }
export async function fx(id, vol = 1) { if (!live()) return; const t = ac.currentTime, b = CA.get(id)?.buf || await load(id); if (!b || !live() || ac.currentTime - t > 1.5) return; const s = ac.createBufferSource(), g = gn(vol * (FXS.get(id) ?? 1)); s.buffer = b; ch(s, g, fxb); ch(g, gn(.25), RV.fx); s.start(); if (id === 'x_dawn' || id === 'x_off') { duckT = ac.currentTime + b.duration * .8; ducking(); } }
export function updateVoice(dt) {
  if (G.state === 'pause') { if (!paus) { paus = true; if (ac && !off) ac.suspend(); } return; } if (paus) { paus = false; if (ac && !off) ac.resume(); }
  if (ac) listen(); if (cur && run(cur, dt)) { cur = null; gap = .25; } else if (!cur && (gap -= dt) <= 0 && q.length) { if (npc) { npc.h?.stop(); npc = null; } cur = open(q.shift()); run(cur, 0); } if (npc && run(npc, dt)) npc = null; flags(); ducking();
}
export const _t = { load, sched: t => sched(t), SP, get ctx() { return ac; }, get cache() { return CA; } }; // samo za test/voice-check.mjs
