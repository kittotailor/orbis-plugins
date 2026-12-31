import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { buildPackage } from '../market/package.mjs';
import { validateIndex } from '../market/schema.mjs';
test('构建产物逐字节匹配源码，索引、插件目录与 ZIP 一一对应',async()=>{
  const index=validateIndex(JSON.parse(await readFile('index.json','utf8')));
  assert.ok(index.plugins.length > 0, '订阅目录不能为空');
  const meta=JSON.parse(await readFile('market/repo-meta.json','utf8'));
  assert.equal(index.name,meta.name);
  assert.equal(index.description,meta.description);
  const dirs=(await readdir('plugins',{withFileTypes:true})).filter(x=>x.isDirectory());
  const generated=[];
  for (const dir of dirs) {
    const {manifest,zip}=await buildPackage('plugins/'+dir.name);
    const file=manifest.id+'.zip';
    generated.push(file);
    assert.ok(zip.equals(await readFile('dist/'+file)), '请先重新构建 '+file);
    const entry=index.plugins.find(row=>row.id===manifest.id);
    assert.ok(entry&&entry.version===manifest.version,'清单版本不匹配 '+file);
    assert.equal(entry.download.url,'dist/'+file,'必须使用仓库内相对下载路径');
  }
  assert.equal(new Set(generated).size,dirs.length);
  assert.equal(dirs.length,index.plugins.length);
  assert.deepEqual((await readdir('dist')).sort(),generated.sort());
});
