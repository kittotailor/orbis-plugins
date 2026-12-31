import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest,validateMethods,validateResult} from '../sdk/validate.mjs';
async function make(dir,route){
 const root=new URL('../plugins/'+dir+'/',import.meta.url);
 const manifest=validateManifest(JSON.parse(await readFile(new URL('manifest.json',root),'utf8')));
 const host=createTestHost({manifest,request:route});
 const p=validateMethods((await import(new URL('index.js',root))).default(host),manifest);
 return async(method,data={})=>validateResult(method,await p[method](data),manifest,data);
}
const noRequest=()=>{throw Error('unexpected network access')};
test('青空 · 本地查找、筛选、书目边界',async()=>{
 const run=await make('aozora',noRequest);
 await run('settings');await run('filters');
 assert.equal((await run('latest',{page:1})).items.length,36);
 assert.equal((await run('search',{query:'选读',page:1})).nextPage,null);
 for(const q of ['去年的树','去年の木','きょねんのき','キョネンノキ','4719']){
   assert.equal((await run('search',{query:q,page:1})).items[0].id,'4719');
 }
 assert.equal((await run('search',{query:'',filter:{shelf:['mystery']}})).items.length,4);
 assert.equal((await run('search',{query:'###ZZ###'})).items.length,0);
 assert.equal((await run('search',{query:'',page:271})).items.length,30);
 assert.equal((await run('search',{query:'',page:272})).nextPage,null);
 await assert.rejects(run('detail',{itemId:'../A'}),{code:'NOT_FOUND'});
 await assert.rejects(run('latest',{page:0}),{code:'BAD_INPUT'});
});
test('青空 · 字节解码、原注复读、署名和错误处理',async()=>{
 let requests=0;
 const run=await make('aozora',async({url})=>{
   assert.equal(url,'https://www.aozora.gr.jp/cards/000121/files/4719_13221.html');
   requests++;
   return {status:200,body:Buffer.concat([Buffer.from('<div class="main_text"><ruby><rb>'),Buffer.from([0x96,0xd8]),Buffer.from('</rb><rp>(</rp><rt>'),Buffer.from([0x82,0xab]),Buffer.from('</rt></ruby><br/>hello &amp; goodbye</div><div class="bibliographical_information">credits</div>')])};
 });
 const itemId='4719';
 await run('detail',{itemId});
 const chapters=await run('chapters',{itemId,page:1});
 assert.equal(chapters.items.length,2);
 assert.equal(chapters.nextPage,null);
 const q={itemId,chapterId:chapters.items[0].id};
 assert.deepEqual((await run('read',q)).blocks.map(t=>t.text),['木（き）','hello & goodbye']);
 assert.equal((await run('read',{...q,settings:{ruby:'false'}})).blocks[0].text,'木');
 assert.equal((await run('read',{...q,chapterId:'4719:credits'})).blocks[0].text,'credits');
 await assert.rejects(run('read',{itemId,chapterId:'637:p0'}),{code:'NOT_FOUND'});
 assert.equal(requests,1);
 const none=await make('aozora',async()=>({status:404,body:'missing'}));
 await assert.rejects(none('chapters',{itemId}),{code:'NOT_FOUND'});
 const bad=await make('aozora',async()=>({status:200,body:'<html>bad</html>'}));
 await assert.rejects(bad('chapters',{itemId}),{code:'PARSE_ERROR'});
});
test('日语听力 · 目录分页、稳定 ID、公开音源白名单与节目选择',async()=>{
 let requests=0;
 const one=(id,url)=>'<item><guid>g'+id+'</guid><title>#'+id+' abc &amp; xyz</title><enclosure url="'+url+'"/></item>';
 const xml='<rss>'+Array.from({length:201},(_,i)=>one(i+1,'http://media.blubrry.com/nihongo_con_teppei/nihongoconteppei.com/wp-content/uploads/test'+i+'.mp3')).join('')+one(2,'https://nihongoconteppei.com/wp-content/uploads/other.mp3')+one(202,'https://example.org/a.mp3')+'</rss>';
 const run=await make('listen',async()=>{requests++;return {status:200,body:xml};});
 await run('filters');
 const all=await run('search',{query:'日语',page:1});
 assert.equal(all.items.length,7);assert.equal(all.nextPage,null);
 const itemId='t.all';
 await run('detail',{itemId});
 const first=await run('chapters',{itemId,page:1});
 assert.equal(first.nextPage,2);
 const last=await run('chapters',{itemId,page:2});
 assert.equal(last.items.length,1);assert.equal(last.nextPage,null);
 const res=await run('resolve',{itemId,chapterId:first.items[0].id});
 assert.match(res.sources[0].url,/^https:\/\/media\.blubrry\.com\//);
 assert.equal((await run('chapters',{itemId:'t.start'})).items.length,12);
 await assert.rejects(run('resolve',{itemId,chapterId:'s.all:x'}),{code:'NOT_FOUND'});
 await assert.rejects(run('detail',{itemId:'fake'}),{code:'NOT_FOUND'});
 assert.equal(requests,1);
 const bad=await make('listen',async()=>({status:200,body:'<item><guid>1</guid></item>'}));
 await assert.rejects(bad('chapters',{itemId:'s.all'}),{code:'PARSE_ERROR'});
});
