// ElevenLabs: the key comes only from the environment and is never printed
export const key = process.env.ELEVENLABS_API_KEY; if (!key) throw new Error('set ELEVENLABS_API_KEY');
export const api = (p, o = {}) => fetch('https://api.elevenlabs.io' + p, { signal: AbortSignal.timeout(50000), ...o, headers: { 'xi-api-key': key, 'content-type': 'application/json', ...(o.headers || {}) } });
export const credits = async () => { const j = await (await api('/v1/user/subscription')).json(); return { tier: j.tier, used: j.character_count, limit: j.character_limit, left: j.character_limit - j.character_count, reset: j.next_character_count_reset_unix && new Date(j.next_character_count_reset_unix * 1000).toISOString().slice(0, 10), err: j.detail }; };
