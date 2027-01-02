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

test('拷贝漫画 · 浏览筛选、翻页与封面域名限制', async () => {
  const run = await make('mangacopy', async ({url}) => {
    assert.equal(url, 'https://www.mangacopy.com/comics?ordering=-popular&status=1&offset=50&limit=50');
    const data = "[{'path_word': 'abc', 'name': '漫画', 'cover': 'https://example.org/cover/test.png', 'author': [{'name': '甲'}]}]";
    return {status: 200, body: '<div class="row exemptComic-box" total="105" list="' + data.replaceAll("'", '&#x27;') + '"></div>'};
  });
  await run('filters');
  const result = await run('latest', {page: 2, filter: {sort: ['hot'], state: 'done'}});
  assert.equal(result.nextPage, 3);
  assert.equal(result.items[0].cover, undefined);
  assert.deepEqual(result.items[0].authors, ['甲']);
  await assert.rejects(run('latest', {page: 0}), {code: 'BAD_INPUT'});
});

test('拷贝漫画 · Android 默认请求会跳转到没有列表和详情的移动网页', async () => {
  const mobile = {status: 200, url: 'https://www.mangacopy.com/h5', body: '<div id=app></div><script src="/copyh5/app.js"></script>'};
  const run = await make('mangacopy', async ({url, headers}) => {
    const ua = new Headers(headers).get('user-agent') || 'Android Mobile';
    if (/Android|Mobile/i.test(ua)) return mobile;
    if (url.endsWith('/comic/sample')) return {status: 200, body: '<h6>示例</h6>'};
    const rows = JSON.stringify([{path_word: 'sample', name: '示例', cover: '', author: []}]);
    return {status: 200, body: '<div class="exemptComic-box" total="1" list="' + rows.replaceAll('"', '&quot;') + '"></div>'};
  });
  const {items} = await run('latest', {page: 1});
  assert.equal(items[0].id, 'sample');
  assert.equal((await run('detail', {itemId: items[0].id})).title, '示例');
  const redirected = await make('mangacopy', async () => mobile);
  await assert.rejects(redirected('latest', {page: 1}), /移动网页版/);
});

test('拷贝漫画 · 搜索编码、去重和异常响应', async () => {
  const row = {path_word: 'test', name: 'A &amp; B', cover: 'https://st.mangafunb.fun/t/test/cover/1.jpg'};
  const run = await make('mangacopy', async ({url}) => {
    assert.ok(url.endsWith('?offset=12&platform=2&limit=12&q=A%20%26%20B&q_type='));
    return {status: 200, body: JSON.stringify({code: 200, results: {list: [row, row], total: 14}})};
  });
  const result = await run('search', {query: 'A & B', page: 2});
  assert.equal(result.nextPage, null);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].title, 'A & B');
  assert.equal(result.items[0].cover.url, row.cover);
  for (const [status, code] of [[429,'RATE_LIMITED'], [404,'NOT_FOUND'], [403,'ACCESS_DENIED'], [200,'PARSE_ERROR']]) {
    const unavailable = await make('mangacopy', async () => ({status, body: '<html></html>'}));
    await assert.rejects(unavailable('search', {query: 'test'}), {code});
  }
});

test('拷贝漫画 · 作品链接、更新日期、原站阅读入口与作品隔离', async () => {
  const url = 'https://www.mangacopy.com/comic/test';
  let count = 0;
  const run = await make('mangacopy', async request => {
    count++;
    if (request.url === url + '/chapter/id-1') return {status: 200, body:
      '<ul class="comicContent-list comic-size-2"></ul><div class="comicContainerAds"><img src="https://s3.mangafunb.fun/static/ads/a.jpg"></div>'};
    assert.equal(request.url, url);
    return {status: 200, body: '<h6>示例</h6><span>最後更新：</span><span>2026-01-01</span>' +
      '<a href="/comic/other/chapter/foo">无关</a><a href="/comic/test/chapter/id-1">開始閱讀</a>'};
  });
  const itemId = 'test';
  assert.equal((await run('search', {query: url})).items[0].id, itemId);
  assert.equal((await run('detail', {itemId})).url, url);
  assert.equal((await run('checkUpdate', {itemId})).update, '2026-01-01');
  const chapters = await run('chapters', {itemId});
  assert.equal(chapters.items.length, 1);
  assert.equal(chapters.items[0].id, 'test:id-1');
  await assert.rejects(run('read', {itemId, chapterId: 'test:id-1'}),
    e => e.code === 'UNSUPPORTED_MEDIA' && !e.verifyUrl && e.message.includes(url + '/chapter/id-1'));
  assert.ok((await run('detail', {itemId})).description.includes(url + '/chapter/id-1'));
  await assert.rejects(run('read', {itemId, chapterId: 'other:foo'}), {code: 'NOT_FOUND'});
  await assert.rejects(run('detail', {itemId: '../abc'}), {code: 'BAD_INPUT'});
  assert.equal(count, 2);
});

async function readFixture(body, status = 200) {
  const itemId = 'demo', chapterId = 'demo:one';
  const run = await make('mangacopy', async ({url}) => {
    if (url === 'https://www.mangacopy.com/comic/demo') return {status: 200, body:
      '<h6>样例</h6><a href="/comic/demo/chapter/one">开始阅读</a>'};
    assert.equal(url, 'https://www.mangacopy.com/comic/demo/chapter/one');
    return {status, body};
  });
  return run('read', {itemId, chapterId});
}

test('拷贝漫画 · 静态正文按原顺序返回，忽略广告、封面和加载图', async () => {
  const result = await readFixture(
    '<img src="/other.jpg"><ul class="comicContent-list">' +
    '<li><img src="/static/ads/x.jpg"></li><li><img src="/x/cover/a.jpg"></li>' +
    '<li><img data-src="//st.mangafunb.fun/d/demo/02.jpg" src="/loading.jpg"></li>' +
    '<li><img src="/demo/01.webp"></li></ul>');
  assert.equal(result.kind, 'manga');
  assert.deepEqual(result.pages.map(p => p.url), [
    'https://st.mangafunb.fun/d/demo/02.jpg', 'https://www.mangacopy.com/demo/01.webp'
  ]);
  assert.equal(result.pages[0].headers.Referer, 'https://www.mangacopy.com/comic/demo/chapter/one');
});

test('拷贝漫画 · 拒绝混入外域、缺少正文区和原站限制分别报告', async () => {
  await assert.rejects(readFixture('<ul class="comicContent-list"><li><img src="/ok.jpg">' +
    '<img src="https://st.mangafunb.fun.example.org/r.jpg"></li></ul>'), {code:'UNSUPPORTED_MEDIA'});
  await assert.rejects(readFixture('<html><img src="/ads/banner.jpg"></html>'), {code:'PARSE_ERROR'});
  await assert.rejects(readFixture('', 210), {code:'ACCESS_DENIED'});
  await assert.rejects(readFixture('', 429), {code:'RATE_LIMITED'});
});
