// Verify a public GitHub repository without sending credentials. Do not execute remote files.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {entryFromManifest,validateIndex} from '../market/schema.mjs';
import {inspectPackage} from '../market/package.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
async function main(){
  const slug=process.argv[2]||'';
  if(!/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(slug)){
    throw Error('用法 npm run verify:remote -- 用户名/仓库名');
  }
  const base=new URL('https://raw.githubusercontent.com/'+slug+'/main/');
  async function get(path,limit) {
    const url=new URL(path,base);
    if (!url.href.startsWith(base.href)) throw Error('发现仓库外下载地址');
    const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(30000)});
    if(!r.ok) throw Error(path+' 返回 HTTP '+r.status);
    let size=0;
    const parts=[];
    for await(const part of r.body){
      size+=part.length;
      if(size>limit)throw Error(path+' 超出预期大小');
      parts.push(part);
    }
    return Buffer.concat(parts);
  }
  const expected=validateIndex(JSON.parse(await readFile('index.json','utf8')));
  const actual=validateIndex(JSON.parse((await get('index.json',2*1024*1024)).toString('utf8')));
  if(!isDeepStrictEqual(actual,expected))throw Error('线上目录和本地不一致，检查分支、提交和缓存。');
  if(!actual.plugins.length)throw Error('目录为空');
  for(const item of actual.plugins){
    const path='dist/'+item.id+'.zip';
    if(new URL(item.download.url,base).href!==new URL(path,base).href)throw Error('下载地址不匹配 '+item.id);
    const bytes=await get(path,4*1024*1024);
    const m=inspectPackage(bytes);
    const fields=entryFromManifest(m);
    for(const key of new Set([...Object.keys(fields),'description'])){
      if(!isDeepStrictEqual(item[key],fields[key]))throw Error(path+' 清单字段不匹配 '+key);
    }
    if(bytes.length!==item.download.size||sha(bytes)!==item.download.sha256||
       !bytes.equals(await readFile(path)))
      throw Error('下载内容与本地或目录不符 '+path);
    console.log('通过',m.id,m.version,bytes.length,'bytes');
  }
  console.log('公开访问与安装包校验通过',new URL('index.json',base).href);
}
main().catch(e=>{console.error('未通过',e.message,e.cause?.message||'');process.exitCode=1;});
