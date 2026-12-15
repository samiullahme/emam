import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFile} from 'node:fs/promises';
import {answer,auditBadge,parseCaptions,yt,clock} from '../dist/core.mjs';
import {makeServer} from '../server.mjs';
const data=JSON.parse(await readFile(new URL('../dist/data/pilot.json',import.meta.url),'utf8'));
const v=data.videos.find(v=>v.session===262);
const sample='WEBVTT\n\n00:58:02.000 --> 00:58:10.000\nA fictional caption mentions zakat and a friend in debt.\n\n00:58:11.000 --> 00:58:19.000\nTest caption only.';
test('seed integrity, source IDs, upload dates, durations and ordering',()=>{
 assert.equal(data.videos.length,10);assert.equal(new Set(data.videos.map(v=>v.id)).size,10);
 assert.equal(data.chapters.length,46); assert.equal(data.reviews.length,7);
 for(const v of data.videos){assert.ok(v.duration>0 && Number.isInteger(v.duration));assert.ok(Date.parse(v.publishedAt));assert.match(yt(v.id),/^https:\/\/www\.youtube\.com\/watch/);}
 for(const x of data.chapters){assert.ok(data.videos.some(v=>v.id===x.videoId&&x.start<v.duration));}
});
test('question finds a source timestamp without passing a chapter off as an answer',()=>{
 const a=answer(data,'Giving zakat to a friend in debt');assert.equal(a.type,'chapter');assert.equal(a.hits[0].video.session,262);
 assert.equal(yt(a.hits[0].video.id,a.hits[0].start),'https://www.youtube.com/watch?v=LkH19xH87ZA&t=3482s');
 assert.equal(clock(a.hits[0].start),'58:02');
 assert.equal(answer(data,'exoplanet spectroscopy').type,'none');
});
test('WebVTT and SRT ingestion and malformed rejection',()=>{
 const segments=parseCaptions(sample,v.id,v.duration);
 assert.equal(segments[0].start,3482);assert.equal(segments[0].end,3499);assert.equal(segments.length,1);
 assert.equal(parseCaptions('1\n00:00:02,000 --> 00:00:04,000\n<em>Hello</em>',v.id)[0].text,'Hello');
 assert.throws(()=>parseCaptions('not a timestamp',v.id));assert.throws(()=>parseCaptions(sample,v.id,10));
 assert.equal(answer({...data,transcripts:segments,chapters:[]},'zakat friend debt').type,'excerpt');
});
test('incorrect citations require a source link, locator, and evidence note',()=>{
 assert.equal(auditBadge({status:'incorrect',sourceUrl:'javascript:alert(1)',locator:'X',note:'Mismatch'}),'Unverified');
 assert.equal(auditBadge({status:'incorrect',sourceUrl:'https://example.org/text',locator:'Book 1',note:'Mismatch'}),'Incorrect citation');
});
async function start(t,opts={}) {
 const s=makeServer(opts);await new Promise(resolve=>s.listen(0,'127.0.0.1',resolve));t.after(()=>s.close());
 return 'http://127.0.0.1:'+s.address().port;
}
test('local HTTP app, search API and traversal guard',async t=>{
 const url=await start(t,{env:{}});
 const homepage=await fetch(url);assert.match(await homepage.text(),/EMAM Q&A Explorer/);
 assert.equal((await fetch(url+'/data/pilot.json')).status,200);
 assert.equal((await fetch(url+'/.env')).status,404);
 const r=await fetch(url+'/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'online nikah'})});
 assert.equal((await r.json()).type,'chapter');
});
test('GPT adapter limits sources to supplied transcript IDs and falls back when invalid',async t=>{
 const corpus={...data,transcripts:parseCaptions(sample,v.id,v.duration),chapters:[]};
 let good=true;
 const fake=async(_url,opts)=>{assert.equal(opts.headers.Authorization,'Bearer fake');assert.match(opts.body,/S1/);return Response.json({choices:[{message:{content:JSON.stringify({answer:'An extractive test answer.',sources:[good?'S1':'S99']})}}]})};
 const url=await start(t,{env:{OPENAI_API_KEY:'fake',OPENAI_MODEL:'test'},fetcher:fake,corpus});
 const ask=async()=>(await fetch(url+'/api/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:'zakat friend debt'})})).json();
 assert.equal((await ask()).type,'generated');good=false;
 assert.equal((await ask()).type,'excerpt');
});

test('published special Q&A gives a reviewed answer and real timestamp with explicit reference status',()=>{
 const a=answer(data,'Who created God?');
 assert.equal(a.type,'reviewed');assert.match(a.text,/uncreated/);
 assert.equal(yt(a.hits[0].video.id,a.hits[0].start),'https://www.youtube.com/watch?v=Ze95k0VqsM8&t=3400s');
 assert.ok(a.hits[0].refs.some(r=>auditBadge(r)==='Verified'));
 assert.ok(a.hits[0].refs.some(r=>auditBadge(r)==='Matching text'));
 assert.equal(answer(data,'court ruling dishonest claim').type,'reviewed');
});

test('original question with two clauses uses the correct evidence for each answer',()=>{
 const a=answer(data,'What does Mirza say about lying to a judge, and who made God?');
 assert.equal(a.type,'custom');
 assert.equal(a.parts.length,2);
 assert.match(a.parts[0].text,/misleading a judge/);
 assert.match(a.parts[1].text,/uncreated/);
 assert.deepEqual(a.hits.map(h=>h.start),[1403,3400]);
});
test('original question can request a checked source, including an explicit subject',()=>{
 const a=answer(data,'Does faith make you act honestly if no one is watching, and which Quran verse does he use about divorce?');
 assert.match(a.parts[0].text,/accountable/);
 assert.match(a.parts[1].text,/Quran 2:231/);
 const b=answer(data,'Which Quran verse does he cite about divorce?');
 assert.match(b.text,/Quran 2:229/);
});
test('one unsupported question does not contaminate the other answer',()=>{
 const a=answer(data,'Who made God, and what is the capital of Argentina?');
 assert.equal(a.type,'custom');
 assert.equal(a.parts[0].type,'reviewed');
 assert.equal(a.parts[1].type,'none');
 assert.equal(a.hits.length,1);
 assert.equal(answer(data,'How many planets orbit the sun according to Allah?').type,'none');
});
test('free-form duration question returns metadata with the full video link',()=>{
 const a=answer(data,'How long is session 262?');
 assert.equal(a.type,'metadata'); assert.match(a.text,/1:53:33/);
 assert.equal(yt(a.hits[0].video.id,a.hits[0].start),'https://www.youtube.com/watch?v=LkH19xH87ZA');
});

test('references do not jump across chapter-only or unmatched topics',()=>{
 const chapter=answer(data,'Who made God? Can I give zakat to a friend in debt? Which verse?');
 assert.deepEqual(chapter.parts.map(x=>x.type),['reviewed','chapter','none']);
 assert.match(chapter.parts[2].text,/doesn’t have a checked reference/);
 const empty=answer(data,'Who made God? What do dinosaurs eat? Which verse?');
 assert.equal(empty.parts[2].type,'none');
 assert.match(empty.parts[2].text,/couldn’t identify a clip/);
 const explicit=answer(data,'Who made God? Which verse about dinosaurs? Which hadith?');
 assert.deepEqual(explicit.parts.map(x=>x.type),['reviewed','none','none']);
});
test('chapter matches retain context for video metadata',()=>{
 const a=answer(data,'Can someone use zakat for a friend in debt, and when was that video published?');
 assert.deepEqual(a.parts.map(x=>x.type),['chapter','metadata']);
 assert.match(a.parts[1].text,/Nov 26, 2026.*1:53:33/);
});
test('consecutive reference questions stay on topic',()=>{
 const a=answer(data,'Who created God? Which verse? Which hadith?');
 assert.match(a.parts[1].text,/Quran 112:2–4/);
 assert.match(a.parts[2].text,/Bukhari 3276/);
 const b=answer(data,'Who created God? How long is that clip? Which verse?');
 assert.equal(b.parts[1].type,'metadata');
 assert.match(b.parts[2].text,/Quran 112:2–4/);
});
