# RP-local 自有 R2 备份

在 RP-local 的「数据与备份」打开「Cloudflare R2 备份」。首次开通时生成并留存备份口令。Cloudflare 部署页会引导授权 GitHub 或 GitLab、开通 R2 并创建 Worker 与存储桶。将口令填入 Worker 的 `BACKUP_TOKEN`，部署完成后把 Worker 的 HTTPS 地址与口令填回 RP-local。另一台设备填写同一组资料，即可读取这只桶的备份列表。

存储桶使用私有绑定。请在 Cloudflare 的存储桶详情查看占用和整理旧档。标准存储的免费额度按月计算，超额按 Cloudflare 的用量计费。 [R2 价格](https://developers.cloudflare.com/r2/pricing/)

已熟悉 Wrangler 的用户也可手动创建私有 R2 桶，确认 `wrangler.jsonc` 中的 `bucket_name` 对应自己的桶，部署后使用 `wrangler secret put BACKUP_TOKEN` 设置应用生成的口令。

## 本地回归

在本目录用 Wrangler 的本地模式启动 HTTPS Worker，指定测试口令与隔离的 R2 状态目录。下列口令仅供本地回归。

~~~sh
npx wrangler dev --local --ip 127.0.0.1 --port 17837 --local-protocol https --persist-to /path/to/empty/test-bucket --var BACKUP_TOKEN:2222222222222222222222222222222222222222222222222222222222222222
~~~

从仓库根目录运行 `node scripts/test-r2-backup.cjs`。测试使用两套独立的 Edge 存档与测试桶，写入并恢复测试数据。先准备 Playwright 并重新编译网页。 [构建说明](../../BUILDING.md)
