# 字幕 API 汇总（免费额度 + 文档链接）

> **核实日期：2026-12-02**
> 用途：字幕汇聚项目选源、后续接入参考
> 图例：✅ 官方 API ｜ ⚠️ 非官方/需抓取 ｜ ❌ 已停运 ｜ ❓ 待验证
> 说明：免费额度会调整，接入前请以官方文档为准；标注“第三方数据”的条目来自对比文章，未能逐项在官网确认。

---

## 0. 快速结论（建议优先接入）

| 优先级 | 站点 | 理由 |
|---|---|---|
| 1 | **OpenSubtitles.com** | 全球最大库、官方 REST API、免费账号 20 次下载/天、文档最完整 |
| 2 | **SubDL** | 免费 2,000 搜索 + 50 下载/天、含 Subscene 存档、有中文 |
| 3 | **SubSource** | 免费 7,200 请求/天、额度最大方、官方 API |
| 4 | **Wyzie Subs** | 一个 key 聚合 11 家（免费 4 家）、1,000 请求/天、接入最简单 |
| 5 | **Assrt（射手网伪）** | 中文字幕最全、官方 API、20 次/分钟免费 |
| 6 | **Jimaku** | 日文/动漫字幕首选、免费 API key |
| 7 | **Gestdown** | Addic7ed 的免费代理 API，无需 key，补美剧英字 |

---

## 1. 官方字幕库 API（优先接入）

| 状态 | 站点 | API 基址 | 免费额度 | 认证方式 | 语言/特色 | API 文档 |
|---|---|---|---|---|---|---|
| ✅ | **OpenSubtitles.com** | `https://api.opensubtitles.com/api/v1` | 匿名 **5 次下载/天/IP**；免费账号 **20 次下载/天**；搜索不限量；API 限速 **5 请求/秒/IP**（Pro 50/秒）；VIP 更高（论坛提到 1,000/天） | `Api-Key` 请求头；下载账号配额需 `POST /login` 拿 token | 全球最大库，100+ 语言，电影/剧集/动漫 | [官方文档](https://opensubtitles.stoplight.io/docs/opensubtitles-api) · [API Key 页面](https://www.opensubtitles.com/en/consumers) |
| ✅ | **SubDL** | `https://api.subdl.com/api/v1`（新版 `/api/v2`） | **2,000 搜索/天 + 50 下载/天**；AI 文件名匹配 1 次/月；Pro 30,000/2,000 | `Authorization: Bearer` 或 `X-API-Key`；旧版也支持 `?api_key=` | 600 万+ 文件、90+ 语言、含 **Subscene 存档**、中文覆盖好 | [API 文档](https://subdl.com/api-doc) · [开发者/额度](https://subdl.com/developers) · [申请 Key](https://subdl.com/panel/api) |
| ✅ | **SubSource** | `https://api.subsource.net/api/v1` | **60 次/分钟、1,800 次/小时、7,200 次/天**；Pro 300/分钟、10,000/小时、100,000/天 | `X-API-Key` 请求头 | 电影/剧集，多语言，社区上传活跃 | [API 文档](https://subsource.net/api-docs) · [官网](https://subsource.net) |
| ✅ | **Wyzie Subs** | `https://sub.wyzie.io`（`GET /search?id=...&key=...`） | **1,000 请求/天**；免费仅 4 个源（charlie/oscar/quebec/xray）；Pro 一次性 $5 给 200 万请求、11 个源 | `key` 查询参数；需邮箱验证 | 聚合 API，含 OpenSubtitles 等 11 家；支持 SRT/VTT 转换、AI 翻译（Pro） | [文档](https://docs.wyzie.io/subs/intro) · [额度/定价](https://sub.wyzie.io) · [领 Key](https://sub.wyzie.io/redeem) |
| ✅ | **Assrt（射手网伪）** | `https://api.assrt.net/v1` | **20 次/分钟**（每个 token 与 IP 共享配额）；个人使用完全免费；商业需联系 | token 查询参数或 `Authorization: Bearer` | **中文字幕最全**，简/繁/中英双语，电影/美剧/日韩/新番 | [API 文档](https://assrt.net/api/doc) · [注册/Token](https://assrt.net/usercp.php) |
| ✅ | **Jimaku** | `https://jimaku.cc/api` | 免费账号 + API Key；限速按 IP，响应头示例 `x-ratelimit-limit: 25`（窗口以响应头为准）；未公布每日总量 | `Authorization` 请求头 | **日文/动漫/日剧**首选，TMDB/AniList ID 索引 | [API 文档](https://jimaku.cc/api/docs) · [账号/Key](https://jimaku.cc/account) |
| ✅ | **Gestdown（Addic7ed 代理）** | `https://api.gestdown.info` | 免费、**无需 API Key**；有缓存；限流未公开 | 无（公开 API） | 美剧英字，Addic7ed 的稳定代理；支持整季包 | [API 文档](https://gestdown.readme.io/) · [项目说明](https://www.aaflalo.me/2022/05/gestdown-addic7ed-proxy) |
| ✅ | **SubDB** | `http://api.thesubdb.com` | 免费、**无需 Key**；仅支持**文件哈希**查询；仅限开源/非商业软件 | 无 | 哈希精确匹配，库较小；站点仍解析但文档页可能失效 | [API 文档](http://thesubdb.com/api/)（可能已失效） |
| ⚠️ | **NapiProjekt** | 非官方，按文件哈希调用 `napiprojekt.pl` | 免费、无需 Key | 无 | **波兰语**字幕，哈希匹配 | [官网](https://napiprojekt.pl) · [社区客户端](https://github.com/dagon666/napi) |

### 1.1 官方 API 的补充说明

- **OpenSubtitles**：搜索接口免费且不计入下载额度；下载额度按“登录用户”或“IP + API Key”计算。免费 Key 可以内嵌到 App，但必须带清晰的 `User-Agent`（如 `MyApp v1.0.0`），否则可能被拦。官方还有字幕格式转换/同步的 Tools API，可一并使用。
- **SubDL**：2026 年曾短暂出现免费 Key 下载返回 `402 paid_api_required`，官方随后修复；如再遇到 402，先确认账号状态或联系支持，不要误判为 Key 无效。新版 v2 文档在 `/developers`，旧版 v1 在 `/api-doc`。
- **SubSource**：免费 Key 在账号 Dashboard 的 API 页生成；额度按分钟/小时/天三重限制，接入时要做令牌桶。
- **Wyzie**：免费 Key 需要邮箱验证（支持主流个人邮箱）；免费只覆盖 4 个源，动漫/独立源需要 Pro。它本身是聚合器，适合做“兜底源”。
- **Assrt**：搜索一次最多返回 15 条；要求注明“字幕服务由 assrt.net 提供”；配额按 token 和 IP 共享，多设备/多 IP 会互相挤占。
- **Jimaku**：必须注册账号；建议同时设置 `User-Agent` 或 `X-Client-Id`；主要按 TMDB/AniList ID 查，不适合按模糊片名大批量搜。
- **Gestdown**：Addic7ed 本身没有官方 API，Gestdown 是最实用的代理；只覆盖美剧，电影较少。
- **SubDB**：只支持“视频文件哈希”精确匹配，不能按片名搜索；适合本地播放器场景，不适合聚合搜索。

---

## 2. 聚合/第三方 API

| 状态 | 服务 | 说明 | 免费额度 | 文档/入口 |
|---|---|---|---|---|
| ✅ | **Wyzie Subs** | 聚合 11 家字幕源，一个 Key 搞定 | 1,000 请求/天（免费 4 源） | [docs.wyzie.io](https://docs.wyzie.io/subs/intro) |
| ⚠️ | **RapidAPI - OpenSubtitle** | 非官方 OpenSubtitles.org 接口（旧库） | 以该 API 的 BASIC 计划为准 | [rapidapi.com/pratyushk403/api/opensubtitle](https://rapidapi.com/pratyushk403/api/opensubtitle) |
| ⚠️ | **RapidAPI - Subtitles for YouTube** | 抓 YouTube 字幕 | BASIC 计划通常有月度免费量 | [rapidapi.com/airaudoeduardo/api/subtitles-for-youtube2](https://rapidapi.com/airaudoeduardo/api/subtitles-for-youtube2) |
| ⚠️ | **RapidAPI - Youtube Captions** | YouTube 字幕/翻译/多语言 | 以 BASIC 计划为准 | [rapidapi.com/belchiorarkad-FqvHs2EDOtP/api/youtube-captions](https://rapidapi.com/belchiorarkad-FqvHs2EDOtP/api/youtube-captions) |
| ⚠️ | **RapidAPI - YouTube Transcripts** | YouTube 转录 | 免费计划受 RapidAPI 限制（1,000 请求/小时） | [rapidapi.com/8v2FWW4H6AmKw89/api/youtube-transcripts](https://rapidapi.com/8v2FWW4H6AmKw89/api/youtube-transcripts) |
| ⚠️ | **RapidAPI - Get YouTube Transcript** | 按视频 ID/URL 取字幕 | 100 次/月（页面标注） | [rapidapi.com/wrt/api/get-youtube-transcript](https://rapidapi.com/wrt/api/get-youtube-transcript) |
| ⚠️ | **RapidAPI - Auto Subtitle** | 语音转字幕（生成，不是字幕库） | 以 BASIC 计划为准 | [rapidapi.com/markbourne/api/auto-subtitle](https://rapidapi.com/markbourne/api/auto-subtitle) |
| ❓ | **SubtitleBest** | ChineseSubFinder 使用的第三方中文字幕服务 | 需注册/Key；**2026-12-02 检查 DNS 不解析，疑似停运** | 无稳定官网，见 [ChineseSubFinder](https://github.com/ChineseSubFinder/ChineseSubFinder) |

> RapidAPI 通用规则：免费 BASIC 计划上限通常为 **1,000 请求/小时、50 万请求/月**，具体每个 API 的月度免费量不同，订阅前看该 API 的 Pricing 页。

---

## 3. 无官方 API、只能网页抓取（谨慎接入）

| 状态 | 站点 | 可抓取内容 | 说明 | 入口 |
|---|---|---|---|---|
| ⚠️ | **Addic7ed** | 美剧英字 | **没有官方 API**；所有第三方库都是爬虫；建议优先用 Gestdown 代理 | [addic7ed.com](https://www.addic7ed.com) |
| ⚠️ | **TVsubtitles.net** | 美剧字幕 | 无官方 API；subliminal/Bazarr 有爬虫实现 | [tvsubtitles.net](https://www.tvsubtitles.net) |
| ⚠️ | **YIFY Subtitles** | 电影字幕（YIFY 版本） | 无官方 API；多个镜像站，页面结构会变；有社区 Node 爬虫 | [yifysubtitles.ch](https://yifysubtitles.ch) |
| ⚠️ | **字幕库 zimuku** | 中文字幕 | 无官方 API；Subfinder/ChineseSubFinder 通过网页搜索 URL 抓取；**域名常变**（zmk.pw / zimuku.pw / zimuku.org），2026-12-02 实测 `zimuku.pw` 可访问 | [zimuku.pw](https://zimuku.pw) |
| ⚠️ | **SubHD** | 中文字幕 | 无官方 API；有搜索/下载/预览的 AJAX 端点，需处理 Cookie/防盗链 | [subhd.tv](https://subhd.tv) |
| ⚠️ | **迅雷影音字幕** | 中文字幕 | 无公开文档；ChineseSubFinder 内置了非官方接口，可能随时失效 | 见 [ChineseSubFinder](https://github.com/ChineseSubFinder/ChineseSubFinder) |
| ⚠️ | **Subf2m** | 多语言电影/剧集字幕 | 无官方 API；只有网页抓取 | [subf2m.co](https://subf2m.co) |
| ⚠️ | **SubtitleCat** | 多语言字幕 | 无官方 API；聚合型站点，抓取需解析页面 | [subtitlecat.com](https://subtitlecat.com) |
| ⚠️ | **Kitsunekko** | 动漫日文字幕 | 无 API；目录型资源站，靠网页/文件列表 | [kitsunekko.net](https://kitsunekko.net) |

> 抓取类站点的共同风险：反爬（Cloudflare/Cookie/验证码）、页面改版、下载防盗链、ToS 限制。建议只作为兜底源，并做缓存与限速。

---

## 4. 已停运 / 不可用（不要接入）

| 状态 | 站点/API | 停运时间 | 说明 | 参考 |
|---|---|---|---|---|
| ❌ | **OpenSubtitles.org XML-RPC API** | 2026-01-29 最终关停 | 老 API 对所有第三方应用关闭；改用 OpenSubtitles.com REST API | [官方公告](https://forum.opensubtitles.com/t/opensubtitles-org-api-final-shutdown-notice-for-non-vip-users/5045) |
| ❌ | **Subscene** | 2024-05 | 已关闭；原库由 SubDL 镜像存档 | [TorrentFreak](https://torrentfreak.com/subscenes-demise-is-no-surprise-but-millions-of-app-users-face-disruption-240505) |
| ❌ | **Podnapisi.net** | 2026-03 起 DNS 不解析 | 官方未宣布永久关闭，但截至核实日不可用；旧 JSON/XML 接口随之失效 | [SubDL 说明](https://subdl.com/podnapisi-alternative) |
| ❌ | **English-Subtitles.org** | 2025–2026 期间下线 | 多个 2026 年评测称已离线 | 第三方评测 |
| ❌ | **Shooter（原版射手网）** | 2014 | 已关闭；Assrt 是社区延续的“伪射手” | — |
| ❌ | **SubtitleSeeker** | 已失效/跳转 | 老站点，域名多次转手，不建议使用 | — |
| ❓ | **SubtitleBest** | 2026-12-02 DNS 不解析 | ChineseSubFinder 曾集成；当前无法访问，接入前先确认 | — |

---

## 5. 语音转字幕 / 转写 API（没有现成字幕时的生成方案）

> 这些不是“字幕库”，而是把音频/视频转成 SRT/VTT 的 API。适合做“找不到字幕时自动生成”的兜底。
> 下列额度来自官方定价页与多方对比文章，具体以各服务 Pricing 页为准（额度政策调整较频繁）。

| 状态 | 服务 | 免费额度 | 说明 | 文档 |
|---|---|---|---|---|
| ✅ | **Deepgram** | **$200 一次性额度**（约 775 小时 Nova-3 预录音频）；50 并发 REST | 速度快、支持多语言、说话人分离；额度不过期 | [developers.deepgram.com](https://developers.deepgram.com/docs) |
| ✅ | **AssemblyAI** | **$50 一次性额度**（约 333 小时 Universal-2） | 英文强、说话人分离/摘要等附加功能 | [assemblyai.com/docs](https://www.assemblyai.com/docs) |
| ✅ | **Speechmatics** | **$100 一次性额度**（约 222 小时） | 多语言、口音鲁棒性好 | [docs.speechmatics.com](https://docs.speechmatics.com) |
| ✅ | **Gladia** | **€50 一次性额度**（约 73–100 小时）；另有 Starter 每月 10 小时的说法，以官网为准 | 多语言、异步/实时 | [docs.gladia.io](https://docs.gladia.io) |
| ✅ | **Rev AI** | **5 小时**免费 | 英文转写质量高 | [docs.rev.ai](https://docs.rev.ai) |
| ✅ | **Groq（Whisper）** | 免费层有速率限制 | 跑 Whisper large-v3，速度极快；适合批量 | [console.groq.com/docs/speech-to-text](https://console.groq.com/docs/speech-to-text) |
| ✅ | **Google Cloud Speech-to-Text** | **60 分钟/月**免费 | 多语言、稳定 | [cloud.google.com/speech-to-text/docs](https://cloud.google.com/speech-to-text/docs) |
| ✅ | **AWS Transcribe** | **60 分钟/月，前 12 个月** | 与 AWS 生态集成 | [docs.aws.amazon.com/transcribe](https://docs.aws.amazon.com/transcribe/) |
| ✅ | **Azure AI Speech** | **5 小时/月**免费 | 多语言、可定制模型 | [learn.microsoft.com/azure/ai-services/speech-service](https://learn.microsoft.com/azure/ai-services/speech-service/) |
| ✅ | **Cloudflare Workers AI（Whisper）** | 免费额度按 neurons/天计算（以官网为准） | 边缘部署、无需自建 GPU | [developers.cloudflare.com/workers-ai](https://developers.cloudflare.com/workers-ai/models/whisper/) |
| ⚠️ | **OpenAI Whisper API** | 无免费额度 | 按分钟计费；质量稳定 | [platform.openai.com/docs/guides/speech-to-text](https://platform.openai.com/docs/guides/speech-to-text) |
| ✅ | **本地 Whisper / faster-whisper** | **完全免费、无额度限制** | 需要本地 GPU/CPU；适合隐私和批量场景 | [openai/whisper](https://github.com/openai/whisper) · [faster-whisper](https://github.com/SYSTRAN/faster-whisper) |

---

## 6. 参考实现（可直接抄 provider 逻辑）

| 项目 | 用途 | 链接 |
|---|---|---|
| **Bazarr** | 媒体服务器字幕插件，内含 OpenSubtitles/SubDL/SubSource/Gestdown/Jimaku 等 provider 实现 | [github.com/morpheus65535/bazarr](https://github.com/morpheus65535/bazarr) |
| **subliminal** | Python 字幕搜索/下载库，provider 结构清晰 | [github.com/Diaoul/subliminal](https://github.com/Diaoul/subliminal) |
| **ChineseSubFinder** | 中文字幕自动化，含 Assrt/迅雷/A4K/SubtitleBest 等源（项目已停更，仅作参考） | [github.com/ChineseSubFinder/ChineseSubFinder](https://github.com/ChineseSubFinder/ChineseSubFinder) |
| **Subfinder** | 中文字幕查找器，含字幕库/SubHD/射手 URL 配置 | [github.com/ausaki/subfinder](https://github.com/ausaki/subfinder) |
| **a4kSubtitles** | Kodi 字幕聚合插件 | [github.com/a4k-openproject/a4kSubtitles](https://github.com/a4k-openproject/a4kSubtitles) |
| **wyzie-lib** | Wyzie 官方 JS/TS 客户端 | [github.com/wyziedevs/wyzie-subs](https://github.com/wyziedevs/wyzie-subs) |

---

## 7. 接入建议（针对“字幕汇聚”）

1. **主源组合**：OpenSubtitles（覆盖面）+ SubDL（Subscene 存档/中文）+ SubSource（高额度）+ Assrt（中文字幕）+ Wyzie（兜底聚合）。
2. **按语言路由**：
   - 中文：Assrt → SubDL → SubSource → Wyzie → 字幕库/SubHD（抓取兜底）
   - 日文/动漫：Jimaku → Wyzie（动漫源，Pro）→ OpenSubtitles
   - 英文/欧洲：OpenSubtitles → SubSource → SubDL → Gestdown（美剧）
3. **配额与缓存**：
   - 每个 provider 单独做令牌桶/日配额计数；优先缓存搜索结果和已下载字幕。
   - OpenSubtitles 下载额度按用户/IP，不要用一个 Key 给所有用户共享下载池；让用户登录或自带 Key。
   - SubDL/SubSource/Wyzie 都有明确日限额，适合做“搜索聚合 + 按需下载”。
4. **合规**：
   - Assrt 必须标注来源；SubDL/SubSource 不要池化 Key；Wyzie 免费 Key 仅限个人邮箱验证。
   - 抓取类站点先看 ToS，控制频率，不要绕过验证码/付费墙。
5. **降级策略**：官方 API 失败 → 聚合 API → 抓取源 → 本地 Whisper 生成（可选）。
6. **元数据**：用 TMDB/IMDb ID 做跨源匹配，比片名模糊搜索准确得多；Jimaku 用 TMDB/AniList ID，SubDL 支持 IMDb/TMDB ID。

---

## 8. 纯链接速查

**官方 API 文档**
- OpenSubtitles: https://opensubtitles.stoplight.io/docs/opensubtitles-api
- SubDL: https://subdl.com/api-doc · https://subdl.com/developers
- SubSource: https://subsource.net/api-docs
- Wyzie: https://docs.wyzie.io/subs/intro
- Assrt: https://assrt.net/api/doc
- Jimaku: https://jimaku.cc/api/docs
- Gestdown: https://gestdown.readme.io/
- SubDB: http://thesubdb.com/api/
- NapiProjekt（社区）: https://github.com/dagon666/napi

**申请 Key / 注册**
- OpenSubtitles: https://www.opensubtitles.com/en/consumers
- SubDL: https://subdl.com/panel/api
- SubSource: https://subsource.net （Dashboard → API）
- Wyzie: https://sub.wyzie.io/redeem
- Assrt: https://assrt.net/usercp.php
- Jimaku: https://jimaku.cc/account

**语音转写**
- Deepgram: https://developers.deepgram.com/docs
- AssemblyAI: https://www.assemblyai.com/docs
- Speechmatics: https://docs.speechmatics.com
- Gladia: https://docs.gladia.io
- Rev AI: https://docs.rev.ai
- Groq: https://console.groq.com/docs/speech-to-text
- Google: https://cloud.google.com/speech-to-text/docs
- AWS: https://docs.aws.amazon.com/transcribe/
- Azure: https://learn.microsoft.com/azure/ai-services/speech-service/
- 本地 Whisper: https://github.com/openai/whisper

---

*文件由 ZCode + Tavily 搜索整理；额度类信息建议每月复核一次。*
