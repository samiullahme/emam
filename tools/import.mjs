import {readFile,writeFile,rename,stat} from 'node:fs/promises';
import {parseCaptions} from '../dist/core.mjs';
const [, , videoId, path]=process.argv;
if(!videoId||!path){console.error('Usage: npm run import -- <YouTube ID> <captions.srt|captions.vtt>');process.exit(1);}
const file=new URL('../dist/data/pilot.json',import.meta.url);
try{
 const corpus=JSON.parse(await readFile(file,'utf8'));
 const v=corpus.videos.find(v=>v.id===videoId);
 if(!v)throw Error('Video ID not in the corpus.');
 if((await stat(path)).size>4_000_000)throw Error('Caption files must be under 4 MB.');
 const segments=parseCaptions(await readFile(path,'utf8'),videoId,v.duration);
 corpus.transcripts=corpus.transcripts.filter(s=>s.videoId!==videoId).concat(segments);
 const temp=new URL('./pilot.json.tmp',file);
 await writeFile(temp,JSON.stringify(corpus,null,2)+'\n');await rename(temp,file);
 console.log('Indexed '+segments.length+' segments for session '+v.session+'.');
}catch(e){console.error(e.message);process.exitCode=1;}
