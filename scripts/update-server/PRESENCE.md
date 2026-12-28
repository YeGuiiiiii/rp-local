# RP-local 在线会话统计

应用前台默认报到，只提交一个本次打开时生成的随机号。`POST /presence/v1/ping` 发 32 位小写十六进制纯文本，收到后返回空的 `204`，不返回人数。`GET /presence/v1/count` 使用维护者口令，返回 `activeSessions` 和 `windowSeconds`。统计只保留在内存中，重启清空；它表示最近 180 秒内报到的会话。切到后台或离线后停止报到，上一条信号到期前仍计入。快速重开可能短时重复；旧版不会报到。

服务独立监听 `127.0.0.1:8791`。测试可在仓库执行 `python -B -X utf8 -m unittest discover -s scripts/update-server -p test_presence.py`，以及 `node scripts/test-online-presence.cjs`。以下配置需随正式发布部署，不能用现成 APK 的版本清单替代服务器接口。

1. 把 `presence.py` 放到 `/opt/rp-presence/`，把 `rp-presence.service` 安装为独立 systemd 服务。用权限为 `0600`、由 root 管理的 `/etc/rp-presence/admin.env` 提供 `RP_PRESENCE_ADMIN_TOKEN`，值使用至少 32 字符的随机 URL 安全口令。通过已授权的私下方式给维护者，禁止写入 APK、Git、命令回显或访问日志。
2. 在 nginx 的 `http` 层引入 `presence-rate.conf`，在当前更新站的 TLS `server` 块内引入 `presence-locations.inc`。保留原有 APK 下载和版本清单。两个统计路径关闭访问日志，代理只转发处理请求所需的少量头，不转发来源 IP、用户代理、Cookie 或 Referer。边缘代理若还有其他访问日志，也须排除这两个统计路径。
3. 启动独立服务，先做 `nginx -t` 再重载。核对正常报到为 `204` 且响应体为空，未授权查询为 `401`，授权查询仅含汇总。核对 APK 下载与 `latest.json` 不受影响。上线公告注明匿名在线统计的用途和 3 分钟有效期。

停用统计时只停独立服务并移除其代理配置。App 会降低失败后的报到频率，聊天、更新和备份可以照常使用。服务器端按接入总量限流，客户端报到有时间抖动；人数是估算值。
