// glasovi v paket: ohrani staro, zamenjaj vnose t:'snd'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'; const f = process.argv[2], d = process.argv[3], b = readFileSync(f), n = b.readUInt32LE(0), H = JSON.parse(b.subarray(4, 4 + n)), B = b.subarray(4 + n), out = {}, parts = []; let o = 0;
const add = (k, buf, m) => { const p = (4 - o % 4) % 4; if (p) { parts.push(Buffer.alloc(p)); o += p; } out[k] = { ...m, o, l: buf.length }; parts.push(buf); o += buf.length; };
for (const k in H) if (H[k].t !== 'snd') { const { o: a, l, ...m } = H[k]; add(k, B.subarray(a, a + l), m); } for (const q of readdirSync(d)) add('v_' + q.slice(0, -4), readFileSync(d + '/' + q), { t: 'snd' });
let j = Buffer.from(JSON.stringify(out)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]); const h = Buffer.alloc(4); h.writeUInt32LE(j.length); writeFileSync(f, Buffer.concat([h, j, ...parts])); console.log(Object.keys(out).length, o / 1e6);
