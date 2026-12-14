import {answer,parseCaptions,clock,yt,safeLink,auditBadge} from './core.mjs';
const $=s=>document.querySelector(s);
function el(tag,text,classes){const x=document.createElement(tag);if(text!=null)x.textContent=text;if(classes)x.className=classes;return x;}
function link(str,url){const a=el('a',str);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;}
const dateFmt=new Intl.DateTimeFormat('en',{dateStyle:'medium',timeZone:'UTC'});
const meta=v=>dateFmt.format(new Date(v.publishedAt))+' · '+clock(v.duration)+' total · '+v.channel;
let data,imported=[],latest=0;
function visibleData(){return {...data,transcripts:[...data.transcripts.filter(x=>!imported.some(y=>y.videoId===x.videoId)),...imported]}}
function counts(){
 const d=visibleData();$('#video-count').textContent=d.videos.length;$('#chapter-count').textContent=d.chapters.length;
 $('#review-count').textContent=d.reviews.filter(x=>x.summary).length;
}
function renderVideos(){
 for(const v of data.videos){
  const c=el('article',null,'card');
  c.append(el('div',typeof v.session==='number'?'SESSION '+v.session:'SPECIAL Q&A','eyebrow'),el('h3',v.title),el('p',meta(v),'quiet'));
  const l=el('div',null,'links');l.append(link('Watch on YouTube',yt(v.id)));
  if(safeLink(v.source))l.append(link('Video catalog',v.source));c.append(l);
  $('#videos').append(c);const opt=el('option',v.title);opt.value=v.id;$('#video-select').append(opt);
 }
}
const labels={none:'No answer found',chapter:'Chapter match only',reviewed:'Reviewed answer',excerpt:'Transcript excerpt',generated:'AI summary of transcripts',custom:'Answer to your question',metadata:'Video details'};
function render(result,question){
 const x=$('#results');x.hidden=false;
 const top=el('div',null,'answer');top.append(el('div',labels[result.type]||'Archive result','tag'));
 top.append(el('h3',question,'asked-question'));
 if(result.parts?.length){
  for(const part of result.parts){
   const section=el('div',null,'answer-part');
   section.append(el('h4',part.question),el('p',part.text));
   top.append(section);
  }
 } else top.append(el('p',result.text));
 x.replaceChildren(el('h2','Archive answer'),top);
 for(const h of result.hits){
  const c=el('article',null,'result-card');
  c.append(el('span',h.kind==='chapter'?'Chapter lead':h.kind==='review'?'Reviewed evidence':h.kind==='video'?'Video source':'Transcript evidence','tag'));
  c.append(el('h3',h.title||h.video.title),el('p',meta(h.video),'quiet'));
  c.append(link(h.kind==='video'?'Watch on YouTube':'Watch from '+clock(h.start)+(h.end?' to '+clock(h.end):''),yt(h.video.id,h.start)));
  if(safeLink(h.evidenceUrl)){const line=el('p',null,'quiet');line.append(link('Read transcript source',h.evidenceUrl));c.append(line);}
  if(!h.refs?.length&&h.kind!=='video')c.append(el('p',h.kind==='review'?'No reference was identified in this reviewed clip.':'References: not independently checked for this segment.','quiet'));
  for(const ref of h.refs||[]){
   const b=auditBadge(ref);const p=el('p',b+' · '+(ref.locator||'Reference not identified'),b==='Incorrect citation'?'warning':'quiet');
   if(ref.note&&b!=='Unverified')p.append(document.createTextNode(' · '+ref.note));
   if(safeLink(ref.sourceUrl)){p.append(document.createTextNode(' · '),link('Check cited source',ref.sourceUrl));}
   c.append(p);
  }
  x.append(c);
 }
 x.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
async function ask(q){
 if(!data||!q.trim())return;
 const seq=++latest;
 const local=answer(visibleData(),q); render(local,q);
 // Browser-imported captions never leave the device. The optional server uses only its indexed corpus.
 if(location.protocol==='file:'||imported.length||!local.hits.some(h=>h.kind==='transcript'))return;
 try{
  const r=await fetch(new URL('./api/ask',location.href),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q})});
  if(!r.ok||!r.headers.get('Content-Type')?.includes('application/json'))return;
  const remote=await r.json();if(seq===latest&&remote.type==='generated')render(remote,q);
 }catch{/* Local evidence remains usable. */}
}
$('#ask').addEventListener('submit',e=>{e.preventDefault();if($('#question').reportValidity())ask($('#question').value)});
for(const b of document.querySelectorAll('[data-q]'))b.onclick=()=>{$('#question').value=b.dataset.q;ask(b.dataset.q)};
$('#open-import').onclick=()=>$('#importer').showModal();
$('#close-import').onclick=()=>$('#importer').close();
$('#caption-form').addEventListener('submit',async e=>{
 e.preventDefault();const status=$('#import-status');
 try{
  if(!data)throw Error('The archive is still loading.');
  const file=$('#caption-file').files[0],v=data.videos.find(v=>v.id===$('#video-select').value);
  if(!file||!v)throw Error('Choose a video and a file.');
  if(file.size>4_000_000)throw Error('Caption files must be under 4 MB.');
  const chunks=parseCaptions(await file.text(),v.id,v.duration);
  imported=[...imported.filter(x=>x.videoId!==v.id),...chunks]; counts();
  status.textContent='Loaded '+chunks.length+' searchable segments for session '+v.session+'.';
  if($('#question').value.trim())ask($('#question').value);
 }catch(e){status.textContent=e.message}
});
try{
 const r=await fetch(new URL('./data/pilot.json',location.href));
 if(!r.ok)throw Error();data=await r.json();counts();renderVideos();
 $('#coverage').textContent=data.selection+' Reviewed answers use timestamped source material. Chapter leads link to the video without guessing the answer.';
}catch{
 $('#coverage').textContent='The archive could not load. Refresh, or start the local server if opening the source checkout.';
 $('#submit').disabled=true;$('#open-import').disabled=true;
}
