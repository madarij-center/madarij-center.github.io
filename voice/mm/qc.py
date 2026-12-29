# Проверка: распознаём речь и ищем длинные паузы внутри фраз
import json,os,re,subprocess,difflib
from faster_whisper import WhisperModel
J=json.load(open('voice/mm/jobs.json'))
m=WhisperModel('medium',device='cpu',compute_type='int8')
def norm(s):
    s=s.replace('\u0301','').lower().replace('ё','е')
    return re.sub(r'[^а-яa-z0-9 ]+',' ',s).split()
out=[]
lo,hi=J.get('qc_lessons',[0,99])
def les(f):
    m=re.match(r'L(\d+)_',f); return int(m.group(1)) if m else 0
QF=J.get('qc_files')
for it in [i for i in J['items'] if (i['file'] in QF if QF else lo<=les(i['file'])<=hi)]:
    f='voice/mm/out/'+it['file']
    if not os.path.exists(f): continue
    segs,_=m.transcribe(f,language='ru',beam_size=5,word_timestamps=True,initial_prompt='Аллах, Мухаммад, Пророк, Кааба, Мекка, Халима, Замзам, Джибриль')
    segs=list(segs)
    heard=' '.join(s.text for s in segs).strip()
    W=[w for s in segs for w in (s.words or [])]
    gaps=[(W[i].word.strip(),W[i+1].word.strip(),round(W[i+1].start-W[i].end,2)) for i in range(len(W)-1) if W[i+1].start-W[i].end>0.3]
    a=norm(it['text']); b=norm(heard)
    r=difflib.SequenceMatcher(None,a,b).ratio()
    sd=subprocess.run(['ffmpeg','-i',f,'-af','silencedetect=n=-40dB:d=0.4','-f','null','-'],capture_output=True,text=True).stderr
    dur=float(re.search(r'Duration: (\d+):(\d+):([\d.]+)',sd).groups()[2])
    st=[float(x) for x in re.findall(r'silence_start: ([\d.]+)',sd)]; en=[float(x) for x in re.findall(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)',sd) and [y[0] for y in re.findall(r'silence_end: ([\d.]+) \| silence_duration: ([\d.]+)',sd)]]
    pauses=[(round(s,2),round(e-s,2)) for s,e in zip(st,en) if s>0.15 and e<dur-0.15]
    out.append({'file':it['file'],'ratio':round(r,3),'heard':heard,'pauses':pauses,'gaps':gaps,'words':[(w.word.strip(),round(w.start,2),round(w.end,2)) for w in W],'dur':dur})
    print(it['file'],round(r,2),gaps)
json.dump(out,open('voice/mm/qc-fix.json' if QF else f'voice/mm/qc-{lo}-{hi}.json','w'),ensure_ascii=False,indent=1)
