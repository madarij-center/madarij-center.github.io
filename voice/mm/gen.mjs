// Озвучка через MiniMax: voice/mm/jobs.json → voice/mm/out/<file>.mp3 (+ report.json)
import fs from 'fs';
const KEY = process.env.MINIMAX_API_KEY;
if (!KEY) { console.log('Нет секрета MINIMAX_API_KEY'); process.exit(1); }
const J = JSON.parse(fs.readFileSync('voice/mm/jobs.json', 'utf8'));
fs.mkdirSync('voice/mm/out', { recursive: true });
const rep = [];
let chars = 0;
for (const it of J.items) {
  const out = 'voice/mm/out/' + it.file;
  if (fs.existsSync(out)) continue;
  const body = {
    model: J.model || 'speech-2.8-hd', text: it.text, stream: false, output_format: 'hex',
    language_boost: it.lang || 'Russian',
    voice_setting: { voice_id: J.voices[it.voice], speed: it.speed ?? J.speed ?? 1, vol: 1, pitch: 0, ...(it.emotion ? { emotion: it.emotion } : {}) },
    audio_setting: { sample_rate: 32000, bitrate: 128000, format: 'mp3', channel: 1 }
  };
  let ok = false, msg = '';
  for (let t = 0; t < 3 && !ok; t++) {
    try {
      const r = await fetch('https://api.minimax.io/v1/t2a_v2', { method: 'POST', headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json();
      msg = JSON.stringify(d.base_resp || d).slice(0, 300);
      if (d.base_resp && d.base_resp.status_code === 0 && d.data && d.data.audio) {
        fs.writeFileSync(out, Buffer.from(d.data.audio, 'hex')); ok = true;
        chars += (d.extra_info && d.extra_info.usage_characters) || it.text.length;
      } else await new Promise(s => setTimeout(s, 2000));
    } catch (e) { msg = String(e); await new Promise(s => setTimeout(s, 2000)); }
  }
  rep.push({ file: it.file, ok, msg: ok ? '' : msg });
  console.log(ok ? 'OK ' : 'ОШИБКА ', it.file, ok ? '' : msg);
}
fs.writeFileSync('voice/mm/report.json', JSON.stringify({ chars, rep }, null, 1));
console.log('Символов списано примерно:', chars);
