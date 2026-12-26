// Čas nalaganja in čas slike v mestu z 12 pošastmi. HTML=test/perf.html sh test/gpu.sh node test/perf.mjs [2,1,0] [mapa za slike] [razclemba]
// serija = 6 slik in ena sinhronizacija (kot v igri, CPU in GPU se prekrivata); posamezna = sinhronizacija po vsaki sliki (CPU + GPU, zgornja meja, pokaže zatike)
import { noMouse } from './nomouse.mjs';
import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright-core'), qs = (process.argv[2] || '2,1,0').split(',').map(Number), out = process.argv[3], parts = !!process.argv[4], errs = [];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--xas-perf=' + process.pid] });
try {
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } }); p.on('pageerror', e => errs.push(e.stack.slice(0, 300))); p.on('console', m => m.type() === 'error' && errs.push(m.text().slice(0, 300)));
  await noMouse(p); const t0 = Date.now(); await p.goto(pathToFileURL(resolve(process.env.HTML || 'XAS4AS.html')).href + '?test'); await p.waitForFunction('window.GAME && GAME.ready', null, { timeout: 45000 });
  console.log('nalaganje do GAME.ready', Date.now() - t0, 'ms');
  const gpu = await p.evaluate(async () => {
    const { G, P, ren, renderFrame, step, spawnEnemy } = GAME, gl = ren.getContext(), px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); GAME.start(null); window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 60));
    G.story = false; G.cine = null; P.inv = 1e9; G.day = .93; G.holdDay = true; const place = () => { P.pos.set(-4, .2, 24); P.vel.set(0, 0, 0); P.yaw = 0; P.pitch = 0; P.hp = 100; };
    const frame = (i, s = 1) => { if (s) step(1 / 60); ren.shadowMap.needsUpdate = i % 2 === 0; renderFrame(1 / 60); }, st = a => { a = [...a].sort((x, y) => x - y); return [a[a.length >> 1], a[a.length * .95 | 0], a[0]].map(v => +(v ?? 0).toFixed(1)); };
    const cal = () => { const a = performance.now(); let x = 0; for (let i = 0; i < 3e7; i++) x = (x * 31 + i) | 0; window.__x = x; return performance.now() - a; };
    window.PF = { cal, place, frame, sync, st,
      spawn() { for (const e of [...G.enemies]) { G.scene.remove(e.rig.root); G.enemies.splice(G.enemies.indexOf(e), 1); } place(); let mx = 0; for (let i = 0; i < 3; i++) ['minotaver', 'kerber', 'meduza', 'harpija'].forEach((t, k) => { const a = performance.now(); spawnEnemy(t, -8 + k * 4 + i, t === 'harpija' ? 4 : 0, 36 + i * 5); frame(1); sync(); mx = Math.max(mx, performance.now() - a); }); return +mx.toFixed(1); },
      run(s = 1, nb = 24, n1 = 60) { place(); for (let i = 0; i < 6; i++) frame(i, s); sync(); const A = [], B = []; for (let k = 0; k < nb; k++) { const a = performance.now(); for (let i = 0; i < 6; i++) frame(i, s); sync(); A.push((performance.now() - a) / 6); } for (let i = 0; i < n1; i++) { const a = performance.now(); frame(i, s); sync(); B.push(performance.now() - a); } return { serija: st(A), posamezna: st(B) }; },
      // čas GPU s časovno poizvedbo: neodvisen od zasedenosti procesorja
      async gpu(n = 40) { const T = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!T) return [0, 0, 0]; const Q = [], C = []; for (let i = 0; i < n; i++) { step(1 / 60); const q = gl.createQuery(), a = performance.now(); gl.beginQuery(T.TIME_ELAPSED_EXT, q); ren.shadowMap.needsUpdate = i % 2 === 0; renderFrame(1 / 60); gl.endQuery(T.TIME_ELAPSED_EXT); C.push(performance.now() - a); Q.push(q); gl.flush(); if (i % 4 === 3) await new Promise(r => setTimeout(r, 4)); } await new Promise(r => setTimeout(r, 200)); return [...st(Q.filter(q => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)).map(q => gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6)), ...st(C)]; },
      info() { const o = []; for (const s of [true, false]) { ren.info.autoReset = false; ren.info.reset(); ren.shadowMap.needsUpdate = s; renderFrame(1 / 60); o.push(ren.info.render.calls, ren.info.render.triangles / 1e3 | 0); } ren.info.autoReset = true; return o; } };
    return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL);
  });
  console.log(gpu, /NVIDIA|AMD|Radeon|Intel/.test(gpu) && !/SwiftShader|Basic Render/.test(gpu) ? 'prava GPU' : 'NI PRAVA GPU');
  // drugi programi na PC-ju ne smejo krasti časa meritvi: višja prednost samo za ta brskalnik (PRIO=0 izklopi)
  if (process.platform === 'win32' && process.env.PRIO !== '0') try { execFileSync('powershell', ['-NoProfile', '-Command', `$a=Get-CimInstance Win32_Process -Filter "name='chrome.exe'"; $b=$a|?{$_.CommandLine -like '*--xas-perf=${process.pid}*' -and $_.CommandLine -notlike '*--type=*'}; $a|?{$_.ProcessId -eq $b.ProcessId -or $_.ParentProcessId -eq $b.ProcessId}|%{(Get-Process -Id $_.ProcessId).PriorityClass='High'}`], { timeout: 15000 }); } catch (e) { console.log('prednost ni nastavljena'); }
  console.log('najdaljša slika ob nastopu pošasti', await p.evaluate(() => PF.spawn()), 'ms');
  for (const q of qs) {
    const r = await p.evaluate(async q => { const { G } = GAME; G.setQ(q); const c = PF.cal(), r = PF.run(), a = performance.now(); for (let i = 0; i < 60; i++) GAME.step(1 / 60); r.korak = +((performance.now() - a) / 60).toFixed(2); r.klici = PF.info(); r.gpu = await PF.gpu(); r.umeritev = +c.toFixed(0); r.posasti = G.enemies.length; return r; }, q);
    console.log(`kakovost ${q}: serija mediana/p95/min ${r.serija.join(' / ')} ms, posamezna ${r.posamezna.join(' / ')} ms, GPU mediana/p95/min ${r.gpu.slice(0, 3).join(' / ')} ms, CPU izris ${r.gpu.slice(3).join(' / ')} ms, korak ${r.korak} ms, klici s senco/brez [klici, tisoč trikotnikov] ${r.klici.join(', ')}, pošasti ${r.posasti}, umeritev CPU ${r.umeritev} ms`);
    if (out) await p.screenshot({ path: `${out}/perf-q${q}.png`, timeout: 15000 });
  }
  if (parts) console.log(JSON.stringify(await p.evaluate(() => { const { G, P, ren } = GAME; G.setQ(2); const L = [...G.enemies.map(e => e.rig.root), ...G.npcs.map(n => n.r.root), P.rig.root], C = G.cars.map(c => c.m.g), hide = (l, f) => { const v = l.map(o => o.visible); l.forEach(o => { o.visible = false; }); const r = f(); l.forEach((o, i) => { o.visible = v[i]; }); return r; }, m = () => [PF.run(0, 14, 0).serija[0], ...PF.info()]; PF.run(1, 2, 0); return { vse: m(), brezLikov: hide(L, m), brezAvtov: hide(C, m), brezObojega: hide([...L, ...C], m) }; })));
} catch (e) { console.log('FAIL', e.message.slice(0, 400)); } finally { await b.close(); }
console.log('napake', errs.length, [...new Set(errs)].slice(0, 3).join('\n'));
