// Catalogue and server-rendered chapter images. Never run scripts from the site.
export default function createPlugin(host) {
  const base = 'https://www.mangacopy.com';
  const validId = id => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,200}$/.test(id);
  const bad = message => host.error('PARSE_ERROR', message);
  function itemUrl(id) {
    if (!validId(id)) throw host.error('BAD_INPUT', '作品 ID 无效。');
    return base + '/comic/' + id;
  }
  function checkPage(page) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000)
      throw host.error('BAD_INPUT', '页码无效。');
  }
  async function get(url) {
    // Android browser defaults redirect these HTML pages to a JS-only /h5 shell.
    const headers = url.startsWith(base + '/api/') ? {} :
      {'User-Agent': 'Orbis-Connector-Host/0.1 (Desktop; MangaCopy)'};
    const {status, body, url: finalUrl} = await host.request({method: 'GET', url, headers});
    if (status === 200 && (finalUrl?.startsWith(base + '/h5') ||
        (/<div\s+id=["']?app["']?\s*>\s*<\/div>/i.test(body) && body.includes('/copyh5/'))))
      throw bad('原站返回了移动网页版，缺少可解析的漫画目录。');
    if (status === 404) throw host.error('NOT_FOUND', '原站找不到该作品。');
    if (status === 429) throw host.error('RATE_LIMITED', '原站限制访问频率，请稍后重试。');
    if ([401, 403, 210].includes(status)) throw host.error('ACCESS_DENIED', '原站暂未开放访问。');
    if (status !== 200) throw host.error('HTTP_ERROR', '原站返回 HTTP ' + status);
    return body;
  }
  function clean(s) {
    return String(s || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
      .replace(/&(?:quot|#34);/g, '"').replace(/&(?:#x27|#39|apos);/gi, "'")
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  }
  function item(id, name, cover, authors) {
    const title = clean(name).slice(0, 1024);
    if (!title || !validId(id)) return null;
    const result = {id, title, url: itemUrl(id), sourceName: '拷贝漫画',
      authors: authors.map(clean).filter(Boolean).slice(0, 100)};
    if (typeof cover === 'string' && /^https:\/\/[a-z0-9-]+\.mangafunb\.fun\/[^\s\\?#]+\/cover\/[\w.-]+$/i.test(cover))
      result.cover = {url: cover};
    return result;
  }
  function list(rows, total, page, limit) {
    const items = [...new Map(rows.filter(Boolean).map(row => [row.id, row])).values()];
    if (!items.length && (rows.length || (page - 1) * limit < total))
      throw bad('无法解析漫画列表，请检查原站页面。');
    return {items, nextPage: items.length && page * limit < total ? page + 1 : null};
  }
  const choice = v => Array.isArray(v) ? v[0] : v;
  async function latest({filter, page = 1} = {}) {
    checkPage(page);
    const sort = choice(filter?.sort) === 'hot' ? '-popular' : '-datetime_updated';
    const state = choice(filter?.state);
    const status = state === 'ongoing' ? '&status=0' : state === 'done' ? '&status=1' : '';
    const html = await get(base + '/comics?ordering=' + sort + status + '&offset=' + (page - 1) * 50 + '&limit=50');
    const tag = html.match(/<div\b[^>]*\bexemptComic-box\b[^>]*>/i)?.[0] || '';
    const raw = tag.match(/\blist="([^"]*)"/)?.[1];
    const total = Number(tag.match(/\btotal="(\d+)"/)?.[1]);
    if (!raw || !Number.isSafeInteger(total)) throw bad('找不到原站的发现列表。');
    // The site embeds Python-style literal data. Read quoted fields only, never execute it.
    const data = raw.replace(/&#x27;|&#39;/gi, "'").replace(/&quot;/g, '"');
    const rows = [];
    const record = /['"]path_word['"]\s*:\s*['"]([\w-]+)['"],\s*['"]name['"]\s*:\s*(['"])((?:\\.|(?!\2)[^\\])*)\2,\s*['"]cover['"]\s*:\s*['"]([^'"]*)['"]/g;
    for (const m of data.matchAll(record)) {
      const by = data.slice(m.index + m[0].length).match(/^[^[]*\[([^\]]*)\]/)?.[1] || '';
      const authors = Array.from(by.matchAll(/['"]name['"]\s*:\s*['"]([^'"]+)['"]/g), a => a[1]);
      rows.push(item(m[1], m[3].replace(/\\(['"\\])/g, '$1'), m[4], authors));
    }
    return list(rows, total, page, 50);
  }
  async function search({query = '', page = 1, filter}) {
    checkPage(page);
    if (typeof query !== 'string' || query.length > 512) throw host.error('BAD_INPUT', '搜索词无效。');
    const q = query.trim();
    if (!q) return latest({filter, page});
    const link = q.match(/^https:\/\/www\.mangacopy\.com\/comic\/([\w-]+)\/?(?:[?#].*)?$/);
    if (link) return {items: page === 1 ? [(await details(link[1])).book] : [], nextPage: null};
    const text = await get(base + '/api/kb/web/searchda/comics?offset=' + (page - 1) * 12 +
      '&platform=2&limit=12&q=' + encodeURIComponent(q) + '&q_type=');
    let response;
    try { response = JSON.parse(text); } catch { throw bad('搜索接口未返回有效数据。'); }
    const data = response?.results;
    if (response?.code !== 200 || !Array.isArray(data?.list) || !Number.isInteger(data.total))
      throw bad('搜索结果格式已变化。');
    return list(data.list.map(row => item(row?.path_word, row?.name, row?.cover,
      Array.isArray(row?.author) ? row.author.map(a => a?.name) : [])), data.total, page, 12);
  }
  let recent;
  async function details(id) {
    const url = itemUrl(id);
    if (recent?.book.id === id && Date.now() < recent.expires) return recent;
    const html = await get(url);
    const links = pattern => Array.from(html.matchAll(pattern), m => clean(m[1])).filter(Boolean);
    const book = item(id, html.match(/<h6\b[^>]*>([\s\S]*?)<\/h6>/i)?.[1],
      html.match(/data-src="([^"]+\/cover\/[^"]+)"/i)?.[1],
      links(/<a href="\/author\/[^"]+"[^>]*>([^<]+)<\/a>/g));
    if (!book) throw bad('作品详情不可用，原站可能已调整页面。');
    book.tags = links(/<a href="\/comics\?theme=[^"]+"[^>]*>#?([^<]+)<\/a>/g)
      .filter(t => t.length <= 64).slice(0, 16);
    const updated = html.match(/(?:最後更新|最后更新)[^<]*<\/span>\s*<span[^>]*>([\d-]+)</)?.[1];
    if (updated) book.update = updated;
    const status = html.match(/>(已完結|已完结|連載中|连载中)</)?.[1];
    if (status) book.isComplete = status.startsWith('已');
    const intro = clean(html.match(/<p class="intro"[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    const entries = new Map();
    for (const m of html.matchAll(/<a\s+href="\/comic\/([\w-]+)\/chapter\/([\w-]+)"[^>]*>([^<]*)<\/a>/gi)) {
      if (m[1] !== id || !validId(m[2])) continue;
      entries.set(m[2], {id: id + ':' + m[2], title: (clean(m[3]) || '开始阅读') + ' · 原站网页'});
    }
    const first = entries.keys().next().value;
    const guide = first ? ['浏览器阅读', url + '/chapter/' + first] : [];
    book.description = [...guide, '原站选章', url, '', intro.slice(0, 5000)].join('\n');
    recent = {book, entries: [...entries.values()], expires: Date.now() + 60000};
    return recent;
  }
  return {
    latest, search,
    async filters() {
      return {items: {
        sort: {title: '浏览排序', max: 1, default: 'new', options: {new: '最近更新', hot: '人气'}},
        state: {title: '浏览状态', max: 1, default: 'all', options: {all: '全部', ongoing: '连载中', done: '已完结'}}
      }};
    },
    async detail({itemId}) { return (await details(itemId)).book; },
    async checkUpdate({itemId}) { return {update: (await details(itemId)).book.update || ''}; },
    async chapters({itemId, page = 1}) {
      checkPage(page);
      return {items: page === 1 ? (await details(itemId)).entries : [], nextPage: null};
    },
    async read({itemId, chapterId}) {
      const {book, entries} = await details(itemId);
      if (!entries.some(c => c.id === chapterId)) throw host.error('NOT_FOUND', '请刷新作品目录。');
      const url = book.url + '/chapter/' + chapterId.split(':')[1];
      const html = await get(url);
      const reader = await host.html.first(html, 'ul.comicContent-list');
      if (!reader) throw bad('未识别到原站章节区。请在浏览器查看 ' + url);
      // Only consider the reader itself. The rest of the page includes banners.
      const images = await host.html.select(reader.html, 'li img');
      const pages = [];
      for (const {attrs} of images) {
        const src = (attrs['data-src'] || attrs['data-original'] || attrs.src || '').trim();
        if (!src || /^(?:data:|about:)/i.test(src)) continue;
        const address = src.startsWith('//') ? 'https:' + src :
          src.startsWith('/') ? base + src : src;
        if (/\/(?:static|ads|cover|recommend)\/|\/(?:placeholder|loading)\./i.test(address)) continue;
        if (!/^https:\/\/(?:www\.mangacopy\.com|[a-z0-9-]+\.mangafunb\.fun)\/[^\s\\?#]+\.(?:jpe?g|png|webp|avif)(?:\?[^\s\\#]*)?$/i.test(address)) {
          throw host.error('UNSUPPORTED_MEDIA', '漫画页使用了未支持的图片地址，请在浏览器阅读 ' + url);
        }
        pages.push({url: address, headers: {Referer: url}});
      }
      if (!pages.length) {
        throw host.error('UNSUPPORTED_MEDIA', '本章需要网页加载图片。请用 Chrome 打开作品简介中的阅读链接。' + url);
      }
      return {kind: 'manga', pages};
    }
  };
}
