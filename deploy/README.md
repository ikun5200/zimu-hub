# NAS 部署（飞牛 fnOS / 192.168.31.88）

目标目录：`/vol1/1000/字幕汇聚`
访问地址：`http://192.168.31.88:3040`
镜像：`ghcr.io/ikun5200/zimu-hub:latest`

## 首次部署

```bash
ssh admin@192.168.31.88

mkdir -p /vol1/1000/字幕汇聚/data
cd /vol1/1000/字幕汇聚

# 从仓库复制这三个文件（或 scp 上传）
# docker-compose.yml
# deploy.sh
# .env.example -> .env

cp .env.example .env
chmod 600 .env
# 编辑 .env：ADMIN_PASSWORD、SESSION_SECRET、ENCRYPTION_KEY、TMDB_API_KEY（可选）

chmod +x deploy.sh
chmod 775 data

./deploy.sh
```

## 更新版本

```bash
cd /vol1/1000/字幕汇聚
./deploy.sh
```

脚本会：

1. 记录当前 `zimu-hub` 镜像 ID
2. `docker compose pull` 拉取 `latest`
3. `docker compose up -d` 重建容器
4. 等待 healthcheck 变为 `healthy`
5. 删除旧版 `zimu-hub` 镜像（只删本项目的，不碰其他容器）
6. 清理悬空镜像
7. 用 `curl http://127.0.0.1:3040/api/sources` 验证

如果 `ghcr.io` 拉取失败，脚本会自动尝试 `ghcr.nju.edu.cn/ikun5200/zimu-hub:latest`。

## 查看状态

```bash
docker compose ps
docker logs -f zimu-hub
curl -s http://127.0.0.1:3040/api/sources | head
```

## 备份

后台「缓存与备份」页面可直接下载 SQLite 快照；也可以直接备份：

```bash
cp /vol1/1000/字幕汇聚/data/zimu-hub.db \
   /vol1/1000/字幕汇聚/data/zimu-hub.db.bak-$(date +%Y%m%d-%H%M)
```

## 常见问题

- **端口冲突**：修改 `.env` 的 `HOST_PORT`，默认 3040。
- **Docker 地址池耗尽**：`docker-compose.yml` 已使用独立网段 `10.250.251.0/24`。
- **权限问题**：容器以 `1000:1001` 运行；确保 `data` 目录可写：`chmod 775 data`。
- **API Key 不生效**：Key 在后台「字幕源」页面填写，保存在 `data/zimu-hub.db`，加密存储；修改后点「保存」并「测试」。
- **镜像拉取被墙**：脚本会自动切到 `ghcr.nju.edu.cn`；也可以手动改 `.env` 的 `IMAGE`。
