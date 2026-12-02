# 字幕汇聚（zimu-hub）

多源字幕聚合搜索与下载站：OpenSubtitles、SubDL、SubSource、Wyzie、Assrt、Jimaku、Gestdown，另有可选网页抓取源。

## 功能

- 一次搜索聚合多个字幕源，按影片聚合、中文优先排序
- 服务端代理下载，支持 SRT / VTT / ASS 转换、编码修正、在线预览、批量打包
- 管理后台：源开关、API Key 管理、配额/用量、搜索日志、热门词、缓存清理、源连通性测试
- 移动端优先，Netflix 深色海报风，跟随系统 + 手动切换主题

## 本地开发

```bash
cp .env.example .env
npm install
npm run dev
```

访问 http://localhost:3000 ，管理后台 http://localhost:3000/admin 。

## Docker

```bash
docker compose up -d --build
```

## 生产部署（NAS）

参考 `deploy/` 目录：

- `deploy/docker-compose.yml`：NAS 上的 compose 文件
- `deploy/deploy.sh`：拉取新镜像、重启、健康检查、删除旧镜像

```bash
ssh admin@192.168.31.88
cd /vol1/1000/字幕汇聚
./deploy.sh
```

镜像：`ghcr.io/ikun5200/zimu-hub:latest`

## API Key

所有 Key 都在管理后台「字幕源」页面填写，加密存储在 SQLite 中，不会写入仓库或镜像。

| 源 | 免费额度 | 申请 |
|---|---|---|
| OpenSubtitles | 匿名 5 次下载/天，免费账号 20 次/天 | https://www.opensubtitles.com/en/consumers |
| SubDL | 2,000 搜索 + 50 下载/天 | https://subdl.com/panel/api |
| SubSource | 7,200 请求/天 | https://subsource.net |
| Wyzie | 1,000 请求/天（免费 4 源） | https://sub.wyzie.io/redeem |
| Assrt | 20 次/分钟 | https://assrt.net/usercp.php |
| Jimaku | 免费 | https://jimaku.cc/account |
| Gestdown | 免费、无需 Key | https://gestdown.readme.io/ |

## 免责声明

本项目只聚合第三方字幕服务的公开接口，字幕版权归原上传者/字幕组所有。请遵守各源的服务条款，不要用于商业侵权用途。
