// Writes the web code's own church-year, prophecy-search and AI-parsing output for feature:grow's parity tests.
// Run from the repo root: node android/tools/gen-grow-golden.js
const fs=require('fs');
const hub=fs.readFileSync('bibley-tools-hub.js','utf8');
const slice=hub.slice(hub.indexOf('  const pad = '),hub.indexOf('  const uid = p'));
const T=new Function(slice+'\nreturn {easter,orthodoxEaster,seasonOn,feastsOn,addDays,diffDays,dayStr};')();
const out={church:[]};
for(let y=2024;y<=2032;y++) out.church.push(`easter|${y}|${T.easter(y)}|${T.orthodoxEaster(y)}`);
for(let d='2025-11-01';d<='2028-02-01';d=T.addDays(d,1)){const s=T.seasonOn(d);out.church.push(`day|${d}|${s?s.name:''}|${T.feastsOn(d,{orthodox:true}).join(',')}`);}
const app=fs.readFileSync('bibley-app.js','utf8');
const a=app.indexOf('const BOOKS = [');const b=app.indexOf('const JSON_BIBLES');
const C=new Function(app.slice(a,b)+'\nreturn {BOOKS,findBookIndex};')();
global.window={BibleyCore:C}; global.document={body:{},documentElement:{}}; global.MutationObserver=class{observe(){}}; global.location={hostname:'x'};
const lib=JSON.parse(fs.readFileSync('bibley-prophecies.json','utf8'));
global.fetch=async()=>({ok:true,json:async()=>lib});
require(process.cwd()+'/bibley-prophecy.js');
const P=window.BibleyProphecy;
(async()=>{
 const qs=['Messiah born in Bethlehem','Babylon','End times','Daniel 9','Cyrus','Temple destroyed','Isaiah 53','isaiah','John 19:36','Ps 22','1 Cor 15','the last days judgment','Elijah','new heaven and earth','xyzzy','the of and','israel gathered again','virgin birth','Matthew 24','Rev','Nineveh','apocalypse'];
 out.search=[];for(const q of qs){const r=await P.search(q);out.search.push(q+'|'+r.map(x=>x.id).join(','));}
 const answer=`<think>hm</think>
Here you go:
PROPHECY: Micah 5:2 | Micah, c. 700 BC | FULFILLED | Matthew 2:1-6; John 7:42 | The ruler comes from Bethlehem.
1. **PROPHECY**: Isaiah 7:14 | Isaiah, c. 735 BC | Partly fulfilled | Matthew 1:22-23 | "A virgin conceives."
- PROPHECY: Daniel 9:24–27 | Gabriel to Daniel | Interpretations differ | none | Seventy weeks | with a pipe
PROPHECY: Zechariah 14:4 | Zechariah | FUTURE | Acts 1:11, 12 and Revelation 1:7 | His feet on the mount.
PROPHECY: nonsense | x | FUTURE | none | bad ref`;
 out.parse=P._test.parseAnswer(answer).map(x=>[x.p.name,x.p.c,x.p.v1,x.p.v2,x.who,x.status,x.ful.map(r=>`${r.name} ${r.c}:${r.v1}-${r.v2}`).join(';'),x.summary].join('|'));
 out.answer=answer;
 fs.writeFileSync('android/feature/grow/src/test/resources/web-golden.json',JSON.stringify(out));
 console.log(out.church.length,out.search.slice(0,3).map(s=>s.slice(0,150)),out.parse);
})();
