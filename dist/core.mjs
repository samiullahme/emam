const common = new Set('a an and about as at be can could did do does for from he how i in is it its me of on or should that the their there they to was what when where which who why will with would if no one any anyone someone make act use using says said say you your hai hain kya ke ka ki ko mein se par aur kaisay kaisa kese kare islam islamic mirza muhammad ali engineer emam'.split(' '));
const groups = [
 'salah salat namaz prayer prayers نماز', 'zakat zakaat zakah زکوٰۃ زکات','honest honesty honestly truthful truthfulness','watch watching watched watches observation observing','fair fairly fairness ethical ethics',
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
  ...data.reviews.filter(x=>x.summary).map(x=>({...x,text:x.summary,keywords:[x.keywords,...(x.facets||[]).map(f=>f.terms)].join(' '),kind:'review'}))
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
  if(item.kind==='review'){
   const anchors=matched.filter(w=>!new Set(['god','faith','religion','quran','hadith','evidence','law','society','existence']).has(w));
   if(!anchors.length&&coverage<0.75)score=0;
   if(item.videoId==='Ze95k0VqsM8'&&q.length>2&&matched.length<2)score=0;
   score*=1.15;
  }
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
function singleAnswer(data,question) {
 const hits=search(data,question);
 if(!hits.length)return {type:'none',text:'No close match in the indexed sessions. Try a shorter topic, for example “zakat” or “Friday sermon”.',hits};
 const top=hits[0];
 if(top.kind==='review') {
  const q=terms(question);
  const generic=new Set(['god','faith','religion','quran','hadith','law','society','existence']);
  const variants=(top.facets||[]).map(f=>({text:f.text,score:terms(f.terms).filter(w=>q.includes(w)).reduce((n,w)=>n+(generic.has(w)?0.25:1),0)})).filter(f=>f.score>0.25).sort((a,b)=>b.score-a.score);
  // Use the most relevant reviewed detail instead of returning the same summary for every wording.
  const chosen=variants[0]?.text||top.text;
  return {type:'reviewed',text:chosen,hits};
 }
 if(top.kind==='transcript') {
  const q=terms(question);
  const sentences=top.text.split(/(?<=[.!?۔؟])\s+/u);
  const snippet=sentences.map((s,i)=>({s,i,rank:terms(s).filter(w=>q.includes(w)).length})).sort((a,b)=>b.rank-a.rank||a.i-b.i)[0].s;
  return {type:'excerpt',text:snippet.length>430?snippet.slice(0,427)+'…':snippet,hits};
 }
 return {type:'chapter',text:'I found related video chapters, but there’s no transcript evidence for a reliable answer. Open a timestamp below to hear the original discussion.',hits};
}
const followCitation=/^(?:(?:and|also)\s+)?(?:(?:what|which)\s+)?(?:exact\s+)?(?:(?:quranic|quran)\s+)?(?:verse|ayah|ayat|hadith|sources?|references?|citations?|evidence)\b/i;
const timestampQ=/\b(?:when|upload(?:ed)?|publish(?:ed)?|date|how long|runtime|duration|length)\b/i;

function sourceAnswer(previous, question) {
 if(!previous)return null;
 const h=previous.hits[0]; if(!h)return null;
 const wantVerse=/\b(?:verse|ayah|ayat|quran)\b/i.test(question);
 const wantHadith=/\bhadith\b/i.test(question);
 const ids=(h.refs||[]).filter(r=>auditBadge(r)!=='Unverified'&&
    (!wantVerse||/^Quran/i.test(r.locator))&&(!wantHadith||!/^Quran/i.test(r.locator))).map(r=>r.locator);
 return {type:ids.length?'reviewed':'none',text:ids.length?'The checked reference'+(ids.length===1?' is ':'s are ')+ids.join('; ')+'. See the source notes for what matches.':'The archive doesn’t have a checked reference of that kind for this clip.',hits:[h]};
}
function aboutVideo(data, question, previous) {
 const isMetadata=timestampQ.test(question);
 const match=question.match(/\b(?:session|episode|video)\s*#?\s*(\d{2,3})\b/i);
 let v=match?data.videos.find(v=>Number(v.session)===Number(match[1])):null;
 if(!v&&isMetadata&&/\b(?:special|atheists?)\b/i.test(question))v=data.videos.find(v=>v.session==='Special Q&A');
 if(!v&&isMetadata&&/\b(?:that|this|it|clip|video)\b/i.test(question))v=previous?.hits[0]?.video;
 if(!v||!isMetadata)return null;
 const time=new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(v.publishedAt));
 return {type:'metadata',text:v.title+' was uploaded '+time+' (UTC) and runs '+clock(v.duration)+'.',hits:[{video:v,kind:'video',refs:[]}]};
}
export function answer(data,question) {
 const clean=String(question).trim().slice(0,500);
 // Split at independent question boundaries, not at compounds such as “faith and honesty”.
 const clauses=clean.split(/(?:[;\n]+|\?\s+(?=\S)|,?\s+(?:and|also|then)\s+(?=(?:who|what|why|how|which|when|where|does|did|can|is|was|will|give|show)\b))/i).map(x=>x.replace(/^[, ]+|[?; ]+$/g,'')).filter(Boolean).slice(0,4);
 if(!clauses.length)return singleAnswer(data,clean);
 const parts=[],hits=new Map(); let previous=null;
 for(const clause of clauses){
  const citation=followCitation.test(clause);
  const explicitTopic=citation?clause.match(/\b(?:about|on|for|regarding)\s+(.+)$/i)?.[1]:null;
  const topicEvidence=explicitTopic?singleAnswer(data,explicitTopic):previous;
  const metadata=aboutVideo(data,clause,previous);
  const current=metadata||(citation
   ? sourceAnswer(topicEvidence,clause)||{type:'none',text:'I couldn’t identify a clip to check for this reference.',hits:[]}
   : singleAnswer(data,clause));
  if(current.type==='none'&&clauses.length>1&&!followCitation.test(clause))current.text='I couldn’t find enough evidence in the archive for this part.';
  const direct=['reviewed','excerpt','metadata'].includes(current.type);
  const evidence=(clauses.length>1&&direct?current.hits.slice(0,1):clauses.length>1?current.hits.slice(0,2):current.hits);
  for(const h of evidence)hits.set(h.video.id+':'+(h.start??'video'),h);
  parts.push({question:clause,text:current.text,type:current.type});
  // A new subject replaces the previous one even without a reviewed answer.
  // Metadata for the same clip and consecutive citations keep the clip in view.
  if(citation){
   if(explicitTopic)previous=topicEvidence;
  }else if(!metadata||current.hits[0]?.video.id!==previous?.hits[0]?.video.id){
   previous=current;
  }
 }
 if(parts.length===1)return {type:parts[0].type,text:parts[0].text,hits:[...hits.values()]};
 return {type:'custom',text:parts.map(p=>p.text).join(' '),parts,hits:[...hits.values()].slice(0,8)};
}
export function auditBadge(ref) {
 if (!ref || !safeLink(ref.sourceUrl) || !ref.note || !ref.locator) return 'Unverified';
 return ({verified:'Verified',matched:'Matching text',incorrect:'Incorrect citation',disputed:'Disputed'})[ref.status]??'Unverified';
}
