const common = new Set('a an and about as at be can could did do does for from he how i in is it its me of on or should that the their there they to was what when where which who why will with would you your hai hain kya ke ka ki ko mein se par aur kaisay kaisa kese kare islam islamic mirza muhammad ali engineer emam'.split(' '));
const groups = [
 'salah salat namaz prayer prayers نماز', 'zakat zakaat zakah زکوٰۃ زکات',
 'roza fasting fast sawm روزہ', 'wudu wuzu ablution وضو',
 'nikah nikkah marriage شادی نکاح','talaq divorce طلاق','sajda sujud prostration سجدہ',
 'dua supplication دعا','hadees hadith حدیث','quran surah quranic قرآن',
 'sood riba interest سود','juma jummah friday جمعہ','walidain parents والدین',
 'azaan adhan azan اذان', 'ghusl bath غسل','khwab dream dreams خواب',
 'god allah khuda خدا اللہ','create creates created creator made paida پیدا','paise money پیسے','sona gold سونا','sadqa sadaqah charity صدقہ'
];
const synonyms = new Map(groups.flatMap(g=>g.split(' ').map(x=>[x,g.split(' ')[0]])));
export function terms(s) {
 const norm=String(s).normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/gu,'');
 return [...new Set((norm.match(/[\p{L}\p{N}]+/gu)||[]).filter(w=>w.length>1&&!common.has(w)).map(w=>synonyms.get(w)??w))];
}
export function clock(n) {
 const s=Math.max(0,Math.floor(n)); const p=[Math.floor(s/3600),Math.floor(s/60)%60,s%60];
 return (p[0]?p:[p[1],p[2]]).map((x,i)=>i?String(x).padStart(2,'0'):x).join(':');
}
export function yt(id,sec) {
 if(!/^[A-Za-z0-9_-]{11}$/.test(id)) throw Error('Invalid video ID');
 return 'https://www.youtube.com/watch?v='+id+(Number.isFinite(sec)?'&t='+Math.max(0,Math.floor(sec))+'s':'');
}
export function safeLink(raw) {
 try {const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null} catch{return null}
}
export function search(data, question, limit=5) {
 if (/^[\s\p{P}]*$/.test(question)) return [];
 const q=terms(question);
 const vid=new Map(data.videos.map(v=>[v.id,v]));
 const items=[
  ...data.chapters.map(x=>({...x,kind:'chapter'})),
  ...data.transcripts.map(x=>({...x,kind:'transcript'})),
  ...data.reviews.filter(x=>x.summary).map(x=>({...x,text:x.summary,kind:'review'}))
 ].filter(x=>vid.has(x.videoId));
 if(!q.length)return [];
 const corpus=items.map(item=>({item,subject:terms([item.title,item.keywords||''].join(' ')),body:terms(item.text||'')}));
 const df=Object.fromEntries(q.map(w=>[w,corpus.filter(row=>row.subject.includes(w)||row.body.includes(w)).length]));
 return corpus.map(({item,subject,body})=>{
  const matched=q.filter(w=>subject.includes(w)||body.includes(w));
  const coverage=matched.length/q.length;
  let score=matched.reduce((s,w)=>s+(subject.includes(w)?1.5:1)*Math.log(2+items.length/(1+df[w])),0);
  score*=0.55+coverage;
  if(coverage<0.5&&q.length>=4)score=0;
  if(item.kind==='review')score*=1.2;
  if(item.kind==='transcript')score*=1.05;
  const refs=data.reviews.filter(r=>r.videoId===item.videoId && r.start===item.start).flatMap(r=>r.references||[]);
  return {...item,score,video:vid.get(item.videoId),refs};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.start-b.start).slice(0,limit);
}
function timecode(str) {
 const p=str.replace(',','.').split(':').map(Number);
 if(p.length<2||p.length>3||p.some(x=>!Number.isFinite(x)||x<0)||p.at(-1)>=60||p.at(-2)>=60)return NaN;
 return p.reduce((n,t)=>n*60+t,0);
}
export function parseCaptions(raw,videoId,maxDuration=Infinity) {
 if(!/^[A-Za-z0-9_-]{11}$/.test(videoId))throw Error('Select a video first.');
 if(typeof raw!=='string'||raw.length>4_000_000)throw Error('Caption files must be under 4 MB.');
 const out=[];
 for(const b of raw.replace(/^\uFEFF/,'').replace(/\r/g,'').split(/\n[ \t]*\n/)) {
  const lines=b.split('\n'); if(/^(NOTE|STYLE|REGION)\b/.test(lines[0]))continue;
  const index=lines.findIndex(l=>l.includes('-->'));
  if(index<0)continue;
  const m=/^\s*(\d{1,3}:\d{2}(?::\d{2})?[,.]\d{3})\s+-->\s+(\d{1,3}:\d{2}(?::\d{2})?[,.]\d{3})(?:\s|$)/.exec(lines[index]);
  if(!m)continue;
  const start=timecode(m[1]),end=timecode(m[2]);
  const text=lines.slice(index+1).join(' ').replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim().slice(0,1600);
  if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&end<=maxDuration+2&&text)out.push({videoId,start,end,text});
 }
 if(!out.length)throw Error('No valid cues for this video. Check the file and the selected video.');
 const chunks=[];
 for(const cue of out.sort((a,b)=>a.start-b.start)){
  const last=chunks.at(-1);
  if(last&&cue.end-last.start<=45&&cue.start<=last.end+8&&last.text.length+cue.text.length<1400) {
   if(!last.text.endsWith(cue.text))last.text+=' '+cue.text;
   last.end=Math.max(last.end,cue.end);
  } else chunks.push({...cue});
 }
 return chunks;
}
export function answer(data,question) {
 const hits=search(data,question);
 if(!hits.length)return {type:'none',text:'No close match in the indexed sessions. Try a shorter topic, for example “zakat” or “Friday sermon”.',hits};
 const top=hits[0];
 if(top.kind==='review') return {type:'reviewed',text:top.text,hits};
 if(top.kind==='transcript') {
  const q=terms(question);
  const sentences=top.text.split(/(?<=[.!?۔؟])\s+/u);
  const snippet=sentences.map((s,i)=>({s,i,rank:terms(s).filter(w=>q.includes(w)).length})).sort((a,b)=>b.rank-a.rank||a.i-b.i)[0].s;
  return {type:'excerpt',text:snippet.length>430?snippet.slice(0,427)+'…':snippet,hits};
 }
 return {type:'chapter',text:'I found related video chapters, but there’s no transcript evidence for a reliable answer. Open a timestamp below to hear the original discussion.',hits};
}
export function auditBadge(ref) {
 if (!ref || !safeLink(ref.sourceUrl) || !ref.note || !ref.locator) return 'Unverified';
 return ({verified:'Verified',matched:'Matching text',incorrect:'Incorrect citation',disputed:'Disputed'})[ref.status]??'Unverified';
}
