// Public catalogue and web entry check. Does not test native manga rendering.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import createPlugin from '../plugins/mangacopy/index.js';
import {createTestHost} from '../sdk/host-helpers.mjs';
import {validateManifest, validateMethods, validateResult} from '../sdk/validate.mjs';

const manifest = validateManifest(JSON.parse(await readFile('plugins/mangacopy/manifest.json', 'utf8')));
const options = () => ({redirect: 'error', signal: AbortSignal.timeout(30000)});
// Simulate a tablet host. An unmodified Node fetch hides the mobile redirect.
const runtime = {platform: 'android', userAgent: 'Mozilla/5.0 (Linux; Android 14; Tablet) AppleWebKit/537.36 Chrome/132.0.0.0 Safari/537.36'};
const host = createTestHost({manifest, runtime, request: async ({url, headers}) => {
  const outgoing = new Headers(headers);
  if (!outgoing.has('user-agent')) outgoing.set('user-agent', runtime.userAgent);
  const response = await fetch(url, {...options(), headers: outgoing});
  return {status: response.status, url: response.url, body: await response.text()};
}});
const plugin = validateMethods(createPlugin(host), manifest);
async function run(method, input) {
  return validateResult(method, await plugin[method](input), manifest, input);
}
const latest = await run('latest', {page: 1});
assert.ok(latest.items.length);
console.log('发现列表', latest.items.length, '项');
const results = await run('search', {query: '棋魂', page: 1});
const itemId = 'qihun';
assert.ok(results.items.some(item => item.id === itemId));
const detail = await run('detail', {itemId});
assert.equal(detail.title, '棋魂');
const cover = await fetch(detail.cover.url, options());
assert.ok(cover.ok && cover.headers.get('content-type')?.startsWith('image/'));
await cover.body.cancel();
console.log('搜索、详情与封面通过', detail.title, detail.update);
const chapters = await run('chapters', {itemId, page: 1});
const chapterId = chapters.items[0].id;
let url;
try {
  await plugin.read({itemId, chapterId});
} catch (error) {
  if (error.code !== 'ACCESS_DENIED') throw error;
  url = error.verifyUrl;
}
assert.match(url, /^https:\/\/www\.mangacopy\.com\/comic\/qihun\/chapter\/[\w-]+$/);
const page = await fetch(url, options());
assert.equal(page.status, 200);
const heading = (await page.text()).match(/<h4 class="header">([^<]+)<\/h4>/)?.[1];
assert.match(heading, /^棋魂\/.+/);
console.log('原站网页入口通过', heading, url);
console.log('检查范围为目录与网页入口，不含 Orbis 原生翻页或图片加载。');
