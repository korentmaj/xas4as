// Zgodba: vsaka vrstica = [id, govorec, besedilo]. node tools/voices.mjs [--go]   (brez --go samo prešteje znake)
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { api, credits } from './el.mjs';
const V = { badger: ['N2lVS1w4EtoT3dr4eOWO', .4], zeus: ['onwK4e9ZLuTAKqWW03F9', .55], breda: ['pFZP5JQG7iQjIQuC4Bku', .45], tim: ['IKne3meq5aSn9XLyUdCD', .4], frost: ['pqHfZKP75CvOlQylNhV4', .5], twig: ['SAz9YHcvj6GT2YYXdXww', .5], hydra: ['SOYHLrjzK2X1ezoPC6cr', .35], baron: ['JBFqnCBsd6RMkjVDRZzb', .4], ped1: ['cgSgspJ2msm6clMCkdW9', .4], ped2: ['bIHbv24MWmeRgasZH58o', .4] };
export const LINES = [
['z1','zeus','Good evening, valued customers. This is Zeus, chief executive of Olympus Incorporated.'],
['z2','zeus','At midnight, your Christmas subscription ends. The lights go out. The cold stays. Merry fourth quarter.'],
['b1','badger','[sighs] Well. That was the tree. Radio Burrow here. Still on air, because nobody ever paid for us.'],
['b2','badger','Courier, you are the only one on that square with a web and a bad attitude. Go to Breda, at the stove. Follow the red lanterns.'],
['br1','breda','There you are, little ember. They took the Star from the tree. Without it, this city freezes before morning.'],
['br2','breda','The Star broke in two. One half lies in the temple on the hill. The other half... something swallowed it. Something with five heads.'],
['b0','breda','And take my late husband\'s flake gun. Press three. He never did.'],
['b3','badger','[urgently] Dogs at the door! Three heads each, zero brains. Left click for the paw blades. Be rude!'],
['b4','badger','[laughs] Beautiful. Somebody call a vet.'],
['b5','badger','Now get off the street. Hold right click, and your web does the rest. Tim\'s garage is east. Stay high!'],
['b6','badger','[excited] That\'s it! Let go at the top. This city looks better when it is under you.'],
['t1','tim','Nineteen thirty-six! No software, no updates, no mercy. She pulls left, I pull right. We are practically married.'],
['t2','tim','The east gate is shut. Olympus steel. So here is my professional advice. Do not brake. Get in!'],
['b7','badger','Foot down, courier! Shift for nitro. That gate was ugly anyway.'],
['z3','zeus','Courier. You have damaged company property. I have added it to your bill. The harpies will deliver it.'],
['b8','badger','[shouting] Screaming birds, above you! Keep driving! Follow the road up the hill!'],
['b9','badger','[whispers] End of the road. That is the temple. And that is... oh no. That is a very large man with one eye.'],
['b10','badger','Stay close to his legs! When he lifts that arm, move!'],
['z4','zeus','[annoyed] That was a senior manager.'],
['b11','badger','[softly] You got it. Half a star. It is warm, isn\'t it? Hold on to that.'],
['f1','frost','Ho. Ho. Error. Third ho, not found. I kept one gift for you, child. Since twenty forty-one.'],
['f2','frost','A flying squirrel membrane. Run off the cliff, and press space in the air. You will fly. Probably.'],
['b12','badger','[laughs] Look at you! Nose down for speed. Nose up for sky. Follow the lanterns, all the way down!'],
['w1','twig','[whispers] Hush. The traffic light is red. It has been red for twelve years.'],
['w2','twig','You carry fire. Look... it turns green. Go, courier. The lake is awake.'],
['b13','badger','[nervous] Something moves between the trees. Do not look into her eyes. Look at literally anything else!'],
['z5','zeus','You are persistent. I admire that. I once bought a company just like you. And closed it.'],
['z6','zeus','Meet product number one. Goodbye, courier.'],
['h1','hydra','[growling] Five mouths. One stomach. Zero Christmas.'],
['b14','badger','[shouting] Cut the heads! One at a time! And keep moving!'],
['h2','hydra','[snarling] You cut one. We remember all of them!'],
['z7','zeus','[nervous] Stop. Let us... let us talk about a discount.'],
['b15','badger','[shouting] It\'s down! It is DOWN! Grab the star, courier!'],
['z8','zeus','Connection... lost. Please... renew...'],
['br3','breda','[softly] Look up, little ember. No subscription. No company. Just light.'],
['b16','badger','[warmly] This is Radio Burrow, with one listener. No. Wait. With all of you. Merry Christmas, courier.'],
['k1','badger','Follow the red lanterns. They are on your side.'],
['k2','badger','[worried] You are freezing! Find a fire, any fire!'],
['k3','badger','[worried] No, no, no. Get up. Not tonight.'],
['k4','badger','You are leaking neon. Eat something! Press F.'],
['k5','badger','Wrong way, courier. The story is behind you.'],
['n1','breda','The wine is fourteen percent alcohol, and two hundred and thirty volts. Sip slowly.'],
['n2','baron','The gods bleed gold. I own a sieve. We are business partners.'],
['n3','baron','These cards are not stolen. They changed owners very quickly.'],
['n4','frost','I have a list of everyone who was nice. It contains one toaster.'],
['n5','tim','If it rattles, it is alive. If it does not, it is electric. Yuck!'],
['n6','twig','Red is patience. Green is salvation. Amber is doubt.'],
['p1','ped1','Last year the snow still fell without a subscription.'],
['p2','ped2','Sorry. Loading my personality.'],
['p3','ped1','I am eighty-seven percent nice today!'],
['p4','ped2','At work, they replaced me with a fir tree.']];
// zvočni učinki (Sound Effects API): [id, opis, sekunde]
export const FX = [['x_off','huge city power grid shutting down, deep electrical power down whoosh, lights clunk off one by one',4],['x_roar','enormous multi-headed hydra monster roar, layered, terrifying, close',4],['x_gate','car smashing through a huge steel gate, metal crash and debris',3],['x_star','magical warm crystal star chime swelling, christmas, ethereal shimmer',5],['x_dawn','warm orchestral christmas choir swell, hopeful, no words, majestic',9],['x_giant','giant cyclops angry roar with heavy ground stomp',3]];
if (process.argv[1]?.endsWith('voices.mjs')) {
  const n = LINES.reduce((a, l) => a + l[2].length, 0); console.log('vrstic', LINES.length, 'znakov', n); if (n > 6000) throw new Error('predrago');
  if (process.argv.includes('--go')) {
    mkdirSync('assets/voice', { recursive: true }); const c0 = await credits(); if (c0.left < 20000) throw new Error('premalo kreditov: ' + c0.left);
    const jobs = [...LINES.map(([id, w, t]) => [id, `/v1/text-to-speech/${V[w][0]}?output_format=mp3_44100_128`, { text: t, model_id: 'eleven_v3', voice_settings: { stability: V[w][1] < .45 ? 0 : .5, similarity_boost: .8 } }]), ...FX.map(([id, t, s]) => [id, '/v1/sound-generation?output_format=mp3_44100_128', { text: t, duration_seconds: s, prompt_influence: .5 }])].filter(j => !existsSync(`assets/voice/${j[0]}.mp3`));
    let bad = 0; const run = async () => { for (let j; j = jobs.shift();) { const r = await api(j[1], { method: 'POST', body: JSON.stringify(j[2]) }).catch(e => ({ ok: 0, status: e.name, text: async () => '' })); if (!r.ok) { console.log(j[0], r.status, (await r.text()).slice(0, 220)); if (++bad > 3) return; continue; } writeFileSync(`assets/voice/${j[0]}.mp3`, Buffer.from(await r.arrayBuffer())); } };
    await Promise.all([run(), run(), run()]); const c1 = await credits(); console.log('poraba', c0.left - c1.left, 'ostane', c1.left);
  }
}
