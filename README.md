# Kitto 的日语书架

两款非官方 Orbis 连接器，分别用于阅读青空文庫作品和收听日语播客。可以只装其中一款。首次加载正文和播放音频均需联网。

## 在手机上订阅

在 Orbis 打开「我的 → 来源管理 → 订阅源目录 → 仓库」，粘贴下面的仓库名。

```text
kittotailor/orbis-plugins
```

也可使用完整订阅地址。

```text
https://raw.githubusercontent.com/kittotailor/orbis-plugins/main/index.json
```

订阅后，选择插件，核对访问域名并安装。以后刷新同一订阅即可查看新增插件或更新。若需要手动安装，可下载 [青空文庫 ZIP](dist/local.kitto.aozora.zip) 或 [日语听力 ZIP](dist/local.kitto.nihongo.zip)，保持压缩包原样，在「来源管理 → 安装插件」中选择文件。

| 插件 | 第一次使用 | 内容 |
| --- | --- | --- |
| 青空文庫 · 日语选读 | 书籍区搜「4719」，打开《去年の木》 | 离线检索 9,750 条书目。搜「选读」看 36 部推荐作品，可切换原书注音 |
| 日语听力 · 播客选听 | 音频区搜「开口第一周」，播放第 1 集 | Nihongo con Teppei 初级与 SAKURA TIPS 两档节目，含五个主题选集和两个动态目录 |

仓库只存放代码、书目数据、测试与安装包。正文和音频按需从来源加载。不会要求用户输入 GitHub 令牌、Cookie 或 API 密钥。书源访问 www.aozora.gr.jp。播客访问 nihongoconteppei.com、media.blubrry.com、anchor.fm 和 d3ctxlq1ktw2nl.cloudfront.net。外部节目、经典版本地址和网络可用性可能变化。

## 维护和更新

使用 Node.js 20 或更高版本和 npm。所有命令在仓库根目录执行，使用 Node 标准库，无需安装依赖。Windows PowerShell 中可以用 npm.cmd 替代 npm。

```sh
npm run build
npm test
npm run smoke:books
npm run smoke:audio
```

- `npm run build` 从 plugins 下各子目录生成 index.json 与 dist 安装包。构建后自动校验 ZIP 的大小、SHA-256 和清单。下载路径固定为 `dist/<插件 ID>.zip`，不受 MARKET_BASE_URL 或 CF_PAGES_URL 环境变量影响。
- `npm test` 执行离线功能测试，用源码重新打包比对 ZIP，再核对索引、清单、校验值与大小。若删除插件，需同步移除对应的旧 ZIP。
- 两个 smoke 命令使用官方 SDK 测试工具联网抽查阅读与播放地址，需要网络连接。实际应用体验请在手机端复核。
- 发布后运行 `npm run verify:remote -- kittotailor/orbis-plugins` 检查 main 分支的 GitHub Raw 匿名下载。检查基于当前本地构建，支持相对路径和指向同仓库的绝对 Raw 路径。
- 更新一个插件时，保留插件 ID，提升相应 manifest.json 中的 version，重新构建、测试，再将源码、索引与对应 ZIP 一起提交。订阅端刷新后按提示更新。仅刷新来源内容通常无需提升插件版本。

### 新增插件

1. 在 `plugins/<目录名>/` 放入 `manifest.json` 与 `index.js`。使用唯一 ID，按需声明 HTTPS 域名。仅这两个文件会进入对应的 ZIP。
2. 运行 `npm run build` 和 `npm test`。用 `node scripts/smoke.mjs plugins/<目录名> --query=搜索词 --timeout=30000` 检查新来源。
3. 检查 Git 变更和暂存清单。只提交公开源码、测试、`index.json` 与对应的 `dist/*.zip`，不要包含账号、密钥、私人内容或媒体文件。
4. 推送到 `main` 后执行上面的远程校验，再在 Orbis 中刷新订阅、安装并试用。GitHub Raw 若暂时返回旧文件，可稍后重试。

## 来源与许可

- [青空文庫书目](https://www.aozora.gr.jp/index_pages/list_person_all_extended_utf8.zip)由青空文庫提供，采用 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)。2026-12-31 的选编数据经过筛选、排序和字段精简，增补中文阅读提示。[原站使用说明](https://www.aozora.gr.jp/guide/kijyunn.html)
- 听力选自 [TheMoeWay 资源导航](https://learnjapanese.moe/resources/) 收录的播客表。节目由 [Nihongo con Teppei](https://nihongoconteppei.com/) 和 [SAKURA TIPS](https://sakuratips.com/) 提供，各节目内容权利归原权利人。
- market 目录中的 .mjs 文件、sdk 目录和 scripts/smoke.mjs 来自 [Orbis Open Connector SDK 1.4.0](https://github.com/Hi-Orbis/orbis-connector-starter)。原作者与 MIT 许可见 [LICENSE-Orbis-SDK.txt](LICENSE-Orbis-SDK.txt)。两款个人插件的授权状态以各自清单为准。订阅目录结构参考 [Zhang 的 Orbis 插件仓库](https://github.com/zzh-ziyu/orbis-plugins)，未引入其中的插件。
