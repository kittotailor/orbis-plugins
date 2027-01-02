# Kitto 书架

这里有两款非官方 Orbis 插件。青空文庫可在 Orbis 内读取正文，拷贝漫画提供作品检索和原站阅读入口。可以单独安装。

## 在手机上订阅

在 Orbis 打开「我的 → 来源管理 → 订阅源目录 → 仓库」，粘贴下面的仓库名。

```text
kittotailor/orbis-plugins
```

也可使用完整订阅地址。

```text
https://raw.githubusercontent.com/kittotailor/orbis-plugins/main/index.json
```

订阅后，选择插件，核对访问域名并安装。以后刷新同一订阅即可查看新增插件或更新。若需要手动安装，可下载 [青空文庫 ZIP](dist/local.kitto.aozora.zip) 或 [拷贝漫画 ZIP](dist/local.kitto.mangacopy.zip)，保持压缩包原样，在「来源管理 → 安装插件」中选择文件。

| 插件 | 第一次使用 | 内容 |
| --- | --- | --- |
| 青空文庫 · 日语选读 | 书籍区搜「4719」，打开《去年の木》 | 离线检索 9,750 条书目。搜「选读」看 36 部推荐作品，可切换原书注音 |
| 拷贝漫画 · 原站阅读 | 漫画区搜索「棋魂」，查看封面、作者和简介 | 可按更新或人气浏览，筛选连载和完结作品，也可在搜索框粘贴原站作品链接 |

### 在原站阅读漫画

如 1.0.0 在来源检测时提示「找不到原站的发现列表」，请刷新订阅并更新到 1.0.1 或更高版本，再复测来源。新版修复了移动设备上发现页和详情页跳转导致的解析错误，无需增加域名权限。

从 1.0.2 起，作品简介开头列出浏览器阅读链接和原站选章网址。点开插件目录中的入口时，插件会请求该章，只读取正文区直接列出的图片。目录仅含作品页公开的阅读入口，不代表完整章节表。

《棋魂》第 1 卷等章节的原始网页没有列出正文图片，需要浏览器运行网站脚本。遇到“本章需要网页加载图片”时，请在 Chrome 打开简介里的链接，例如 [《棋魂》第 1 卷](https://www.mangacopy.com/comic/qihun/chapter/f863c0fe-e803-11ec-ac0e-024352452ce0)。插件不会弹出网页验证，也无需放宽域名权限。浏览器阅读进度不会同步至 Orbis。

离线测试用模拟页面验证直接列出图片的情况。尚未确认有实际章节能在 Orbis 内翻页。

青空文庫访问 `www.aozora.gr.jp`。拷贝漫画访问 `www.mangacopy.com`，封面使用 `*.mangafunb.fun` 下的分区图床。插件不要求账号、Cookie 或 API 密钥。仓库只存放代码、书目、测试和安装包，不存放作品正文或漫画图片。

## 维护和更新

使用 Node.js 20 或更高版本和 npm。所有命令在仓库根目录执行，使用 Node 标准库，无需安装依赖。Windows PowerShell 中可以用 npm.cmd 替代 npm。

```sh
npm run build
npm test
npm run smoke:books
npm run smoke:manga:catalog
npm run smoke:manga
```

- `npm run build` 从 plugins 下各子目录生成 index.json 与 dist 安装包。构建后自动校验 ZIP 的大小、SHA-256 和清单。下载路径固定为 `dist/<插件 ID>.zip`，不受 MARKET_BASE_URL 或 CF_PAGES_URL 环境变量影响。
- `npm test` 执行离线功能测试，用源码重新打包比对 ZIP，再核对索引、清单、校验值与大小。若删除插件，需同步移除对应的旧 ZIP。
- smoke:books 验证青空文庫正文。smoke:manga:catalog 只检查漫画发现页、搜索、详情、封面和网页链接。smoke:manga 用官方 SDK 调用 read 并探测首张漫画图片。若原站仅提供动态网页，这项测试将失败，目录通过不能算作原生阅读通过。
- 发布后运行 `npm run verify:remote -- kittotailor/orbis-plugins` 检查 main 分支的 GitHub Raw 匿名下载。检查基于当前本地构建，支持相对路径和指向同仓库的绝对 Raw 路径。
- 更新一个插件时，保留插件 ID，提升相应 manifest.json 中的 version，重新构建、测试，再将源码、索引与对应 ZIP 一起提交。订阅端刷新后按提示更新。仅刷新来源内容通常无需提升插件版本。

### 新增插件

1. 在 `plugins/<目录名>/` 放入 `manifest.json` 与 `index.js`。使用唯一 ID，按需声明 HTTPS 域名。仅这两个文件会进入对应的 ZIP。
2. 运行 `npm run build` 和 `npm test`。用 `node scripts/smoke.mjs plugins/<目录名> --query=搜索词 --timeout=30000` 检查新来源。
3. 检查 Git 变更和暂存清单。只提交公开源码、测试、`index.json` 与对应的 `dist/*.zip`，不要包含账号、密钥、私人内容或媒体文件。
4. 推送到 `main` 后执行上面的远程校验，再在 Orbis 中刷新订阅、安装并试用。GitHub Raw 若暂时返回旧文件，可稍后重试。

## 来源与许可

- [青空文庫书目](https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip)由青空文庫提供，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。2026-12-31 的选编数据经过筛选、排序和字段精简，增补中文阅读提示。[原站使用说明](https://www.aozora.gr.jp/guide/kijyunn.html)
- 漫画目录、封面和作品链接来自 [MangaCopy 拷贝漫画](https://www.mangacopy.com/)。内容权利归原权利人，访问条件以原站为准。
- market 目录中的 .mjs 文件、sdk 目录和 scripts/smoke.mjs 来自 [Orbis Open Connector SDK 1.4.0](https://github.com/Hi-Orbis/orbis-connector-starter)。原作者与 MIT 许可见 [LICENSE-Orbis-SDK.txt](LICENSE-Orbis-SDK.txt)。两款个人插件的授权状态以各自清单为准。订阅目录结构参考 [Zhang 的 Orbis 插件仓库](https://github.com/zzh-ziyu/orbis-plugins)，未引入其中的插件。
