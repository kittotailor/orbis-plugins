// Unofficial podcast player adapter. Only RSS metadata is cached by this connector.
// TheMoeWay -> Podcasts -> Nihongo con Teppei (beginner), SAKURA TIPS.
export default function createPlugin(host) {
 const feeds={
  t:{name:'Nihongo con Teppei',artist:'Teppei',rss:'https://nihongoconteppei.com/feed/',other:'https://nihongoconteppei.com/feed/podcast/'},
  s:{name:'SAKURA TIPS',artist:'Mari',rss:'https://anchor.fm/s/3c2daac8/podcast/rss'}
 };
 const sets=[
  ['t.start','开口第一周','初级 入门 初学 基础 问候 时间 学校 天气', '从自我介绍到说天气，每次听一集。第一遍听主题，第二遍模仿一个问题。',[1,2,3,4,5,6,7,9,11,15,17,20]],
  ['t.hobby','动漫、轻小说与游戏','漫画 动画 二次元 媒体 词汇 兴趣 爱好 吉卜力 娱乐','从喜欢的作品聊起。先听读书、漫画和吉卜力，再听四集漫画与游戏词汇。',[12,13,14,230,424,463,470,753,966,967,968,969,1210,1542,1543,1544,1545]],
  ['s.daily','从早饭到周末','早餐 食物 日常 运动 锻炼 散步 咖啡 健身 生活 天气 旅行','边吃早饭边听一集。只抓一个动词，听完换成自己的经历。',[44,55,69,77,10,106,109,195,220,226,281,308,345]],
  ['s.campus','在日本上学','校园 大学 日语学习 上学 图书馆 读书 电影','用学校、读书和大学生活的话题练习复述。留意不同日期重复出现的词。',[27,33,36,56,83,132,175,223,245,395,495]],
  ['t.learn','学习方法与校园','学习 研究生 大学 图书馆 朋友 输入 输出 复习','对照学习时间、词汇、输入和输出这几集，记一句可以直接用的表达。',[40,66,77,84,87,112,114,122,151,260,365,366,1031,1236]],
  ['t.all','初级全目录','初级 全集 全部 全目录 更新','按节目源的顺序列出公开单集，通常从新到旧。'],
  ['s.all','日常全目录','日常 全集 全部 全目录 更新','按节目源的顺序列出公开单集，通常从新到旧。']
 ];
 const meta=new Map(sets.map(s=>[s[0],s]));
 const norm=s=>String(s||'').toLowerCase().replace(/[\s.·、，｜・]/g,'');
 function info(id){
   if(!meta.has(id))throw host.error('NOT_FOUND','未找到这个播客专辑。');
   const [key,title,tags,summary,numbers]=meta.get(id), f=feeds[key[0]];
   return {id:key,title:title+'｜'+f.name,authors:[f.artist],artist:f.artist,url:f.rss,
     subtitle:f.name,description:summary+'\n'+f.name+' · 公开 RSS，原声日语。'+(numbers?'选集按学习顺序排列，编号沿用原节目。':''),
     tags:['日语',numbers?'主题选听':'全目录',...tags.split(' ')],sourceName:'日语听力',kind:'album'};
 }
 function paginate(items,n,size){
   if(!Number.isInteger(n)||n<1)throw host.error('BAD_INPUT','页码应从 1 开始。');
   return {items:items.slice((n-1)*size,n*size),nextPage:n*size<items.length?n+1:null};
 }
 function list({query='',page=1,filter={}}){
   if(typeof query!=='string')throw host.error('BAD_INPUT','请用文字搜索。');
   const choice=Array.isArray(filter?.show)?filter.show[0]:filter?.show;
   const q=norm(query);
   return paginate(sets.map(s=>info(s[0])).filter(x=>(!choice||choice==='all'||x.id[0]===choice)&&norm([x.title,x.artist,x.description,...x.tags,'日语听力 播客 podcast 日本語'].join(' ')).includes(q)),page,30);
 }
 function unescapeText(str){
   return str.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi,'$1').replace(/<[^>]*>/g,'').replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(m,k)=>{
     if(k[0]==='#'){let n=k[1].toLowerCase()==='x'?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=1114111?String.fromCodePoint(n):'';}
     return {amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' '}[k.toLowerCase()]||m;
   }).trim().replace(/\s+/g,' ');
 }
 function pick(s,re){const m=re.exec(s);return m?unescapeText(m[1]):'';}
 function parse(feed,xml){
   const out=[],dupes=new Set();
   const rx=/<item(?:\s[^>]*)?>([\s\S]*?)<\/item\s*>/gi;
   let m;
   while((m=rx.exec(xml))){
     const src=m[1];
     const title=pick(src,/<title(?:\s[^>]*)?>([\s\S]*?)<\/title>/i);
     const guid=pick(src,/<guid(?:\s[^>]*)?>([\s\S]*?)<\/guid>/i);
     const url=pick(src,/<enclosure\b[^>]*?\surl\s*=\s*["']([^"']+)["']/i).replace(/^http:\/\//i,'https://');
     if(!title||!guid||guid.length>240||dupes.has(guid)||/[\s\\\x00-\x1f]/.test(url))continue;
     if(feed==='t'&&!/^https:\/\/(?:media\.blubrry\.com\/nihongo_con_teppei\/)?nihongoconteppei\.com\/wp-content\/uploads\/[^?#]+\.(?:mp3|m4a)(?:\?.*)?$/i.test(url))continue;
     if(feed==='s'&&!/^https:\/\/anchor\.fm\/s\/3c2daac8\/podcast\/play\/[0-9]+\/https%3a%2f%2fd3ctxlq1ktw2nl\.cloudfront\.net%2f/i.test(url))continue;
     const number=Number(pick(title,/^[#＃]?\s*(\d+)/));
     const dur=pick(src,/<itunes:duration>([\d:]+)<\/itunes:duration>/i);
     const seconds=dur.split(':').reduce((s,v)=>60*s+Number(v),0);
     const id=feed+':'+encodeURIComponent(guid);
     out.push({id,title,number,url,durationMs:seconds>0&&seconds<86400?seconds*1000:0});
     dupes.add(guid);
   }
   if(!out.length)throw host.error('PARSE_ERROR','没有找到可播放的单集，节目源可能已变更。');
   return out;
 }
 async function directory(feed){
   const key='rss-v1-'+feed;
   const saved=await host.cache.get(key,{encoding:'utf8'});
   if(saved){try{return JSON.parse(saved);}catch{}}
   const f=feeds[feed];let error;
   for(const url of [f.rss,f.other].filter(Boolean)){
     try{
       const res=await host.request({method:'GET',url});
       if(res.status===429)throw host.error('RATE_LIMITED','请稍后再试。');
       if(res.status!==200)throw host.error('HTTP_ERROR','节目源返回 '+res.status+'。');
       const rows=parse(feed,res.body);
       try{await host.cache.set(key,JSON.stringify(rows),{encoding:'utf8',ttlMs:1800000});}catch{}
       return rows;
     }catch(e){if(['RATE_LIMITED','CANCELLED','PERMISSION_DENIED'].includes(e.code))throw e;error=e;}
   }
   throw error||host.error('SOURCE_ERROR','请检查播客网络连接。');
 }
 async function tracks(itemId){
   info(itemId);
   const rows=await directory(itemId[0]), order=meta.get(itemId)[4];
   if(!order)return rows;
   const selected=order.map(n=>rows.find(t=>t.number===n)).filter(Boolean);
   if(!selected.length)throw host.error('NOT_FOUND','节目源已变更，请改从全目录选听。');
   return selected;
 }
 return {
   async latest(input){return list({...input,query:''});},
   async filters(){return {items:{show:{title:'节目',max:1,default:'all',options:{all:'全部',t:feeds.t.name,s:feeds.s.name}}}};},
   async search(input){return list(input);},
   async detail({itemId}){return info(itemId);},
   async chapters({itemId,page=1}){
     const res=paginate(await tracks(itemId),page,200);
     return {...res,items:res.items.map(t=>({id:itemId+':'+t.id,title:t.title,artist:feeds[itemId[0]].artist,...(t.durationMs?{durationMs:t.durationMs}:{})}))};
   },
   async resolve({itemId,chapterId}){
     const entry=(await tracks(itemId)).find(t=>itemId+':'+t.id===chapterId);
     if(!entry)throw host.error('NOT_FOUND','未找到单集，请刷新播客目录。');
     const url=entry.url;
     const mp3=/\.mp3(?:$|\?)/i.test(url);
     const source={id:entry.id,label:feeds[itemId[0]].name,url,mimeType:mp3?'audio/mpeg':'audio/mp4',expiresAt:null};
     return {kind:'audio',sources:[source]};
   }
 };
}
