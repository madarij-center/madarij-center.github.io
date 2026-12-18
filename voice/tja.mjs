// Арабский голос таджвида садика (Areen): буквы, слоги, слова с разбором. Список: voice/tja-list.json → файлы voice/tja/*.mp3 + метки времени voice/tja/marks.json
import fs from 'node:fs';
const KEY=process.env.ELEVENLABS_API_KEY, A='https://api.elevenlabs.io', L=JSON.parse(fs.readFileSync('voice/tja-list.json','utf8')); let V=L.voice;
const H={'xi-api-key':KEY,'content-type':'application/json'}; fs.mkdirSync('voice/tja',{recursive:true}); const mp='voice/tja/marks.json'; const M=fs.existsSync(mp)?JSON.parse(fs.readFileSync(mp,'utf8')):{};
const mine=await (await fetch(A+'/v2/voices?page_size=100&search=Areen',{headers:H})).json().catch(()=>({})); const own=(mine.voices||[]).find(v=>/areen/i.test(v.name));
if(own) V=own.voice_id; else { const r=await fetch(`${A}/v1/voices/add/${L.owner}/${L.voice}`,{method:'POST',headers:H,body:JSON.stringify({new_name:'Areen - Rich, resonant Arabic'})}); const t=await r.text(); console.log('добавление голоса:',r.status,t.slice(0,200)); try{ V=JSON.parse(t).voice_id||V; }catch(_){} }
console.log('голос',V); let n=0,bad=0,chars=0;
for(const it of L.items){ const f=`voice/tja/${it.id}.mp3`; if(fs.existsSync(f) && !it.redo) continue;
  const b={text:it.text,model_id:it.model||L.model,voice_settings:it.settings||L.settings}; if(it.seed!=null) b.seed=it.seed; if(/flash|turbo/.test(b.model_id)) b.language_code='ar';
  let r; for(let a=0;a<3;a++){ r=await fetch(`${A}/v1/text-to-speech/${it.voice||V}/with-timestamps?output_format=mp3_44100_128`,{method:'POST',headers:H,body:JSON.stringify(b)}); if(r.status!==429) break; await new Promise(z=>setTimeout(z,4000)); }
  if(!r.ok){ bad++; console.log('!',it.id,r.status,(await r.text()).slice(0,240)); if(r.status===401) break; continue; }
  const c=+(r.headers.get('character-cost')||0); chars+=c; const j=await r.json(); fs.writeFileSync(f,Buffer.from(j.audio_base64,'base64')); const al=j.alignment; M[it.id]={t:it.text,s:al?al.character_start_times_seconds.map(x=>+x.toFixed(2)):null,e:al?al.character_end_times_seconds.map(x=>+x.toFixed(2)):null,c:al?al.characters.join(''):null}; n++; console.log('ok',it.id,c); fs.writeFileSync(mp,JSON.stringify(M)); }
console.log(`Готово: ${n}, ошибок ${bad}, кредитов ${chars}`);
