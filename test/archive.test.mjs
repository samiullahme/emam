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
