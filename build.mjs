// Vse v eno HTML datoteko za dvojni klik. node build.mjs [vhod=src/main.js] [izhod=XAS4AS.html]
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const [entry = 'src/main.js', out = 'XAS4AS.html'] = process.argv.slice(2);
const r = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'iife', write: false, target: 'chrome120', charset: 'utf8' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script'), pack = readFileSync('assets/pack.bin').toString('base64');
const html = readFileSync('src/index.html', 'utf8').replace('<script>/*BUNDLE*/</script>', () => `<script id="pack" type="text/plain">${pack}</script><script>${js}</script>`); if (!html.includes('id="pack"')) throw new Error('ni mesta za paket');
writeFileSync(out, html); console.log(out, (html.length / 1048576).toFixed(1) + ' MB');
