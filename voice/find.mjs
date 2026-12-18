// Поиск голоса по имени: свой список → история → библиотека ElevenLabs (голос из библиотеки добавляется в аккаунт)
const KEY=process.env.ELEVENLABS_API_KEY, N=process.env.FIND||'Areen', A='https://api.elevenlabs.io', H={'xi-api-key':KEY};
const g=async(u,o={})=>{ const r=await fetch(A+u,{headers:H,...o}); const t=await r.text(); let j; try{ j=JSON.parse(t); }catch(_){ j=t.slice(0,200); } if(!r.ok) console.log('!',r.status,u.slice(0,60),JSON.stringify(j).slice(0,220)); return r.ok?j:null; };
const s=await g('/v1/user/subscription'); if(s) console.log('кредиты:',s.character_count,'из',s.character_limit,s.tier);
const v=await g('/v2/voices?page_size=100&search='+encodeURIComponent(N)); (v?.voices||[]).forEach(x=>console.log('мой голос:',x.voice_id,x.name,x.category,JSON.stringify(x.settings||{})));
const h=await g('/v1/history?page_size=60'); (h?.history||[]).filter(x=>new RegExp(N,'i').test(x.voice_name||'')).forEach(x=>console.log('история:',x.history_item_id,x.voice_id,x.voice_name,x.model_id,JSON.stringify(x.settings),JSON.stringify(x.text).slice(0,400)));
const b=await g('/v1/shared-voices?page_size=30&search='+encodeURIComponent(N)); (b?.voices||[]).forEach(x=>console.log('библиотека:',x.voice_id,x.public_owner_id,x.name,'|',x.language,x.gender,x.accent,'|',(x.description||'').slice(0,90)));
