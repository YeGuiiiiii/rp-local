# 维护问题清单

## U117 一次生图张数上限调整到 12

- ~~**U117 认领**（RFLinggg / Codex，分支 `codex/image-count-12`，基线 `78c89f9` / 2.9.272）。检查自动生图、独立模型配图和生图台的张数设置、保存回读和实际请求，将 App 的上限统一到 12，保留现有默认值、站点请求方式和聊天附件槽位。~~
- ~~**U117 源码与浏览器回放**~~：`b000ff8`。自动生图可选 2–12 张，独立配图可选 1–12 张；生图台增加 8、12 张快捷选项，仍逐张发请求。三个入口共用同一个上限，原默认值和聊天可上传的图片数不变。
- `node scripts/test-independent-image-count.cjs` 在经典和现代布局核对自动生图的实际提示词与世界书均为 12 张；独立配图的 12 条有效提示词生成 12 张卡片、12 次模拟请求。越界设为 13 时按 12 请求，文字模型少返回时不写残缺结果。`node scripts/test-image-workbench.cjs` 在两套布局均核对了 12 次逐张请求、12 张预览、窄屏按钮和重启回读。世界书回归、模板编译、网页资源和差异检查通过。
- **U117 交付状态**：仅功能源码与浏览器验证，未打包、未合并主线；安卓安装包待下次构建。

## U116 固定生图与画师串切换

- ~~**U116 认领**（RFLinggg / Codex，分支 `codex/package-2.9.272`，基线 `1eb278d`）。区分当前生图请求、图片入库和旧图回读，修复画师串切换后的旧图回盖、V5 风格回退和自定义负面词串用。保留已固定的图片及已有历史记录。~~
- ~~**U116 源码与回放**~~：`1736f25`。App 自动生图在发送时读取当前画师串，卡内自定义生成正则继续用自己的参数。固定开启时沿用已保存图片；实际生成的新图按独立修订入库，复用历史查找和相册旧记录。慢到的任务、历史回读和本地保存回调不得替换当前图。V5 不覆盖用户的选中风格，明确显示暂用风格；内置风格不混用自定义负面词，保留站点手动启用的「仅用自定义负面词」。
- **U116 验证**：`node scripts/test-image-artist-stability.cjs <包内网页> <皮肤>` 对照了三种生图协议的请求体和最终图片颜色，正式版现代布局、S 版经典布局通过。图库重生成清理、旧图恢复（固定开关双状态）、生图台、接口与参数回归通过。实际生图站点及安卓覆盖安装仍待真机检验。

## P272 相册参数、看图反推与生图修复双包

- ~~**P272 认领**（RFLinggg / Codex，分支 `codex/package-2.9.272`）。整合 U115 与 U116，计划本地交付 2.9.272 / 633 和 2.9.272-S / 634。保留原签名及 S 版审核台。~~
- ~~**P272 双包装配与校验**~~（构建提交 `88db2cd`）。正式 2.9.272 / 633 为 10,382,029 字节，S 版 2.9.272-S / 634 为 11,000,681 字节。两包均为 `com.rphub.local2`，原证书、APK v1/v2/v3、ZIP 对齐、CRC 与版本通过。各自三个 DEX 与 2.9.271 底包一致；212 和 214 个网页资源逐项回读，S 版审核台 v5.2.2 文件原样保留。`node scripts/check-resources.mjs`、双包的 `test-album-image-parameters.cjs` 与 U116 回放通过，S 版审核悬浮球、拖动、送审入口复测通过。本地交付 `outputs/RP-local-2.9.272-双版/`，SHA-256 与最终文件回读一致。
- **P272 交付状态**：完成本地双包。未合并主线、未发布 GitHub Release、未更新服务器。真机覆盖安装待维护者检验。

## U115 角色相册生图参数与提示词反推

- ~~**U115 认领**（RFLinggg / Codex，分支 `codex/gallery-image-parameters`，基线 `0eac6e3` / 2.9.271）。核对相册和生图台的原文件保存行为；相册大图提供本地参数读取、明确标注站点实际输出与 App 请求记录，并支持用户主动用已配置的聊天模型估写提示词。保留原有相册与备份读取方式。~~
- ~~**U115 源码与回放**~~：`ddb5a57`。角色相册大图「生图参数」分开显示常见 NovelAI / Stable Diffusion PNG 内嵌参数和 App 成功请求的参数。生图入库先读取文字元数据，与请求字段一起附在现有图片索引，新图转成 WebP 后仍能读回，无需保留第二份图片；旧图能读多少取决于现存文件。看图反推显示当前聊天站点和模型，点开始才发送缩小后的图片；可复制估写的提示词。未更改备份格式或生图台直接下载行为。
- `node scripts/test-album-image-parameters.cjs` 在浏览器现代布局和模拟安卓文件桥的经典布局通过。验证 PNG / 无参数 WebP、压缩前元数据、成功重试的参数与随机种子、重生成、重开回读、读参数不联网、拒绝图片的模型以及缩小图片后发送。图片均为合成夹具，未请求真实模型。原有相册管理、重生成与旧图清理、聊天图片历史、生图台、安卓 API 连接及存储专项通过；UI 编译 71 个组件、资源检查 212 项及差异检查通过。
- **U115 真机待验证**：当前只交付功能分支，未合并、未发布 APK；安卓实际安装后仍需验证相册取图与支持图片的聊天站点。
- **U115 后续**：已进入 P272 本地双包，包内网页及模拟安卓文件桥回放通过；实际设备待验证。

## P271 启动数据保护与面板变量回退双包

- **P271 认领**（RFLinggg / Codex，分支 `codex/release-2.9.271`，基线 `0a1d578`）。整合启动恢复与数据保护分支 `1f15587`、面板变量回退分支 `a5598f2`，更新公告并验收正式版 2.9.271 / 631 与 S 版 2.9.271-S / 632。

- ~~**P271 双包装配与验收**~~（构建提交 `45ddfb6`，含启动数据保护 `d35f131` 和面板变量回退 `cb7c3df`）。正式版 2.9.271 / 631 为 10,369,648 字节，S 版 2.9.271-S / 632 为 10,988,300 字节。两包的包名为 `com.rphub.local2`，原证书、APK v1/v2/v3 签名、ZIP 对齐、CRC 和版本核对通过。三个 DEX 与各自 2.9.270 底包逐字节一致。回读正式版 211 项、S 版 213 项网页资源，S 版沿用审核台 v5.2.2。
- 从最终 APK 解出网页，分别运行 `node scripts/test-startup-data-protection.cjs`、`node scripts/test-ui-variable-rollback.cjs`、`node scripts/test-eviction-backup-recovery.cjs`，通过救援导出与自定义恢复、变量回退与分支隔离、旧库迁移和中断恢复。流式导入、聊天删除、版本迁移和 S 版审核台入口的浏览器回放通过。Android 14 隔离模拟器用 `adb install -r` 依次覆盖 2.9.270 / 629 → 2.9.271 / 631 → 2.9.271-S / 632，保留首次安装时间、测试角色卡与开场白。双包与校验清单已在 `outputs/RP-local-2.9.271-双版/` 回读核对。
- **P271 原手机待验**。复核原故障触发条件、安卓保护文件的实际保存与恢复，以及大体量存档的覆盖升级。浏览器回放使用模拟原生下载桥。

## R271 2.9.271 正式发布与稳定源同步

- **R271 认领**（RFLinggg / Codex，分支 `codex/release-2.9.271`）。GitHub 和软件内稳定源已回读为 2.9.270 / 629。构建通过后分别核对主线、原签名 APK、正式发布附件和公网稳定源。S 版交付到本机。

- ~~**R271 正式包和发布预检用例**~~。正式包 SHA-256 为 `85dff028b2e82b7ab8aac11fa0c451672979d35af595640f7eb502f87fec07d4`，校验写入 `dist/SHA256SUMS-2.9.271.txt`。发布预检 6 项、稳定源同步 7 项单测与 `git diff --check` 通过。用两版 APK 内的更新控制器回放验证 629 发现 631、631 报告已是最新版。

- ~~**R271 主线、标签与 GitHub 正式发布**~~。主线已包含构建源码 `45ddfb6`，标签 `v2.9.271` 指向 `58b4359`。496825545 号 [正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.271) 于 2026-12-25T02:05:33Z 设为最新版。草稿与公开附件均完整回读，正式 APK 与校验文件和本机构建逐字节一致，原签名与安装序号核验通过。
- ~~**R271 软件内稳定源与更新检查**~~。首次公开后读取仍为 2.9.270 / 629，现有定时任务已完成同步。[公网清单](https://121.40.147.125/updates/stable/latest.json) 显示 2.9.271 / 631，服务器记录为 2026-12-25T02:15:34.124233+00:00。完整下载 10,369,648 字节 APK，与本地验签包和 GitHub 公开附件逐字节一致，原证书和安装序号回读通过。用两份 APK 内的更新控制器读取公网清单，2.9.270 能发现更新并构造正确的下载请求，2.9.271 显示已是最新版。安卓原故障复测仍见 P271。

## U113 启动故障时的数据保护导出

- **U113 认领**（RFLinggg / Codex，分支 `codex/startup-data-protection`，基线 `f09c1fc` / 2.9.270 诊断 B）。在启动错误或长时间等待时提供独立的数据保护导出与加群反馈入口。验证主库和本机副本的只读导出、导出文件恢复、缺项提示及存档保留，并记录启动故障排查流程。

- ~~**U113 源码与浏览器回归**~~（修复 `d35f131`）。存档读取报错或启动等待满 25 秒时，启动页显示「数据保护导出」「复制启动诊断」和「加群反馈 132292045」。救援读取有独立超时，按条读主库、本机文件副本与旧库。主库有较新记录时优先保留，分块仅从同版本的副本补齐。角色卡逐张写出，保留封面、世界书和可序列化的扩展字段。常见连接密钥从文件中剥离，原始存档在导出过程中只读。安卓使用系统下载通道，浏览器使用文件保存或下载。
- 保护文件沿用 v8 条目结构并标明专用类型。用「导入备份 → 自定义恢复」核对条目。存在缺失分块时，仍可读的片段和缺项说明随文件保留，残缺记录跳过直接恢复。选择恢复角色卡库时，核对本机卡片标识，阻止缺卡的目录覆盖。相册原图独立保存在本机「图片」目录。
- `node scripts/test-startup-data-protection.cjs` 通过主库可读、打开挂起、同版本副本补块、旧副本与主库冲突、缺块与缺封面、取消、写盘失败后重试、群号和诊断复制、实际自定义导入回读，以及已有卡保护。覆盖 320 × 480 的启动入口，安卓下载回执由浏览器模拟原生桥。`test-eviction-backup-recovery.cjs`、`test-stream-import.cjs`、`test-backup-recovery.cjs redacted-restore restart-before-commit restart-after-commit` 通过。流式组件重建、UI 编译 71 个组件、资源检查 211 项及差异检查通过。
- **启动故障排查顺序**。启动页还能点击时，先导出可读取的存档，核对保存回执和文件中的恢复报告，再复制启动诊断到群里。记录版本、启动阶段、该阶段耗时、错误名和导出结果。IndexedDB `put` 复制内存不足时，优先核对单次写入的体积和卡体或分块。磁盘空间不足或 `QuotaExceededError` 时，分别核对设备剩余空间与站点存储配额。WebView 整个界面失去响应时，需重新打开到可操作的启动页。复现和覆盖测试期间保留原安装、主库与本机副本。
- **U113 原手机待验**。主线、正式发布与双包浏览器和覆盖安装验证见 P271、R271。原手机的故障条件、安卓下载文件实际落点及覆盖安装后的恢复仍待核对。

## U112 启动时本机角色卡恢复占用过高

- **U112 认领**（RFLinggg / Codex，分支 `codex/startup-mirror-recovery`，基线 `0a1d578` / 2.9.270）。2.9.266 现场重进时仍在启动页报 IndexedDB `put` 复制内存错误。核对从本机文件副本恢复和旧角色卡数组迁移的写入，覆盖中途失败重试及原存档保留。现场报错的具体写入记录仍待日志确认。

- ~~**U112 源码与包内浏览器回归**~~（修复 `7b37541`）。逐张恢复卡体与封面，补齐缺失的聊天和记忆分块后提交角色卡目录。中断保留恢复标记，重进重试时保留主库现有记录和本机文件副本。旧角色卡数组沿用流式迁移，启动同步跳过整数组回写。
- `node scripts/test-eviction-backup-recovery.cjs` 在源码与最终 APK 解出的网页均通过。旧 2.9.270 基线在整批角色卡写入被拒时复现阻塞；修复后覆盖空库、部分缺失、第二张卡写入失败、记忆分块写入失败、目录写入失败和旧数组迁移，核对角色卡、封面、未知字段、较新聊天与分块记忆。`test-card-body-io.cjs`、`test-character-storage.cjs`、`test-backup-recovery.cjs`、`test-chat-file-recovery.cjs`、`test-large-memory-storage.cjs`、编译 71 个组件、检查资源 210 项及差异检查通过。
- ~~**U112 本地覆盖测试包验收**~~。沿用 2.9.270 / 629 正式底包，包名 `com.rphub.local2`，与 2.9.266 / 621 及正式 2.9.270 证书一致。签名 v1、v2、v3、ZIP 对齐、CRC、210 项网页与源码逐字节核对通过。相比正式底包仅变更两个存储脚本。交付位于 `outputs/RP-local-2.9.270-启动恢复测试/`，APK 为 10,435,084 字节，SHA-256 `f6167aea12640e7cb8e414efd7b7f03249c5b286129fb7c98b920c43fa00d015`。
- **U112 原手机待验**。在原安装上覆盖测试包后检查启动、角色卡、聊天和记忆。仍卡启动页时查看 `rphub-web-error.log` 的 `Failed to load saved data` 调用栈。当前为开发分支和本地测试包，主线与正式发布待后续处理。
- **U112 现场续查认领**（RFLinggg / Codex，原分支，基线 `da988eb`）。反馈在显示 2.9.270 的启动页仍停在「打开数据库」。核对原生 WebView 与启动等待路径，并给下个测试包加可核对的标记和分阶段诊断。保留原安装和文件副本，原设备根因待验证。
- ~~**U112 续查源码与回归**~~（`6a28296`）。数据库清单只查一次，3 秒未返回时按库名打开并走既有暂存恢复。主库打开失败直接展示故障。启动页更新实际阶段、恢复计数与耗时，支持复制省略存档内容和错误原文的诊断。对上一测试包的包内网页注入一直未完成的清单查询，12 秒后仍未就绪。修复后同样注入可进入并读回旧角色卡与聊天，单次开库错误、诊断复制以及 25 秒后更新阶段均通过。
- `test-eviction-backup-recovery.cjs` 在源码与诊断 B 包内网页通过。`test-stream-character-library.cjs`、`test-card-body-io.cjs`、`test-backup-recovery.cjs restart-before-commit restart-after-commit redacted-restore`、编译 71 个组件、检查 210 项资源及差异检查通过。Android 14 隔离模拟器完成 2.9.266 → 上一测试包 → 诊断 B 覆盖，保留首次安装时间并进入角色卡管理页，版本标记可见。
- ~~**U112 诊断 B 本地包验收**~~。2.9.270 / 629，包名 `com.rphub.local2`，证书与正式 2.9.266 / 2.9.270 一致。v1、v2、v3、CRC 和 ZIP 对齐通过；正式底包差异为 5 项网页资源。`outputs/RP-local-2.9.270-启动诊断B/`，APK 10,435,084 字节，SHA-256 `15b0ede7dcd37e2ff811aa8f5768687221688b3950be5c48ada18b3e2471f5ba`。
- **U112 原手机待抓取故障现场**。反馈者反复重开后已进入当前安装。若再次卡住，可用诊断 B 抓取具体阶段；隔离回放的挂起条件仍待在该手机确认。诊断 B 供本地测试。

## U114 聊天变量回退

- **U114 认领**（RFLinggg / Codex，分支 `codex/ui-variable-rollback`，基线 `0a1d578`）。核对空变量更新、删除或重生成当前轮次及清空聊天的变量兜底；恢复只使用当前卡当前分支的记录，保留正常全清空入口。来源分支编号 U112，整合时与启动修复区分。


- ~~**U114 源码与网页回归**~~（`cb7c3df`）。空对象或空数组作为整份变量回复时沿用原值，嵌套字段仍可照常清空。删楼和重生成优先撤销这一轮及后续受影响的变更，保留较早且未再改动的变量；记录不足时走原回放规则。「清空聊天」增加「沿用上一轮的面板变量」，默认不勾选；确认后只为当前卡和分支保存可核对的上一轮变量作为新开局值。无可确认记录的模板用初值，取消或聊天提交失败不修改变量。
- `node scripts/test-ui-variable-rollback.cjs` 在现代、经典布局通过空回包、50 条日志上限、删除、重生成请求、清空取消与写入失败、重启、分支隔离及默认重置。`test-chat-delete.cjs`、`test-version-migration-ui.cjs`、71 个组件的网页编译、210 项网页资源及差异检查通过。
- **U114 真机待验**。已进入主线和 2.9.271 正式版，双包的变量回退回归见 P271 和 R271。

## R270 2.9.270 正式发布与稳定源同步

- **R270 认领**（RFLinggg / Codex，分支 `codex/release-2.9.270`，构建源码 `ceffc48`）。沿用 P270 已验收的正式 APK 2.9.270 / 629。开工时 GitHub 与软件内稳定源均为 2.9.268 / 625；按顺序核对主线、正式附件和公网更新源，S 版维持本地交付。


- ~~**R270 主线与 GitHub 正式发布**~~。构建源码 `ceffc48` 已合入主线，标签 `v2.9.270` 指向 `aa13991`。496175399 号 [GitHub Release](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.270) 是最新版，草稿与公开附件均完整回读。正式包 `com.rphub.local2`、2.9.270 / 629、10,357,260 字节，SHA-256 `7d6ccc1bbad13a33a2eb9185d8a1b43e324fffbff88b7c2eff55d60a8be3069e`；原签名 v1/v2/v3、ZIP 对齐和 CRC 均通过。附件仅有正式 APK 和对应的 SHA-256 文件。
- **R270 软件内稳定源待验**。通过 `scripts/check-release.py 2.9.270 --latest v2.9.268`、发布预检 6 项、服务器同步 7 项以及更新控制器的离线回放；公开后稳定源暂为 2.9.268 / 625，由服务器现有定时任务同步后回读验证。
- **R270 真机待验**。安卓覆盖安装由维护者实机检验。

## P270 相册、人设与独立向量站双包

- **P270 认领**（RFLinggg / Codex，分支 `codex/package-2.9.270`，基线 `81ec142` / `01f32cb`）。整合 U108 相册多选、U109 历史配图恢复、角色卡人设绑定 `42c812c` 与 U110 独立向量站，分别用 2.9.269 双版底包更新网页和向量原生接口。计划交付 2.9.270 / 629 与 2.9.270-S / 630，保留原证书与 S 版审核台。

- ~~**P270 双包装配与包内回归**~~（构建提交 `ceffc48`）。从 2.9.269 双版分别组装，正式 2.9.270 / 629，S 版 2.9.270-S / 630。两版均为 `com.rphub.local2`，保留原签名证书并通过 APK v1/v2/v3、ZIP 对齐、CRC、版本与逐项内容核对。包内网页分别为 210 项和 212 项；S 版沿用原审核台网页。两版各自重组 `classes2.dex`，新编译内容只加入 `NativeApiConnection` 及其内部类；其他类的反汇编逐项相同，`classes.dex`、`classes3.dex` 字节未变。正式版 10,357,260 字节，S 版 10,971,816 字节，文件与 SHA-256 清单已在 `outputs/RP-local-2.9.270-双版/` 回读通过。
- 包内回归共 13 组：将两份 APK 的网页用 `RPHUB_TEST_WEB_DIR` 或网页目录参数交给 `test-gallery-management.cjs`、`test-image-history.cjs`（默认及 `--freeze-off`）、`test-card-persona-binding.cjs`、`test-memory-embedding-site.cjs`、`test-android-api-connection.cjs`，全部通过。版别专项确认 S 版审核悬浮球拖动、打开、转交图片，正式版无审核入口。另通过 `com.rphub.app.NativeEmbeddingRouteTest`；站点和文件桥使用模拟对象，未请求真实模型。
- **P270 真机待验**。双包本地交付；正式版主线、GitHub 和稳定源状态另见 R270。安卓覆盖安装由维护者实机验证。

## U111 角色卡绑定玩家人设

- **U111 认领**（RFLinggg / Codex，分支 `codex/card-persona-binding`，基线 `ce95195`）。在「个人设定」为已打开的角色卡选定玩家人设；成功切卡和启动恢复时应用绑定，未绑定时使用默认人设。来源分支登记为 U107，与已打包的 NovelAI 种子重号，整合后编号为 U111。

- ~~**U111 源码与浏览器回归**~~（`42c812c`）。同名卡按 UUID 分开绑定，保存到软件设置。成功进入角色卡和恢复上次会话时自动切换，模型收到相应的名字、说明、偏好及人称预设。在绑定卡内手动换人设可暂用，重新打开卡恢复绑定。解绑或删除所绑人设时回到默认。
- `node scripts/test-card-persona-binding.cjs` 现代、经典、玥玥布局通过，覆盖旧配置、同名卡实际请求、切卡失败、临时切换、重启回读、解绑、删除默认回退和全量备份保留映射。`test-import-character-switch.cjs`、`test-memory-switch-timeout.cjs`、`test-chat-opening.cjs`、`test-image-workbench.cjs` 通过。来源分支编译 68 个组件、资源检查 210 项及差异检查通过。
- **U111 主线与真机待验**。来源分支验收基于网页和模拟接口；2.9.270 双版已通过包内人设切换测试，详见 P270。

## U110 增强记忆向量 API 选站

- **U110 认领**（RFLinggg / Codex，分支 `codex/memory-embedding-site`，基线 `7d61efd` / 2.9.269）。增强模式可为向量模型选择独立 API 站点，旧设置继续跟随记忆站；核对模型列表、向量请求、备份与已有向量的兼容性。

- ~~**U110 源码、浏览器与原生接口验收**~~（`6ce8c29`）。增强模式新增「向量 API 站点」，默认跟随记忆 API。可选「API 与模型」中保存的站点，自选站点的模型列表、补录和召回统一用本站地址、密钥及原生连接开关；不能获取模型列表时可手填完整 ID。独立站缺密钥或已删除会提示，不把请求转给聊天或总结站。
- 原来跟随记忆站的同名模型换域兼容保留。显式分站后，不用其他端点的向量做召回，自动补录只补新记忆与缺失向量，手动补录才重建其他站的坐标；切站时阻止在途旧结果写回。备份继续默认脱敏，恢复时按已有规则成组保留本机向量模型和站点设置。
- `node scripts/test-memory-embedding-site.cjs [web目录]`：共享网页及叠加到 2.9.269-S 隔离回放目录的网页，现代与经典布局均通过。覆盖站点与密钥分流、旧配置、320px 宽入口、模型列表 404 手填、同名跨站坐标隔离、自动与手动补录、召回、切站中止、站点移除、重启回读。`test-memory-system.cjs`、`test-memory-mode-compat.cjs`、`test-api-scheduling.cjs`、`test-backup-recovery.cjs redacted-restore` 通过；调度脚本对齐了已有的 `unlimited: false` 返回值。
- `node scripts/test-android-api-connection.cjs` 两种布局通过模拟原生通道的选模与召回，原有聊天、生图和超时行为通过。`scripts/compile-native.ps1` 生成 DEX，`tests/NativeEmbeddingRouteTest.java` 核对专用操作、HTTPS 与允许的路径。网页编译 71 个组件，资源检查 210 项，差异检查通过。以上使用模拟站点，未请求真实模型。
- **U110 主线与真机待验**。已纳入 2.9.270 双版并核对新的 HTTPS `/embeddings` 原生路由，保留 S 版审核台原生类，详见 P270。旧包仅覆盖网页资源无法启用向量的安卓原生连接。

## U109 相册有原图但聊天历史图片未找到

- **U109 认领**（RFLinggg / Codex，分支 `codex/chat-history-photo-restore`，基线 `4f8f2b2` / 2.9.269）。排查角色相册原图与聊天消息的恢复关联。优先恢复可确认归属的本地原图，保持历史翻阅不会请求生图。

- ~~**U109 源码修复与回放验收**~~（修复 `515ac4a`）。已复现相册原图存在但索引缺失，以及关闭固定生图后跳过本地历史图。找图优先使用原索引；索引缺失、损坏或路径失效时，仅在同角色目录按原消息、分支及配图标记匹配唯一的原文件名，不全盘扫描或改写文件。关闭固定生图时，既有历史使用本地精确匹配；无对应或有歧义时保持提示。
- `node scripts/test-image-history.cjs` 与 `--freeze-off` 通过：模拟原生文件桥，覆盖正常、缺失、损坏、路径失效的索引，重复后缀、不同聊天分支、原图未找到、重开回读和不改动相册。恢复时没有新增生图，手动重生成一次，旧楼续写新增配图与新回复仍能正常请求。该用例补齐了原生图片访问桩，U108 记录的第 100 行模拟读取超时不再出现。
- `test-gallery-reroll-cleanup.cjs` 网页与文件桥、`test-image-providers.cjs`、网页编译及资源检查 210 项通过。`test-images.cjs` 的压缩体积断言在 `4f8f2b2` 基线和本分支均失败，本轮未修改压缩逻辑。
- **U109 报告手机待验**。2.9.270 双版通过历史配图与模拟文件桥回归（P270）。尚未拿到该用户的实际图片文件与消息关联。无法依据唯一消息身份定位的相册独立图片不会自动绑定。

## U108 图片管理多选操作栏

- **U108 认领**（RFLinggg / Codex，分支 `codex/gallery-batch-toolbar`，基线 `01f32cb` / 2.9.269）。修复图片较多时批量操作被推离当前屏幕，兼顾窄屏已选计数和底部安全区。以角色相册为主，核对聊天图片历史的批量操作。

- ~~**U108 源码与浏览器验收**~~（修复 `011a824`）。角色相册只滚动图片区域，多选操作固定在独立底栏；窄屏已选数量保持一行，取消、全选当前已加载、下载和删除一直可达。底栏为末排图片留空，删除确认和失败项处理沿用原有逻辑。
- `node scripts/test-gallery-management.cjs`：未修复时 320×615 的样本操作栏顶边位于视口下方约 6,013 px 坐标。修复后 320×615、390×844、1280×844 验证滚动前后操作栏位置不动，未盖住最后一排；覆盖 61 张角色相册图、100 张聊天历史样本及删除确认取消。正式网页与使用 2.9.269-S 包内网页的隔离叠加版本均通过。
- `node scripts/test-backup-recovery.cjs long-press delete-failure` 通过触屏长按与删除失败保留。［Impeccable］320×615 操作栏对齐检查无发现，UI 重编译 71 个组件、资源检查 210 项、差异校验通过。`test-image-history.cjs` 的旧聊天补图用例在基线和本分支均于第 100 行超时，与本次操作栏回归分开记录。
- **U108 安卓真机待验**。2.9.270 双版已通过包内相册多选回归（P270）；真机需复核窄屏底部手势区域及多选下载。

## U106 聊天阅读与楼层编辑交互

- **U106 认领**（RFLinggg / Codex，分支 `codex/chat-reading-interactions`，基线 `6a50e3f` / 2.9.268）。沿用当前皮肤，核对跳楼定位、旧楼编辑与自动加载面板的阅读反馈；共用交互覆盖经典及现代布局。

- ~~**U106 源码与浏览器交互验证**~~（修复 `90fe5c2`）。两套布局使用共用楼层定位、阅读导航与消息编辑组件。定位打开不聚焦数字输入，楼层范围错误就地提示；快捷调整与直接跳转分开，退出弹窗恢复焦点。编辑显示楼层，操作置于字段上方，第二次编辑不会覆盖当前草稿。面板占位承接现有日夜配色，重试即时反馈并防重复触发，失败保留焦点和重试入口。保留 U105 的懒挂载、离屏回收及存档格式。
- `node scripts/test-chat-ui-panels.cjs`、`test-history-message-editor.cjs`、`test-chat-page-io.cjs`、`test-high-floor-perf.cjs`、`test-floating-controls.cjs` 通过；72/400 条记录覆盖跳楼、输入校验、全角数字、键盘焦点、编辑写回、回收恢复、失败重试和草稿。浏览器回放 320px 宽及 320px 短视口；经典、玥玥、冬至、蝶栖的昼夜定位文字对比均达到 4.5:1。网页编译 71 个组件、210 项资源检查与 `git diff --check` 通过。预览为实际网页配合合成聊天数据。
- **U106 安卓真机待验**。工作分支已并入 2.9.269 打包分支，包内浏览器验证见 P269；设备键盘、系统返回和触屏手势仍需真机验证。

## U107 NovelAI 生图种子

- **U107 认领**（RFLinggg / Codex，分支 `codex/novelai-image-seed`，基线 `6a50e3f` / 2.9.268）。在共享高级生图参数增加可选种子，留空随机；核对设置页、生图台、聊天的 NovelAI 请求和恢复默认行为。来源分支初记 U106，与同期聊天交互重号，整合后编号为 U107。

- ~~**U107 源码与浏览器回归**~~（`854ab8f`）。NovelAI 的生图设置和生图台参数共用种子。留空或恢复默认由接口适配器随机选取；固定种子用于之后的聊天配图和生图台请求。接受 0 到 4294967295 的整数，非法值恢复上次设置。OpenAI 兼容和原站任务请求沿用各自现有参数。
- `node scripts/test-image-workbench.cjs` 现代、经典布局通过，覆盖设置页与生图台互通、真实请求体、0 和最大值、越界、恢复默认、重载回读及原站任务请求。`test-image-providers.cjs`、`test-image-settings.cjs`、网页编译 68 个组件、资源检查 210 项、`git diff --check` 通过。旧 `test-image-relays.cjs` 在基线和新分支均因密钥控件选择器同时匹配两项而中断。
- **U107 待主线合入和真机验证**。2.9.269 双包已交付；浏览器与包内测试使用模拟生图接口，实际生图与覆盖安装仍待设备验证。

## U105 聊天面板自动挂载与长聊天滚动排查

- **U105 认领**（RFLinggg / Codex，分支 `codex/chat-panel-lazy-mount`，基线 `2a309a4` / 2.9.267）。大型模板随阅读位置自动挂载，核对多个模板、旧楼回收、编辑时的滚动和长聊天常驻 DOM，不改存档格式。

- ~~**U105 源码与浏览器回归**~~（修复 `8b1182c`）。解除大型模板的手动加载限制。每个已存模板有独立挂载位置；可见的重面板分批自动加载，离屏回收保留占位高度。普通面板靠近视口加载，已显示的最近几轮轻面板沿用保留策略。跳楼后在局部范围内滚动也继续加载。正文 iframe 的临时序列化缓存增加体积限制，超大项从原消息恢复；显示范围外的正文副本释放。存档、快照、卡片脚本和原有隔离规则不变。
- `node scripts/test-chat-ui-panels.cjs` 的 72 条合成记录：2.9.267 旧包代码回放同侧两个模板离屏恢复变成四个，新版现代、经典均保持两个；两块最新大面板自动显示，历史跳转、超大正文 iframe 回收后恢复、单块损坏重试和换卡通过。`test-chat-page-io.cjs` 的 400 条存档通过搜索、回翻、编辑、追加、导出与文件副本一致性；`test-history-message-editor.cjs`、`test-high-floor-perf.cjs`、`test-chat-opening.cjs`、`test-card-css-imports.cjs`、`test-card-css-layers.cjs` 通过。网页编译 68 个组件、资源核对 210 项及 `git diff --check` 通过。
- **U105 安卓与反馈卡待验**。2.9.268 双包已本地交付（见下）；真机覆盖安装与反馈卡长聊尚待验证。需在出现卡顿的手机与相同卡片、相近楼层复核；如能重现，再分开观察卡内动画和脚本、外链资源及附图负载。

- **U105 双包认领**（RFLinggg / Codex，分支 `codex/package-2.9.268`，基线 `f234bd7`）。按已验收的 2.9.267 正式版和 S 版各自的包体构建 2.9.268 / 625、2.9.268-S / 626，保留原签名和 S 审核台，做本地双包与包内回放。

- ~~**U105 本地双包与包内回放验收**~~（认领 `ff9cf78`，构建 `4c882da`，功能 `8b1182c`）。正式版 2.9.268 / 625，10,344,972 字节；S 版 2.9.268-S / 626，10,963,624 字节。交付在 `outputs/RP-local-2.9.268-双版/`。成品重新读回，字节数、SHA-256 和 CRC 与构建结果一致。
- `python -X utf8 -B D:/rpl3/dual268/assemble.py`：原证书 v1/v2/v3、`aapt dump badging` 包名与版本、ZIP 对齐和 CRC 通过。网页资源正式 210 项、S 212 项，三个 DEX 分别与各自 2.9.267 底包逐字节一致。S 的审卡台页面与悬浮球代码保持原样，正式包无审核入口。构建、资源核对 210 项、更新公告回放、发布预检 6 项及更新服务单测 7 项通过。
- 两个成品解出的网页分别运行 `node scripts/test-chat-ui-panels.cjs <webRoot>`、`node scripts/test-history-message-editor.cjs <webRoot>`。现代及经典布局的两块大型面板自动显示，回翻同楼恢复两块，旧楼编辑、保存、取消与刷新回读通过。`node D:/rpl3/dual268/verification/s-review.cjs` 单独验证 S 版经典和玥玥布局下审核球打开、拖动、PNG 导入、审核本子及模拟原生入口。保留真机与反馈卡待验；本轮未合入主线、未发布 GitHub Release、未切换服务器。

## P269 聊天交互与 NovelAI 种子双包

- **P269 认领**（RFLinggg / Codex，分支 `codex/package-2.9.269`，基线 `6a50e3f` / 2.9.268）。合入已认领的聊天阅读交互和 NovelAI 种子两个分支，沿用原签名构建本地双包。默认聊天面板美化仅为预览，本轮不纳入。

- ~~**P269 本地双包已交付**~~。认领 `91b6571`，功能提交 `90fe5c2`（聊天交互）、`854ab8f`（NovelAI 种子），合并 `451c2dd`，构建 `01e377c`。输出在 `outputs/RP-local-2.9.269-双版/`。
- **2.9.269 / 627**：10,349,068 字节，SHA-256 `ac9a07875c017b0b315a533a1872ba02bca8b7935e3c18dbe36815517e086024`。
- **2.9.269-S / 628**：10,967,720 字节，SHA-256 `2239d8987961c613bd61f636238e278c2f6b1f96442745a24eb9d1bcdba55cc4`。
- `python -X utf8 -B D:/rpl3/dual269/assemble.py`：核验两包的原证书、v1/v2/v3 签名、ZIP 对齐、CRC、包名和版本。网页资源正式版 210 项、S 版 212 项；三份 DEX 分别与各自 2.9.268 底包逐字节一致。成品重新读回与构建哈希一致。
- 两份实际 APK 解包后运行 `test-chat-ui-panels.cjs`、`test-history-message-editor.cjs` 和 `test-image-workbench.cjs`，经典及现代布局均通过旧楼跳转、编辑、面板回收/重试、固定种子 0 与最大值、清空随机、重开回读及聊天配图模拟请求。正式包的 `test-image-providers.cjs`、S 包的 `test-floating-controls.cjs` 和审核台打开/拖动/PNG 导入回放通过。
- `compile-ui.cjs` 重编译 71 个组件，`check-resources.mjs` 核对 210 项网页资源。长聊天分页、更新公告、生图设置、发布预检 6 项和更新服务单测 7 项通过。备份打包脚本重跑只有本地依赖路径注释差异，交付仍沿用 2.9.268 的备份资源。
- **P269 真实设备待验**。覆盖安装及真实 NovelAI 请求由维护者验证。源码留在打包分支，未合入主线、未创建标签、未上传 APK 到 GitHub Release 或更新服务器。

## R268 2.9.268 正式发布与稳定源同步

- **R268 认领**（RFLinggg / Codex，分支 `codex/release-2.9.268`，构建源码 `4c882da`）。沿用已验收的正式 APK 2.9.268 / 625；主线、GitHub 和软件内稳定源分别核对。开工时 GitHub 与稳定源均为 2.9.267 / 623；S 版只在本地交付。

- ~~**R268 主线与 GitHub 正式发布**~~。构建 `4c882da`、功能 `8b1182c` 已合入主线。标签 `v2.9.268` 指向 `b0384bd`，[GitHub Release 494972299](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.268) 为最新版。仅上传正式 APK 和单版 SHA-256 文件，草稿及公开附件均完整回读并与本地成品逐字节一致：`com.rphub.local2`、2.9.268 / 625、10,344,972 字节，SHA-256 `ddbca3766c68f39d63528be704d695b799dd15983cd5fc6282f21fab94dc96ab`，原证书 v1/v2/v3、ZIP 对齐和 CRC 通过。
- `python -X utf8 -B scripts/check-release.py 2.9.268 --latest v2.9.267`、发布预检 6 项、更新服务测试 7 项通过。发布提交的网页、安卓和原生源码与构建提交一致，正式包 210 项网页逐项核对；2.9.267 与 2.9.268 APK 的更新控制器离线回放中，2.9.267 / 623 识别 625 并传出正确的下载地址和摘要，2.9.268 / 625 显示当前已是最新版。
- **R268 软件内稳定源待同步**。公开 Release 后回读稳定清单仍为 2.9.267 / 623；由现有定时任务下载并验证后切换。切换后用 `python -X utf8 -B D:/rpl3/release268/verify-stable.py` 回读清单和整包，核对与 GitHub 一致并回放更新检查。
- **R268 真机待验**。覆盖安装和反馈卡长聊表现留待真机验证。

## R267 2.9.267 正式发布与稳定源同步

- **R267 认领**（RFLinggg / Codex，分支 `codex/release-2.9.267`，构建源码 `983f846`）。沿用已验收的正式 APK 2.9.267 / 623，合入最新主线，核对 GitHub 正式附件和软件内稳定源。开工时 GitHub 与稳定源均为 2.9.266 / 621。

- ~~**R267 主线与 GitHub 正式发布**~~。正式构建源码 `983f846`、功能 `ea2985e` 已合入主线；标签 `v2.9.267` 指向 `afcd34d`。[GitHub Release 494609539](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.267) 已公开为最新正式版，附件只有正式 APK 和对应 SHA256 文件。草稿和公开附件均完整回读并与本地成品逐字节比对；包名 `com.rphub.local2`，版本 **2.9.267 / 623**，10,344,972 字节，SHA-256 `1cbbb6efcbd0a4db23959ed7531d3af99e7a75f5bd20e526253f915bb1c43181`，原证书 v1/v2/v3、ZIP 对齐和 CRC 通过。
- APK 内 210 项网页资源与构建提交一致，发布源码与已验收构建的安卓、原生和网页源码一致。`python -X utf8 -B scripts/check-release.py 2.9.267 --latest v2.9.266`、发布预检 6 项、更新服务测试 7 项均通过。
- ~~**R267 软件内稳定源**~~。服务器经定时任务切换到 2.9.267 / 623。从公网清单获取的完整 APK 与 GitHub 正式附件及本地正式包逐字节相同，包名、安装序号、更新说明、文件大小、SHA256 和原证书均一致。用两版 APK 内的更新控制器和实时公网清单回放：2.9.266 / 621 能发现 623 并交给下载接口正确的版本和地址；2.9.267 / 623 显示已是最新版。
- **R267 真机待验**。覆盖安装与触控体验留待真机检查。

## U104 角色列表加载更多与聊天画师串快捷切换

- **U104 认领**（RFLinggg / Codex，分支 `codex/card-pagination-artist-shortcut`，基线 `e410511` / 2.9.266）。角色卡列表首屏保留 8 张，点「加载更多角色」每次追加最多 30 张；聊天悬浮球选择内置画风或已保存的自定义画师串，共用已有生图设置。核对现代、经典布局与选择后的生图请求。

- ~~**U104 源码与浏览器回归**~~（修复 `ea2985e`）。角色网格首屏 8 张，每点一次最多追加 30 张，原排序和封面懒加载保留。聊天悬浮球新增「画师串」，列出现有自定义画师串与可用的内置画风，当前项标记并保存到共用生图设置。
- 两套布局的 73 张测试卡回放均从 8 → 38 → 68 → 73；原卡片顺序保留，收藏置顶，搜索重置到 8 张。`node scripts/test-image-workbench.cjs` 验证从悬浮球切换内置、自定义串、返回键关闭、实际模拟请求和重启回读；`test-floating-controls.cjs`、`test-character-loading.cjs` 通过，320 × 520 视口长列表滚动和焦点返回通过。`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（68 个组件）、`node scripts/check-resources.mjs`（210 项）通过。
- **U104 真机待验**：本轮未打包和发布，实际安卓 WebView 的触控体验待在包含改动的 APK 中验证。

- **U104 双包认领**（RFLinggg / Codex，分支 `codex/package-2.9.267`，基线 `79ddfb8`）。正式版 2.9.267 / 623，S 版 2.9.267-S / 624；分别基于已核验的正式 2.9.266 与 S 2.9.265，保留原签名和各自功能。本次本地交付。

## R266 2.9.266 正式发布与稳定源同步

- **R266 认领**（RFLinggg / Codex，分支 `codex/release-2.9.266`，基线 `9acf3ec`，纳入 U103 `121a7c2`）。构建正式版 2.9.266 / 621，沿用原签名，核对主线、GitHub Release 和软件内稳定源。本轮只构建正式版。开工时 GitHub 和稳定源均为 2.9.265 / 619。

- ~~**R266 正式 APK 构建与本地验收**~~。构建 `dd029e2`，修复 `121a7c2`。正式包 `com.rphub.local2`，版本 **2.9.266 / 621**，10,344,972 字节，SHA-256 `62ae7727b4cf55b1bd13e69c0ef7a360ed2e6d339d166db69e773e070c0a67f8`。`aapt dump badging`、原证书 v1/v2/v3 签名、ZIP 对齐及 CRC 均通过。210 项网页文件与构建提交逐字节一致；包体仅变更版本、更新说明、NAI 提示词，原生代码一致。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（67 个组件）、`node scripts/check-resources.mjs`（210 项）、`node scripts/test-release-notes.cjs --behavior-only`、发布预检 6 项、稳定源同步 7 项通过。用 APK 内实装资源运行 `test-image-providers.cjs`、`test-image-workbench.cjs` 和 GalGame 正面词对照，常规 NAI 的 `uncond_scale` 保持 `1`。

- ~~**R266 主线与 GitHub 正式发布**~~。修复合入正式标签 `v2.9.266`（`adb4042`）。发布 [GitHub Release 493324951](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.266)，`python -B scripts/check-release.py 2.9.266 --latest v2.9.265` 通过。草稿和公开附件分别完整回读；安装包及校验文件与本地交付一致。

- ~~**R266 软件内稳定源**~~。公网 `latest.json` 已切换到 2.9.266 / 621。服务器 APK 完整回读，包名、原签名、安装序号、字节数及 SHA-256 一致，文件与 GitHub 正式附件逐字节相同。使用两版 APK 中的实际更新控制器和实时稳定清单回放：2.9.265 / 619 会显示更新并传递正确的下载信息，2.9.266 / 621 显示当前已是最新版。
- **R266 真机待验**。真机覆盖安装及真实 NAI 站点出图留待实机检查。

## U103 NAI 原生正面提示词顺序

- **U103 认领**（RFLinggg / Codex，分支 `codex/nai-prompt-order`，基线 `9acf3ec` / 2.9.265）。聊天与生图台的 NAI 原生请求统一为画师串在前、画面词在后，并按 STA1N 的做法处理正面词的换行；保留原负面词、模型参数及其他接口协议。用本地模拟接口核对实际请求。

- ~~**U103 源码与本地回放**~~（修复 `121a7c2`）。聊天和生图台共用的 NAI 原生请求将画师串放在前面、画面词放在下一行；两段正面词的字面 `\n` 均转换成实际换行，空段略过。`input` 和 V4/V5 的 `base_caption` 一致；`uncond_scale` 保留原值，负面词、其他参数、STA1N 任务接口和 OpenAI 协议不变。
- `node scripts/test-image-workbench.cjs`、`node scripts/test-image-providers.cjs`、`node scripts/compile-ui.cjs` 和 `node scripts/check-resources.mjs`（210 项）通过。用内置 GalGame 画师串拦截请求，与 STA1N 公开后端 `6877b159` 的提示词拼接结果逐字比对一致；常规 NAI 原生请求的 `uncond_scale` 仍为 `1`。
- **U103 真机和真实出图待验**：后续在安装包含修复的 APK 后，用同一画师串和画面词验证原生站点。此分支尚未合入主线，未打包或发布。

## R265 2.9.265 正式发布与稳定源同步

- **R265 认领**（RFLinggg / Codex，分支 `codex/release-2.9.265`，构建源码 `f407179`）。发布 U102 已验收的正式 APK 2.9.265 / 619，合入主线，核对 GitHub 正式附件和软件内稳定源。S 版保留本地。开工时 GitHub 与稳定源均为 2.9.264 / 617。

## U102 聊天超时不设限

- **U102 认领**（RFLinggg / Codex，分支 `codex/chat-timeout-unlimited`，基线 `b7c775e` / 2.9.264）。聊天超时增加全局「不设限」，默认关闭；只影响之后的聊天请求，关闭后恢复原秒数，手动停止与站点错误保留。同步核对经典和现代设置、安卓原生连接与普通网页连接。计划本地 2.9.265 / 619 和 2.9.265-S / 620 双包。

- ~~**U102 源码与本地双包验证**~~（认领 `5e22d82`，修复 `f407179`）。现代、经典和经典全部设置共用开关；开启后保留三项设置值，聊天、工具选择和工具续答取消软件的首次输出等待、输出中断等待和总时限。原生聊天同时取消连接和读取超时，模型列表与生图沿用原时限。诊断仍可识别出站点 504 和手动停止。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（67 个组件）、`node scripts/check-resources.mjs`（210 项）、`test-release-notes.cjs --behavior-only`、发布预检 6 项与更新服务 7 项通过。对签名包解出的网页运行 `test-chat-timeout-settings.cjs`、`test-android-api-connection.cjs`，覆盖开关重启回读、关闭后恢复秒数、恢复默认、工具续答以及停止和断连。共用传输代码的 `test-chat-transport.cjs` 验证 30 秒限时请求会终止，而不限时请求在 31 秒仍能继续输出；超过原首段与中断时限、手动停止和站点 504 均通过。流式导入编译产物只产生本机依赖路径注释差异，保留原文件。
- 本地正式版 **2.9.265 / 619**，10,344,972 字节，SHA-256 `3ebf9522e3c0c82531f93b291c5e05a21c030046f291ecb9f24563b7fa591f4c`；S 版 **2.9.265-S / 620**，10,963,624 字节，SHA-256 `bd2580f5d02cd9b3a0fa89606a9e663abedddd8bf4b27759d7e891f7967bd50e`。原 v1/v2/v3 签名、版本、ZIP 对齐与 CRC 通过，正式版 210 项、S 版 212 项网页逐项核对。两包只替换各自 `classes2.dex` 中的两个连接类和一个配套回调类，并复核 30 处桥内方法引用。S 审核台 5.2.2 及经典、现代悬浮球打开和拖动通过包内回放。交付物位于 `outputs/RP-local-2.9.265-测试/`。
- **U102 真机待验**。真机覆盖安装与真实站点长时间等待留待实测；开发分支未合入主线，未发 GitHub Release，未切换软件内稳定源。S 版仅本地交付。

## R264 2.9.264 正式发布与稳定源同步

- **R264 认领**（RFLinggg / Codex，分支 `codex/release-2.9.264`，构建源码 `4cc5682`）。发布 U101 已验收的正式 APK 2.9.264 / 617，合入源码、核对 GitHub 附件与软件内稳定源。

- ~~**R264 主线与 GitHub 正式发布**~~。构建提交 `4cc5682` 已合入主线。标签 `v2.9.264` 指向 `2a294b4`。GitHub Release `491537821` 于北京时间 2026-12-22 00:58:30 公开为最新正式版。公开前完整回读 APK 和 SHA256 文件并与本地附件比对，公开后验证两个匿名下载入口。正式包为 `com.rphub.local2`，安装序号 617，10,340,876 字节，SHA-256 `53521d1d3f3de8a55c79162bd313105e5f4f28632d8beb058629dac19a98f475`。`aapt dump badging`、`apksigner verify --verbose --print-certs` 通过，v1/v2/v3 和原证书一致。ZIP CRC 与 210 个网页文件比对通过。
- `python -X utf8 -B scripts/check-release.py 2.9.264 --latest v2.9.263`、`python -X utf8 -B -m unittest discover -s scripts -p test_release_preflight.py -v`（6 项）、`python -X utf8 -B -m unittest discover -s scripts/update-server -p test_sync.py -v`（7 项）通过。
- ~~**R264 软件内稳定源**~~。公网清单于北京时间 2026-12-22 01:11:35 切到 2.9.264 / 617。通过清单 URL 完整下载 APK，核对包名、版本、安装序号、长度、SHA-256、ZIP CRC 和原签名。APK 与 GitHub 附件、本地正式包逐字节一致，清单更新说明与正式版说明一致。
- `Get-Content -Raw D:/rpl3/release264/stable-readback/replay-live.json | node D:/rpl3/release264/stable-readback/replay.cjs` 使用实际 APK 内的控制器和公网清单回放。2.9.263 / 614 提示更新并向模拟原生下载桥传递 617 的正确 URL、大小及 SHA-256。2.9.264 / 617 显示当前版本。
- **R264 真机待验**。已有 Android 14 模拟器覆盖安装记录。真机覆盖升级和原反馈生图站仍待实测。S 版仅本地交付。

## U101 生图台接口兼容与共享配置

- **U101 认领**（RFLinggg / Codex，分支 `codex/image-workbench-sync`，基线 `2701f3c`）。核对生图台与聊天生图的真实请求，统一接口和画师串配置，补齐自定义串及高级设置恢复默认。回归正式版与 S 版两套网页和旧配置。
- ~~**U101 生图台源码与本地双包验证**~~。源码 `082a26e`、控件样式 `4cc5682`。用 2.9.263 包内网页复现，两个模拟接口在聊天中分别访问 `/images/generations` 和 `/ai/generate-image`，旧生图台固定拼接 `/api/jobs` 并得到 404。新版共用三种协议的请求、所选站点、密钥及完整画师串列表，启动时迁移旧生图台连接并优先沿用同地址的已有配置。参数页可恢复共用的五项高级生图参数。
- 交付 `outputs/RP-local-2.9.264-测试/` 下的正式版 2.9.264 / 617（10,340,876 字节）和 S 版 2.9.264-S / 618（10,959,528 字节）。两包用原证书签名，v1/v2/v3、ZIP 对齐、CRC、manifest 版本及 SHA-256 回读通过。正式版 210 项、S 版 212 项网页资源逐项核对。S 版以审核台修复包 616 为底，两份审核页面、悬浮球组件和三个 DEX 的保留检查通过。
- 对两份最终 APK 解出网页后，分别用 `RPHUB_TEST_WEB_DIR` 运行 `node scripts/test-image-workbench.cjs`，现代和经典布局均通过。覆盖三种协议、OpenAI 原生连接桥模拟、相对图址、跨域预览、仅用自定义负面词、画师串双向编辑与重启回读、参数恢复、旧连接迁移重试、取消、下载和插入聊天。`test-image-providers.cjs`、`test-image-settings.cjs`、`test-independent-image-count.cjs`、`test-backup-recovery.cjs`、`check-resources.mjs` 通过。NovelAI 专项回放调整本机依赖路径、控件选择器和本地取图夹具后，ZIP、PNG、JSON 和单次请求错误路径通过。S 审核台 5.2.2 包内回放通过两套布局的悬浮球点开与拖动。
- Android 14 隔离模拟器验证 614 → 617 → 618 覆盖安装，保留测试档案。打开正式版生图台参数页与连接页，最终 S 包复装后打开生图台连接页，S 版悬浮球打开审核台。
- **U101 真机与原反馈站点待验**。需使用反馈者原接口和设备再跑生图。历史聊天续写补图用例 `test-image-history.cjs` 在 2.9.263 基线和本次运行均等待超时，留待单独定位。

## R263 2.9.263 正式发布与稳定源同步

- **R263 认领**（RFLinggg / Codex，分支 `codex/release-2.9.263`，构建源码 `eea6938`）。沿用 U98 已验收的正式 APK 2.9.263 / 614，合入源码、公开 GitHub 正式附件，并逐项核验软件内稳定源。S 版沿用本地交付。

- ~~**R263 主线与 GitHub 正式发布**~~。构建提交 `eea6938` 已合入主线。标签 `v2.9.263` 对应 `13625b3`。GitHub Release `491169281` 于北京时间 2026-12-21 20:42:26 公开为最新正式版，附件为正式 APK 和对应 SHA256 文件。公开前完整回读两份附件并逐字节比对，公开后检查匿名下载。正式包为 `com.rphub.local2`，安装序号 614，10,349,068 字节，SHA-256 `ec4593b4dad5e68988ed73b6bd8fae99b4a9684d0a50e5d4a495a924214d3bad`。原证书 v1/v2/v3、ZIP 对齐与 CRC，以及 210 个网页文件与构建提交逐项比对通过。
- `python -X utf8 -B scripts/check-release.py 2.9.263 --latest v2.9.260`、`python -X utf8 -B -m unittest discover -s scripts -p test_release_preflight.py -v`（6 项）、`python -X utf8 -B -m unittest discover -s scripts/update-server -p test_sync.py -v`（7 项）及 `git diff --check` 通过。
- ~~**R263 软件内稳定源**~~。服务器直拉较慢，暂存从 GitHub 完整回读并复核 SHA-256 的正式附件，经既有 `rpctl publish` 入口于北京时间 20:46:32 完成校验和切换。公网 `latest.json` 的包名、版本、安装序号、大小、SHA-256 与说明一致，完整下载的 APK 与 GitHub 和本地正式包逐字节一致。复跑 `rpctl sync` 确认 `Release already mirrored: v2.9.263`，服务 `Result=success`、`ExecMainStatus=0`，定时器保持运行。
- `Get-Content -Raw D:/rpl3/release263/stable-readback/replay-live.json | node D:/rpl3/release263/stable-readback/replay.cjs` 使用公网清单和实际 APK 内的更新控制器回放。2.9.260 / 608、2.9.262 / 612 均提示 614 并向模拟原生下载桥传递正确版本、URL、大小和 SHA-256。2.9.263 / 614 显示当前版本。
- **R263 真机待验**。安卓真机覆盖安装、旧存档与真实工具站点仍待实测。S 版沿用本地交付。

## U98 2.9.263 本地双包

- **U98 认领**（RFLinggg / Codex，分支 `codex/dual-263`，源码基线 `94ea0cb`）。以已验签的 2.9.262 / 612 与 2.9.262-S / 613 为安装包基线，带入 U96 清空聊天修复和 U97 工具调用专用 API，补写软件内更新日志，交付原签名 2.9.263 / 614 与 2.9.263-S / 615。包内回放、APK 核验与真机覆盖安装分别记录。
- ~~**U98 本地双包构建与包内回放验收**~~（认领 `6e89c63`，构建 `eea6938`，U96 `b7c60f8`，U97 `b2328ad`）。正式版 2.9.263 / 614，10,349,068 字节。S 版 2.9.263-S / 615，10,693,288 字节。交付在 `outputs/RP-local-2.9.263-测试/`，双包回读与 `SHA256SUMS.txt` 一致。软件内日志记录专用工具 API 和清空聊天修复。
- `python -B D:/rpl3/dual263/package_263.py` 验证两版的原证书 v1/v2/v3、包名、序号、ZIP 对齐及 CRC。各版三个 DEX 均与相应 262 底包逐字节一致。除签名与版本清单外，只有六个网页资源有变化，正式版 210 项、S 版 212 项网页与构建树逐项一致，S 审卡入口隔离通过。
- 两份最终 APK 解出的网页分别完成 `test-active-tool-api.cjs`、`test-chat-delete.cjs`、`test-release-notes.cjs --behavior-only`（增加 263 公告标题断言）。覆盖专用站分流、掷骰和检索、取消失败、重开读回、有无开场白的清空、分支隔离、失败回滚及公告窗口。网页编译、210 项资源检查、发布检查 6 项、更新服务测试 7 项和 `git diff --check` 通过。流式导入编译产物只有本机依赖路径注释差异，保留原文件。
- **U98 真机待验**。本地交付，开发分支独立保存。开工检查的 GitHub 正式版为 2.9.260，软件内稳定源安装序号为 608。安卓覆盖安装、旧存档和真实工具站联调待设备验证。

## U97 工具调用专用 API

- **U97 认领**（RFLinggg / Codex，分支 `codex/tool-api`，基线 `78dea99`）。工具全局设置可独立选用已有站点和模型，让它决定是否调用工具并生成参数。验证跟随聊天、专用调用、结果回传、失败取消及两套布局回读。
- ~~**U97 源码与浏览器验收**~~（认领 `57c796a`，源码 `b2328ad`）。现代与经典布局可选「工具调用 API」，默认跟随聊天。专用模式读取最近最多 8 条对话文字，每轮判断一次并执行最多 5 项工具。站点使用各自保存的密钥，聊天模型接收应用执行的结果。工具站失败或配置缺失时提示并继续聊天，用户中止会取消整轮。
- `node scripts/test-active-tool-api.cjs` 在隔离 Edge 用两个模拟站点验证模型列表、分站凭据、随机和本地检索、强制和自适应、JSON 与流式正文、缺少密钥、错误、取消、关闭全部工具及跨布局重开回读。`node scripts/test-api-scheduling.cjs`、`node scripts/test-chat-transport.cjs`、`node scripts/test-reply-notifications.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（210 项）和 `git diff --check` 通过。流式导入编译成功，产物只出现本机依赖路径注释变化，保留原文件。
- ~~**U97 待打包**~~。已随 U98 双包完成验证。**U97 安卓与真实专用站点待验**。

## U96 无开场白的角色卡清空聊天失败

- **U96 认领**（RFLinggg / Codex，分支 `codex/clear-chat`，基线 `b9386b7`）。2.9.260、2.9.262 在无开场白时会把用户确认的清空当成误写空聊天。修复确认后的清空路径，验证当前分支的聊天与记忆回读、原分支隔离及防误覆盖。
- ~~**U96 源码与浏览器验收**~~（认领 `85285ed`，源码 `b7c60f8`）。只有确认「清空聊天」才允许将当前分支写成空聊天，聊天和记忆在同一事务提交。带开场白的卡仍保留开场白。普通保存的空写入保护继续生效。
- `node scripts/test-chat-delete.cjs` 通过。使用现有两分支各 70 条聊天、两条分块记忆的样本，验证取消、清空失败回滚、关闭记忆功能时按需读取、只清空所选分支、重进回读和自动保存防误覆盖。`node scripts/test-chat-storage.cjs`、`node scripts/test-chat-page-io.cjs`、`node scripts/test-memory-io.cjs`、`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（210 项）和 `git diff --check` 通过。流式导入生成物仅有本地依赖路径注释差异，保留原文件。
- ~~**U96 APK 待验**~~。U98 双包回放确认有开场白的卡保留开场白，无开场白的卡可清空。**U96 安卓现场待验**。

## U95 2.9.262 双包：生图原生连接、开局 UI 与工坊修复

- **U95 认领**（RFLinggg / Codex，分支 `codex/dual-262`，基线 `453801b`）。以已验签的 2.9.261 / 610 和 2.9.261-S / 611 为包基线，合入 R2 折叠、紫临选卡与大型世界书改动，修复开局 UI 延迟挂载，为 OpenAI 兼容生图站点增加可选安卓原生连接。交付原签名本地双包 2.9.262 / 612 和 2.9.262-S / 613。

- ~~**U95 双包与回放验收**~~（认领 `3dfb389`，构建源码 `df3e818`，R2 与紫临基线 `453801b`）。正式版 2.9.262 / 612 为 10,344,972 字节，S 版 2.9.262-S / 613 为 10,689,192 字节；位于 `outputs/RP-local-2.9.262-测试/`，交付回读的大小及 SHA-256 均一致。未合并主线、未发布 GitHub Release、未更新公网更新源。
- OpenAI 兼容生图按站点保存原生连接开关，默认关。打开同一路径读取模型和提交生图；已验证失败不会自动改用 WebView 重发。开局时首条助手消息正确挂载底部 UI；历史楼层在接近视口时恢复，空的一侧不生成占位。
- `python -B D:/rpl3/dual262/package_262.py` 双包原证书 v1/v2/v3、包名、序号、ZIP 对齐、CRC、包内网页、S 审卡入口隔离通过。`classes.dex` 和 `classes3.dex` 与各自 261 基包逐字节一致；`classes2.dex` 的 48 个类中，仅接口桥的两个类反汇编有差异。
- 两包各用 Edge 回放 `test-image-providers.cjs`（模拟原生桥、模型列表、图片回显、单次提交、旧三种协议和设置持久化）与 `test-role-card-workshops.cjs`（4,000 条，滚动最多 22 行，重进回读）；`D:/rpl3/dual262/verification/replay-opening.cjs` 用原卡验证开局、刷新及旧楼滑近恢复。`test-r2-backup.cjs` 在隔离的本地 Worker 从正式版恢复到 S 版 11,597,258 字节，覆盖折叠、重试、取消及截断保护。资源检查、网页编译、`test-chat-transport.cjs`、`git diff --check` 通过。
- **U95 待实机验证**：手机覆盖安装由玲实测，核对旧存档、报告卡的开局面板与真实大型草稿。极序真实出图和真实 Cloudflare Worker 的安卓联调待验证；本轮未提交付费生图请求。

## U94a 数据与备份的 R2 折叠入口

- **U94a 认领**（RFLinggg / Codex，分支 `codex/r2-backup-collapse`，基线 `c49dfef`）。根据 2.9.261-S 的界面反馈，让「Cloudflare R2 备份」默认收起，展开后仍可连接、备份和恢复。

- ~~**U94a 源码与本地浏览器验收**~~（认领 `2a9b1a0`，源码 `fdd0f62`）。R2 备份默认收起，展开后读取连接设置；收起时保留表单内容并重新遮挡口令。Edge 与本地 HTTPS Wrangler 通过 `node scripts/test-r2-backup.cjs`，覆盖键盘展开、折叠高度、草稿保留、重进与约 11.6 MB 上传和恢复。`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（210 文件）、`git diff --check` 通过。
- **U94a APK 与真机待验**：源码已在独立开发分支，等待含本次改动的 APK 和安卓现场验证。

## U72b 紫临工坊选卡与大型世界书列表

- **U72b 认领**（RFLinggg / Codex，分支 `codex/r2-backup-collapse`，基线 `fdd0f62`）。选卡每行只显示名称。合成数千条世界书复测导入、滚动与旧草稿恢复，保留世界书内容和未知扩展。

- ~~**U72b 源码与浏览器验收**~~（认领 `9b5148a`，源码 `57f95d1`）。角色卡列表只显示卡名，长卡名可换行。大型世界书只渲染可见区域及相邻条目，搜索和编辑使用完整条目，兼容现有草稿存储。
- `node scripts/test-role-card-workshops.cjs` 通过。360 px 视口导入 4,000 条，旧版同时挂载 4,000 行，修复后本轮滚动采样最多 22 行。验证滚动到末尾、折叠分组、搜索、分页、保存末条，以及刷新应用后回读 4,000 条及末条扩展字段。两套布局通过选卡与文件导入回归。`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（210 文件）、`node scripts/test-back-navigation.cjs`（30 轮）、`node scripts/test-ui-boundaries.cjs`、`git diff --check` 通过。
- **U72b APK 与真机待验**：等待含本次修复的 APK，使用反馈用户的大型草稿在安卓端核对恢复、滚动和编辑保存。

## U94 2.9.261 本地双包：紫临选卡与 Cloudflare R2 备份

- **U94 认领**（RFLinggg / Codex，分支 `codex/dual-261`）。基于已发布的 2.9.260 / 608 及本地 S 版 / 609，合入 U72a 紫临工坊选卡与 U93 Cloudflare R2 备份，构建原签名 2.9.261 / 610 和 2.9.261-S / 611。仅交付本地双包，真实 Cloudflare 部署及真机覆盖安装单列。

- ~~**U94 双包构建与本地交付**~~（认领 `8c89f6b`，构建 `5b2d356`，工坊回放测试调整 `2ad4327`）。正式版 2.9.261 / 610，10,340,876 字节；S 版 2.9.261-S / 611，10,685,096 字节。交付至 `outputs/RP-local-2.9.261-测试/`，两包按 `SHA256SUMS.txt` 回读一致。已交付本地双包；未合入主线、未发布 GitHub Release、未更新线上下载源。
- `python -B D:/rpl3/dual261/package_261.py` 检查原证书 v1/v2/v3、包名、安装序号、ZIP 对齐与 CRC；两个版本的 DEX 分别与对应 260 基包一致，审卡台仅在 S 版。提取最终签名包的网页，用 `node scripts/test-role-card-workshops.cjs` 在两版验证从 APP 角色卡列表导入及原文件导入；用 `node scripts/test-r2-backup.cjs` 和本地 HTTPS Wrangler 验证正式版与 S 版双向恢复约 11.6 MB、回执丢失后重试、取消及下载截断时保留原有数据。
- **U94 待真实环境验证**：需要真实 Cloudflare 账户完成 Worker 和 R2 部署，核对安卓端外部浏览器、联网与跨设备回读；安卓覆盖安装和原存档回读由玲实机验证。

## U72a 紫临工坊从角色卡列表导入

- ~~**U72a 源码与浏览器验收**~~（RFLinggg / Codex，分支 `codex/zilin-library-import`，基线 `3e409b7`，认领 `26a011c`，源码 `3eb5777`）。紫临工坊角色列表提供「从角色卡列表导入」。沿用 APP 目录顺序，可按卡名或简介搜索；仅在选中后读取该卡并预览。导入为工坊独立副本，原卡、工坊原稿、聊天数据和接口设置保持原样。
- 构建与验收：`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（209 文件、0 错误）、`git diff --check` 通过。Edge 运行 `test-role-card-workshops.cjs`，在 360 px 现代布局和 1280 px 经典布局验证空库、48 张卡分页搜索、返回选卡、头像和世界书/正则/UI 模板回读、工坊保存、原文件入口与公益模型隔离。`test-back-navigation.cjs`（30 轮）与 `test-ui-boundaries.cjs` 通过。
- **U72a APK 与真机待验**：本轮交付共用网页源码；未构建双包、未合入主线或发布。后续用对应 APP 包核对紫临工坊内的系统返回和真实角色卡导入。

## U93 自有 Cloudflare R2 备份

- **U93 认领**（RFLinggg / Codex，分支 codex/r2-backup，基线 3e409b7）。在「数据与备份」增加用户自有的 Cloudflare R2 存储，验证部署入口、完整备份分块上传、另一端列出与流式恢复、凭据隔离和失败保护。
- ~~**U93 源码与隔离验证**~~（认领 `7de69cf`，功能 `25f2518`）。「数据与备份」提供 Cloudflare 部署入口、连接验证、上传和按档恢复。使用私有 R2 绑定，凭据保存在独立的本机数据库。沿用备份内容开关与 v8 格式，移除已知 API 密钥。Worker 按 5 MiB 分块接收，仅列出完成的备份。恢复沿用现有的选择、确认与回滚。
- Wrangler 4.176.0 本地 HTTPS 和两套隔离 Edge 存档通过 `node scripts/test-r2-backup.cjs`。跨来源读回 11,597,258 字节、12 楼聊天、角色卡未知字段与记忆。首块和完成回执丢失后重试只产生一份备份，取消会话未生成对象，下载截断时保留本机角色卡。无口令访问被拒，导出内容不含测试口令与已知测试接口密钥。Worker dry-run、网页编译、209 项资源检查、`git diff --check`、`test-backup-transfer.cjs`、`test-backup-managed-flow.cjs`、`test-cloud-backup.cjs` 和 `test-stream-import.cjs` 通过。
- **U93 待联调**。需要真实 Cloudflare 账户完成 R2 开通与部署，随后在安卓与桌面安装环境验证外部浏览器跳转、联网、存档恢复与升级。当前交付为独立开发分支，主线合并和正式包发布分别验收。部署按钮当前指向该分支的模板，模板进入主线后可切换至主线链接。

## R260 2.9.260 正式发布与稳定源同步

- **R260 认领**（RFLinggg / Codex，分支 `codex/release-2.9.260`）。合入构建正式候选 APK 的源码与验证记录，核对正式包 2.9.260 / 608 的原签名、包内网页、GitHub Release 和软件内稳定源。沿用已验收的正式候选包。S 包保留本地。
- ~~R260 主线与 GitHub Release~~。构建源码 `da0e6aa` 已合入主线，标签 `v2.9.260` 指向 `b2d45b4`。正式 Release 仅含正式 APK 与 SHA256 校验文件，公开前已完整回读比对。正式包 com.rphub.local2，序号 608，10,328,407 字节，SHA-256 `2e5b207c12997a86d5b5ceac4cdbe3bf89ee3ed93e134dddd10a3dbe934db6fc`。原证书 v1/v2/v3、ZIP 对齐与 CRC、208 项包内网页与构建源码逐字节比对通过。`check-release.py 2.9.260 --latest v2.9.258`、发布检查 6 项、服务器同步测试 7 项与资源检查通过。
- ~~R260 软件内稳定源~~。将从正式 Release 完整回读的两个附件暂存到服务器，使用现有 `sync.publish` 核对正式 Release、附件摘要、原包名和不回退规则后原子切换。公网清单与完整 APK 均回读一致。分别用 258 / 604、259 / 606 与 260 / 608 包内更新控制器读取公网清单，前两版可发现 608 并生成正确下载参数，608 显示当前版本。现有同步服务复跑结果成功并确认 260 已镜像，定时器保持运行。
- **R260 真机待验**。保留 U207-F2 的覆盖安装、存档回读、广场和弱网备份验收。U92 的旧 WebView 菜单兼容位于独立分支，未进入当前正式包。

## U207-F2 RP-Hub 官网 2.0.7 第二批同步

- **U207-F2 认领**（RFLinggg / Codex，分支 codex/rp-hub-207-performance，基线为 2.9.259 第一批测试候选）。基准对照长聊天和记忆的热路径，将有限并发接入云备份现有分片、查重和恢复提交流程，交付两批合并的本地测试包。
- ~~**U207-F2 源码与本地双包验证**~~（远程认领 a843a5c，本地认领 6e418e3，源码 da0e6aa）。轮次索引随角色顺序和合并标记变化更新，记忆字数按页计算，补录复用已有总结索引，聊天检索按原排序规则生成入选预览。云备份并发上传小分片，下载按档位与批次耗时调节。超过 256 KiB 的分片单独传输，大聊天流式进入暂存，全部校验通过才可确认恢复。保留相同聊天的本机总结，替换聊天沿用恢复确认。
- 源码验证通过。命令包括 node scripts/build-stream.cjs、node scripts/compile-ui.cjs、node scripts/check-resources.mjs、git diff --check、test-memory-system.cjs、test-history-message-editor.cjs、test-high-floor-perf.cjs、test-chat-transport.cjs、test-release-notes.cjs --behavior-only、test-text-cache-budget.cjs、test-stream-import.cjs、test-backup-transfer.cjs、test-cloud-backup.cjs、test-cloud-long-chat.cjs。流式导入器生成文件只出现依赖路径注释差异，沿用第一批字节。24、80、1,600 楼的回放结果摘要与 2.9.259 相同。桌面 Edge CPU 降速 4 倍的 1,600 楼样本中，记忆翻页 120.7 → 3.5 毫秒，补录队列准备 1,205.5 → 19.4 毫秒。
- 签名包正式版 **2.9.260 / 608**，10,328,407 字节，SHA256 2e5b207c12997a86d5b5ceac4cdbe3bf89ee3ed93e134dddd10a3dbe934db6fc。S 版 **2.9.260-S / 609**，10,672,627 字节，SHA256 05a6d601b3a38076aa2f1805b4698e84c2b6798b4810b0006862a1c6be0ba2bf。包名 com.rphub.local2、原 v1/v2/v3 签名、ZIP 对齐及 CRC 均通过。208/210 个网页文件与构建树逐字节一致，三份 DEX 与各自 2.9.259 基包一致。
- 两包解出网页验证通过。test-webview-uuid-startup.cjs、test-plaza-card-update.cjs、test-image-providers.cjs、test-novel-navigation.cjs、test-floating-controls.cjs 均通过。云备份并发专项观察到 4 路上传、6 路下载，大分片单独传输。服务中断后重试跳过已确认分片，校验或暂存配额失败保留原数据。2.9.259 与候选生成相同云清单，嵌入 PNG、未知字段和同一聊天的原总结可读回。长聊天专项成功恢复 135,305,927 字节及 516 楼。正式包还通过分页聊天和 2.8.118 完整备份双向回放。旧备份回放在临时副本按现行默认导出去除接口密钥校验，旧备份导入仍读回原测试字段。
- **U207-F2 真机待验**。按对应版覆盖安装，核对现有聊天、记忆和图片，实测长聊天、云备份弱网与重试，以及广场实际登录、导卡和 S 审卡台。源码在独立分支，本地交付在 outputs/RP-local-2.9.260-测试。交付前回读 GitHub Release 与软件内稳定源均为 2.9.258。

## U207-F1 RP-Hub 官网 2.0.7 第一批同步

- **U207-F1 认领**（RFLinggg / Codex，分支 codex/rp-hub-207-sync，正式版基线 v2.9.258 / 34941cd 与 S 版 2.9.258-S）。核对生图标签、站点参数和结束状态，对照广场域名及移动端界面修复，制作隔离测试双包。
- ~~**U207-F1 第一批源码与本地双包验收**~~：远程认领 `0b2899a`，源码提交 `ddb535f`。万相广场首页、API、原生深链与主题脚本接入新域名，旧帖子链接与合法旧域回执通过回归。工坊标签、模型菜单、小说正文高度和检索定位完成修复，对话字号增加预览。确认 2.9.258 已在真实渲染链路编码生图标签，两版通过保留字符、自定义负面词和重画回归。
- 验证命令包括 `node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`、`git diff --check`，以及 `test-online-gesture.cjs`、`test-plaza-card-update.cjs`、`test-role-card-workshops.cjs`、`test-ui-boundaries.cjs`、`test-novel-navigation.cjs`、`test-image-providers.cjs` 和 `test-webview-uuid-startup.cjs`。旧 `test-startup-home.cjs` 断言在线菜单为两项，2.9.258 基线和本版均读到四项。两版的首次打开、模拟旧 WebView、保存、重载和导入暂存通过 UUID 专项。
- 本地测试双包为正式版 **2.9.259 / 606**、S 版 **2.9.259-S / 607**。原 v2/v3 签名、包名、安装序号、208/210 个网页资源和 SHA256 已回读。修复提交位于独立分支，开工复验的软件内更新源为 2.9.258。`outputs/RP-local-2.9.259-测试` 收录双包和验证说明。
- **U207-F1 真机待验**：分别覆盖安装对应旧版，检查首次启动、保存的对话和记忆，以及新广场登录与真实卡片导入。长聊天与云备份性能按第二批计划独立验证。

## U91 2.9.258 双版本地包

- **U91 认领**（RFLinggg / Codex，分支 codex/floating-review-clock，基线 2.9.257 / 602 与 2.9.257-S / 603）。合入 codex/webview-uuid 首次启动兼容，并包含 U89 时钟/审卡浮球、U90 版本迁移修复及当前分支已有修改；按原签名制作正式版 2.9.258 / 604 与 S 版 2.9.258-S / 605，逐包核对原证书、版本、网页、DEX 和双版差异。本轮只在本地交付，不上传 Release 或更新服务器。
- ~~U91 本地双包~~：源码与版本戳提交 af6d6c9，合并提交 036fd3b。正式版 2.9.258 / 604：10,324,311 字节，SHA-256 8d45058e2341292f378862d94409994ab13575dfb35d42009c337bd628f607a6。S 版 2.9.258-S / 605：10,672,627 字节，SHA-256 91c1681ef8fb8353ecdaacbc12d0130cb0fdb6aab1db95a3ff9fff2730970b22。两包均为 com.rphub.local2，原签名证书 5c60d5df…b57b，v1/v2/v3、zipalign、ZIP CRC、三份 DEX 校验通过；包内网页为正式 208 项、S 版 210 项，双版差异仅清单、S 审卡页面与对应网页、classes2.dex。classes2.dex 保留 S 版独有的审卡清理桥，并修正 PNG 捕获默认关闭和普通导出分流。
- 双包解出页面回放通过：test-webview-uuid-startup.cjs、test-webview-compat.cjs、test-version-migration-ui.cjs、test-floating-controls.cjs、test-stream-import.cjs、test-gallery-reroll-cleanup.cjs、test-character-storage.cjs、test-storage.cjs、test-chat-storage.cjs、test-cloud-backup.cjs、test-image-settings.cjs、test-release-notes.cjs --behavior-only。交付目录为 outputs/RP-local-2.9.258。
- ~~GitHub 正式发布~~：v2.9.258 已合入 origin/main 的 34941cd，GitHub Release 已公开，包含正式版 APK 和 SHA256SUMS 两个附件，回读摘要与本地一致。S 包仍只保留本地。
- ~~服务器稳定源同步~~：定时同步已切换公网 latest.json 到 2.9.258 / 604，返回 10,324,311 字节和 SHA-256 8d45058e2341292f378862d94409994ab13575dfb35d42009c337bd628f607a6。从公网完整下载回读的 APK 与正式 Release 逐字节一致。覆盖安装与旧 WebView、迁移、悬浮球和 S 审卡台仍待玲实机验收。

## U90 版本迁移空聊天分支报错

- ~~U90 源码与双版网页验证~~：修复提交 1aea98e。确认 2.9.255-S / 599 的原安装包（10,647,993 字节，SHA-256 deb70392f8a9b590dfcc1f98c62096d181052bb065982bf9a0266854b9702880）确实带有 if (messages.length || !existingCount) 这处未定义引用。迁移现在先读取目标分支现有消息数；旧卡该分支没有聊天时，保留目标聊天、UI 变量、变更记录和分支统计。跳过策略仍跳过已有聊天分支。
- node scripts/compile-ui.cjs、node scripts/check-resources.mjs（208 项、0 错误）、JS 语法检查和 git diff --check 通过。node scripts/test-version-migration-ui.cjs <web> 在正式网页和从 2.9.257-S / 603 解出的网页加 U89 S 覆盖后都通过：覆盖、跳过、空源分支保留和写入失败保护均验过。
- **待签名包与真机验收**：修复只进入当前开发分支；没有改写旧 2.9.255-S 安装包，也没有升版本、签发双包或发布。新包安装后仍需在设备上验证版本迁移结果。

## U89 双版本时钟、S 版审卡入口与旧 WebView 启动兼容

- **U89 认领**（RFLinggg / Codex，并行分支 codex/floating-review-clock 与 codex/webview-uuid，基线为 2.9.257 加 U88）。两版在聊天悬浮球中增加数种可显示本地时间的外观；S 版将审卡台入口改为可拖动悬浮球，在聊天主页面隐藏并与聊天悬浮球分开。保留广场卡片送审，普通角色卡导出正常，并为单独送审提供入口；同时兼容较旧 WebView 缺少 randomUUID 时的首次启动和存档同步。

- ~~U89 源码与隔离网页验证~~：修复提交 0ca695d。两版提供时间胶囊、竖式时钟和玻璃时钟三种外观；选用时钟外观后可在非聊天页面显示，沿用可拖动的聊天悬浮球位置。S 版移除广场顶部审卡按钮，在非聊天页面显示独立可拖动审卡球，与时钟球和聊天球避让；角色卡导出弹窗保留普通 PNG 下载，并提供单独的「导入审核台」选项。原生 Base64 PNG 仅在捕获开关开启时送审，默认关闭；广场 URL 下载分流保留。
- node scripts/compile-ui.cjs、node scripts/check-resources.mjs（208 项、0 错误）、git diff --check 及 JS 语法检查通过。scripts/test-floating-controls.cjs 在正式网页与 2.9.257-S/603 解出的网页加 S 覆盖后通过，覆盖三种时钟样式、非聊天页显示与拖动、双球错位、经典和玥玥布局、广场送审、普通 PNG 保存与单独送审的短时捕获。以当前 native/ 编译 45 个 Java 类并经 D8 生成 107,632 字节 classes.dex；ECJ 只有 8 条既有 API 弃用警告，D8 无错误。
- **并行 U89 UUID 兼容**（分支 codex/webview-uuid，基线 c032fb4 / 2.9.257）：修复提交 27cd2ba。统一存档同步、聊天与记忆分块、导入暂存、角色标识、生图接口配置及图库重生成所用 UUID。原生 crypto.randomUUID 可用时沿用，缺失时改用 getRandomValues 生成 v4 UUID。
- S 覆盖脚本现同步完整共享网页树，再补回审卡入口、PNG 分流与审卡页面，保留 S 版独有资源。重建的 258-S 网页通过缺少/具备 crypto.randomUUID 两种启动环境，首次启动、保存、重载和导入暂存回放通过。迁移覆盖/跳过/空源分支与写失败保护、聊天悬浮窗、图库重生成、角色存储、流式导入、云备份和生图设置专项回归通过。旧欢迎页动画用例在原始 257 和修复工作区均有导航超时。设备与签名包验收由 U91 记录。
- **待签名包与真机验收**：源码与网页回放均已完成；新包签名验收、覆盖安装及实际拖动、广场送审、PNG 导出、审卡台和首次启动仍待 U91 交付后验收。

## U88 后台回复横幅与备份导出

- **U88 认领**（RFLinggg / Codex，分支 codex/background-reply-backup，本地 2.9.257 基线 c032fb4）。增加可单独开关的安卓后台回复横幅；查证应用内切页与切到系统桌面时备份导出的阻塞。保留备份格式、原存档、恢复确认与写入核对，分别记录网页、安卓隔离验证和真机待验。
- ~~U88 源码与隔离验证~~：认领 d64ae24，修复 469c7c5。后台回复保存后走安卓系统通知；「顶部横幅」关闭时仍可收静默通知，沿用原总开关与已授权设置。创建本地备份、每日文件备份和另存显示顶部短进度条，切页及返回可继续；采集数据期间暂停发送、重新生成及补录，保留草稿。恢复仍需确认。备份写入用消息任务让步，避免隐藏 WebView 的短定时器节流，沿用 v8 和常用目录临时文件完成后发布。
- 网页：build-stream.cjs、compile-ui.cjs（64 个组件）、check-resources.mjs（208 项资源）及 Git 差异检查通过。test-backup-managed-flow.cjs 覆盖经典、蝶栖和玥玥切页、返回、草稿、暂扣短定时器、成品读回、取消、写满、重试和目录授权；test-backup-transfer.cjs、test-stream-import.cjs、test-cloud-backup.cjs、test-upstream-features.cjs、test-image-settings.cjs、test-reply-notifications.cjs、test-chat-return.cjs 和 test-chat-page-io.cjs 通过。
- 隔离 Android 14 / WebView 113：前台不通知，后台弹出系统横幅，关闭横幅时走静默渠道。第一块写入后按 Home 并断开调试，停在桌面约 5.3 秒即完成发布；26,018,240 字节成品完整读回 36 条测试消息及附加字段。本轮源码未合入主线，未升版、发布 APK 或更新服务器。
- **U88 真机待验证**：报告设备的机型、Android/WebView、备份体积、目标目录及切后台后的表现；在原机检查厂商省电、锁屏和系统横幅设置。页面内卡点是导出弹层拦住导航；短定时器为已修复的后台风险，尚未确认该用户以前停住的具体原因。
## U87 2.9.257 本地双版构建

- **U87 认领**（RFLinggg / Codex，分支 codex/dual-257，基线 0253c73 / 本地 2.9.256 与 U86）。按玲要求合入相邻工作区 be84d0b 的角色卡正文修复，以各自签名的 2.9.256 安装包制作 2.9.257（602）和 2.9.257-S（603）。保留正式版网页更新与私版审卡台，逐件验证签名包。此次只交付本地 APK。

- ~~U87 合入与本地双包~~：认领 610b4d0，构建 2e64364，含 U86 7138ee7 与相邻分支的正文修复 be84d0b（合入 c33fa71）。相邻分支将正文修复编号为 U85，原卡和死神卡的回放证据保留在 cff9144；本分支的 U85 网页更新继续保留。两版均对齐广场直接导入服务，确认会话失效后展开重登并保留搜索；正文样式读取网页根节点的条件，仍限定在本楼。
- 正式版 2.9.257 / 602：10,316,119 字节，SHA-256 a9c67e36ef6d6ced5baaea279fefa1383e64b596c1d32913d7f140e4e79f6c8b。S 版 2.9.257-S / 603：10,668,531 字节，SHA-256 083b614c54f4f19c2118fd059c173cd707c562d0bc3a92f70074cdbbeb9e2ca0。各沿用 256 同版原签名；v1/v2/v3、ZIP 对齐、CRC、清单仅改版本、三份 DEX 不变、208/210 项网页与产物逐项对照通过。每版相对底包变 8 项，两版相互仍为原有 8 项差异。S 保留审卡台，正式版保留网页更新。
- 源码：node scripts/build-stream.cjs、node scripts/compile-ui.cjs、node scripts/check-resources.mjs、更新简报、设置更新入口及 git diff --check 通过。两包提取的网页均通过 test-plaza-card-update.cjs、test-card-css-layers.cjs 和 test-card-css-imports.cjs；S 审卡台打开及收卡的经典/辰月回放通过。对照证据 D:/rpl3/r257/cross-edition.json；本地成品 outputs/RP-local-2.9.257。
- **待真机与发布。** 覆盖安装按约定由玲验收；真实广场账号重登和《红楼梦》旧楼、原著页签在手机上的互动仍待核对。未合入主线，未发 Release，未改服务器。

## U86 角色卡版本更新与广场登录

- **U86 认领**（RFLinggg / Codex，分支 codex/plaza-card-update-session，本地 2.9.256 基线 5ecbfdf）。复现公开搜索能返回、下载并导入却报令牌失效的情况；对照广场现行导入协议，处理过期会话与重登，检查普通下载错误和旧会话迁移。验证后记录，正式发布及真机另列。

- ~~U86 源码与隔离验证~~：认领提交 `c13f4e2`，修复提交 `7138ee7`。匿名和携带失效令牌都可公开搜卡；线上 `/api/user/me` 对无效令牌返回 401「令牌无效或已过期」。版本更新改用广场的直接导入回执和同源文件地址，下载申请与文件读取使用同一会话。确认过期时移除本机失效令牌、展开登录表单，保留搜索结果，重登不自动重发下载。额度、网络、下载文件回执等错误保留有效会话，失败和成功都释放本次原生下载缓存。
- 验证：`node scripts/test-plaza-card-update.cjs` 在经典和蝶栖布局通过；以 256 原网页对照，在令牌被拒后无法展开登录处复现失败。修复后回放重登、单次申请、拒绝外域文件地址、失败与成功清理、导入落库和可选迁移；`node scripts/test-version-migration-ui.cjs` 的覆盖、跳过、写入失败保护全部通过。`node scripts/compile-ui.cjs`、`git diff --check` 通过。
- 网页更新可用性：本地 2.9.256 正式包 / 600 的 208 项网页与构建树 `8de9196` 逐字节一致；发布工具在内存中从该基线生成 5 项允许更新的网页文件，ZIP 校验通过。尚未签发补丁。
- **待线上账号及真机确认。** 使用实际广场账号在手机上重登，确认能直接导入并按选项迁移。未合入主线，未发布 APK 或上线网页补丁。

## U85 网页资源热更新

- **U85 认领**（RFLinggg / Codex，分支 codex/web-resource-updates，2.9.255 / c6564aa）。正式版增加独立的网页资源更新、验签、适配基线、下载后手动生效、启动失败回退；保持 WebView 地址与存档路径，继续通过原有方式安装安卓壳更新。私版 S 与公开网页更新通道隔离。先在隔离环境验证，线上发布另记。

- ~~U85 源码、隔离验证与本地双包~~：实现提交 23515e6，构建提交 8de9196。Android 6 及以上的正式版通过独立网页通道下载适用于该 APK 的累计资源包，签名与文件完整性验证后，可在设置选择「立即生效」。保留原 WebView 地址与数据目录；有回复、备份或未保存的草稿时暂停切换，启动失败时退回上一份可用资源。S 版未接入此通道，保留审卡台和原有更新方式。
- Android 14 隔离模拟器，通过本地源和受限测试壳验证：无补丁、签名被修改、同安装序号但不同 APK、破损 ZIP、草稿保护、下载生效、重启延续、60 秒启动回退、手动恢复与防止重放。跨更新和恢复读取同源 LocalStorage 与 IndexedDB 的合成记录。正式设置页的网页更新按钮已在模拟器确认显示且可用。测试记录 D:/rpl3/web-updates/final/emulator-result.json；发布工具回归 3 项、发布预检 6 项、同步单测 7 项，通过网页构建、资源检查和双布局备份回放。
- 正式 2.9.256 / 600（10,316,119 字节）及 2.9.256-S / 601（10,664,435 字节）沿用原证书，v1/v2/v3、ZIP 对齐、CRC 与三份 DEX 校验通过。正式包 208 项网页与 Git 构建树一致；S 版 210 项网页，经典/玥玥两套审卡台导入回放通过。正式产物无测试地址及调试入口。本地交付 outputs/RP-local-2.9.256。
- **待真机与发布。** 按约定由玲验收覆盖安装；未合入主线、未发 Release、未启用线上网页补丁。回读 GitHub 最新 Release 与稳定 APK 源均为 2.9.255。

## R255 2.9.255 正式发布与稳定更新

- **R255 认领**（RFLinggg / Codex，分支 codex/release-2.9.255，源码基线 f418bf6 / 构建 a0a30ea，远程 main 4727d6b）。发布已验原签名的 2.9.255 / 598，校验 GitHub 正式附件、稳定更新清单和实际下载、旧版更新提示。S 版只保留在本地。

- ~~R255 主线及版本标签~~：构建提交 a0a30ea（含 U82 98f6e5e、U83 417b809 和 U84 修复），发布准备提交 5280c39 已进入主线，标签 v2.9.255 指向 5280c39。相比线上 253，新增按站点保存的安卓原生连接，改进备份保存、预览和分块读取，修复聊天生图提示词被井号等字符截断。
- ~~R255 GitHub 正式发布~~：[v2.9.255](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.255) 已公开并设为最新版。仅上传正式 APK 和单版 SHA-256 文件，两个附件均完整回读并与本地文件逐字节对照；正式 APK 的原证书、v1/v2/v3、ZIP 对齐和 208 项包内网页均核对通过，不含审卡台资源。
- ~~R255 稳定更新~~：通过已授权的 rpctl publish 同步 GitHub 同一份正式包，公网清单返回 2.9.255 / 598、com.rphub.local2、10,299,677 字节及 SHA-256 9fb3e876852282bb09fe2a3ce3a35336e76ab6783fc14f0a8aa4d9cae3e0a1b6。完整下载与 GitHub 附件及原签名成品逐字节相同，服务器定时器保持运行。
- 发布预检 6 项及更新同步单测 7 项通过。python -X utf8 -B D:/rpl3/r255/server-verify/verify-live.py live 读取真实清单并回放实际包内更新控制器：253 / 254 均识别新版且下载参数匹配，255 显示已是最新。
- **R255 待安卓真机覆盖安装。** 按约定由玲实机验收，重点检查旧数据保留、备份目录授权和保存后可预览。

## U84 聊天生图提示词传输与 2.9.255 双包

- **U84 认领**（RFLinggg / Codex，分支 codex/dual-255-backup-image-encoding，基线 cf67946 / 本地 2.9.254 加 U83）。复现聊天生图提示词含井号、加号及其他 URL 保留字符时被截断。覆盖 Jobs、NovelAI、OpenAI 和重生成，保留已有参数与 S 版审卡台。按各自 2.9.254 的底包制作原签名 2.9.255 双包，本轮仅本地交付。

- ~~U84 源码修复与 2.9.255 双包本地交付~~：认领提交 0d752cd，构建源码 a0a30ea，含 U83 417b809。仅在内置聊天生图正则将匹配到的提示词填入查询参数时编码一次，保留原文和同一个 URL 中的模型、画师串、尺寸及参数。Jobs、NovelAI 与 OpenAI 共用修复。
- 对照 2.9.254 签名包提取页，test-image-providers.cjs 稳定复现 source# 后截断。两只 2.9.255 签名包的提取页通过三种协议请求、重新生成、自定义负面词及关键参数回放；test-backup-managed-flow.cjs 经典/玥玥均通过；S 版 test-review-desk-s.cjs 双布局打开、收卡与审卡操作通过。角色卡 CSS、更新简报、资源检查（208/210 项）、发布预检 6 项及更新同步单测 7 项通过。
- 各沿用 254 同版底包原签名。正式版 2.9.255 / 598：10,299,677 字节，SHA-256 9fb3e876852282bb09fe2a3ce3a35336e76ab6783fc14f0a8aa4d9cae3e0a1b6。S 版 2.9.255-S / 599：10,647,993 字节，SHA-256 deb70392f8a9b590dfcc1f98c62096d181052bb065982bf9a0266854b9702880。两包 ZIP 对齐、原签名 v1/v2/v3、CRC、DEX 和逐条目对照通过。
- **待真机**：按既有约定由玲覆盖安装后验收；本轮仅交付 outputs/RP-local-2.9.255，未合并、未发 GitHub Release、未更新服务器。

## U83 备份可靠性、一键保存和分块导出

- **U83 认领**（RFLinggg / Codex，分支 `codex/backup-reliability-phase1`，基线 `16ddda2` / 本地 2.9.254）。对照现版处理截断文件误算“今天已备份”、手动和提醒备份的位置与查找、写入/收尾失败的保护、v8 分组导出的重复读取。保留原存档、备份格式与未知字段。隔离验证，真机覆盖及发布另行记录。

- ~~U83 源码实现及隔离验证~~：代码提交 **`417b809`**。手动和每日确认统一写入常用目录，可另存；安卓写入临时文件，核对大小并完成发布后才出回执。目录内身份、大小和可用的修改时间要匹配，才计入近期成功。写满、取消、权限失效或收尾失败均不顶替旧包；旧桥保留原入口，旧档可浏览。恢复先读清单，确认后才写入。独立图库目录仍需单独复制。
- 性能：对照本地 254，运行 test-backup-grouped-io.cjs（候选及 254 web --baseline）。合成 480 楼、62,253,724 字节的 v8 样本，分块读取 22 → 11 次；固定导出时间后文件摘要一致，编辑并追加与旧档 Blob 附件的对照也一致。新分块在同一事务写入类型标记；未知分块仍走原路径。不把桌面样本读数当成手机端的提速比例。
- 验证：test-backup-managed-flow.cjs 经典/玥玥通过；test-low-storage-reliability.cjs 12 项通过；test-backup-transfer.cjs、test-backup-simple.cjs、test-backup-recovery.cjs、test-stream-import.cjs、test-image-settings.cjs、test-chat-storage.cjs、test-large-memory-storage.cjs 通过。build-stream、compile-ui、JS 语法、diff --check 通过；ECJ/D8 原生编译与 Apktool Smali 组装通过。测试临时目录及 Java 缓存在 D 盘。
- **待真机**：验证系统选目录授权跨重启、低剩余存储时取消或失败后旧包可预览、重新授权后恢复正常。桌面模拟桥不能验证 Android 文件提供方。未合并、未升版、未生成可交付双包、未发布或更新服务器。

- **2.9.255 集成**：U83 已进入本地签名双包，双版均完成包内网页备份回放；系统文件提供方和真机安装仍待设备验收。

---

## U82 API 站点连接与生图设置

- **U82 认领**（RFLinggg / Codex，分支 `codex/api-image-settings`，基线 `4727d6b`）。按已确认预览，为聊天 API 预设增加按站点保存、默认关闭的安卓原生连接选项。整理两套布局的 API 与生图设置。以各自原签名的 2.9.253 为底包，构建 2.9.254（596）和 2.9.254-S（597），核对模型列表、流式聊天、工具续答、取消、默认连接路径和双包差异。

- 源码提交 `98f6e5e`，双包为 `2.9.254 / 596` 和 `2.9.254-S / 597`。安卓原生 HTTPS 默认关闭，按聊天站点保存。聊天、工具续答共用本轮连接配置，保留流式读取、时限和取消。两套设置布局均已移除生图页重复的聊天 API 控件。
- `test-android-api-connection.cjs` 对两份签名包的网页分别验证玥玥和经典布局、切站与重载、工具续答、取消及中断不重发。聊天用模拟接口。`test-chat-timeout-settings.cjs`、`test-api-scheduling.cjs`、`test-image-providers.cjs`、`test-release-notes.cjs`、S 版审卡台回放、资源检查、发布预检 6 项及更新同步单测 7 项通过。双包验签、ZIP 对齐、DEX 校验及包内网页对照通过。
- Android 14 隔离模拟器覆盖安装 253、254 和 254-S。正式版的 Qwen 站点实际模型列表返回 `qwen4-35b-a3b`。覆盖到 S 后地址和开关保留。双包交付 `outputs/RP-local-2.9.254`，供玲测试。真机待验。

## 2.9.253 双版构建与正式发布

- **R253 认领**（RFLinggg / Codex，分支 `codex/release-2.9.253`，主线基线 `750fe24`，含 U81-A `f457a36`）。以各自原签名的 2.9.252 成品为底包，交付正式版（594）与 S 版（595）。正式版发布至 GitHub 并同步稳定更新源；S 版仅本地交付。逐包核对实际资源、原签名、排序回放和更新接口回读。

- 认领 `14232d1`，构建源 `b177223`。原签名 v1/v2/v3、安装序号、ZIP 对齐、CRC 与签名包内网页对照通过；两包均只在上一版基础上更新版本、更新简报及 U81 排序代码。正式版 10,287,301 字节，SHA-256 `1654e30f594bcff6d1be16b041608ef3bdf3f9e4a6507d8fd1d2df233795e815`。
- 正式包与 S 包的提取页均通过网格、叠卡的导入/点开/再导入、重载、更新简报回放；S 审卡台在两套布局通过。网页构建、资源检查、发布预检 6 项和更新同步单测 7 项通过。`python -X utf8 -B D:/rpl3/r253/verify-live.py offline`：2.9.252 双版识别 594，2.9.253 双版显示当前已是最新。双包本地交付，S 版未公开上传。
- `v2.9.253` 指向已验收的 `4fb4794`，已合入主线。[GitHub 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.253) 已公开且为最新版。仅有 APK 与单版 SHA-256 文件，两个附件完整回读、正式 APK 签名和原字节均复核通过。
- **R253 稳定更新源待切换。** 截止交付回读仍为 2.9.252 / 592。已发布的正式附件可供服务器既有定时任务拉取；当前没有可用的直连部署方式，未手改公网清单。待稳定源返回 594 后，用 `verify-live.py live` 验证完整下载和旧包更新提示。
- **R253 待安卓真机覆盖安装。** 按原约定由玲在设备上验收。

## U81 角色卡目录的最近活动排序

- ~~**U81 源码认领**（RFLinggg / Codex，分支 `codex/character-recent-order`，主线基线 `750fe24`）。对照线上 2.9.252 正式包，复现新导入卡排在很久以前打开过的卡后面的现象；核查主动打开、收藏、分页、两种目录布局及重载后的顺序。~~
- 认领 `de9bcfa`，源码 `c21d7d5`。收藏置顶及收藏内排序保持原样；其余卡按最近导入（或新建）与最近游玩中较新的时间排序。旧卡缺少导入时间时保持未知，双方时间相同且均无导入时间时按原目录位置倒序。自动进入新卡不写入游玩时间。
- 线上 2.9.252（592）签名包 SHA-256 为 `13903b7a607be51a74e47fe0a6e2fb3d35a0c6ccc263aecae51c168e417f65aa`。207 项网页资源与 `750fe24` 一致，候选只改 `app.js`。浏览器用同一批合成卡对照真实 JSON 导入：两张收藏置顶时，新卡由第 9 张升到第 3 张，之后打开的旧卡可以排到新卡前。玥玥网格及经典叠卡、切换布局、加载更多、检索、重载和缺少日期的旧卡顺序均已核对。
- `node scripts/test-character-loading.cjs`、`node scripts/test-import-character-switch.cjs`、`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（207 项）和 `git diff --check` 通过。对照回放使用 `node replay.cjs <网页目录> baseline|fixed`，工作记录位于 `D:/rpl3/character-recent-order`。
- ~~**U81-A 追加认领**（RFLinggg / Codex，分支 `codex/character-recent-order`，基线 `d2ff971`）。按玲确认的行为，收藏置顶，每次导入或主动进入普通卡对话只把该卡提到收藏后第一位。对照「导入 C → 打开旧卡 B → 再导入 D」，检查同一时间戳、聊天操作和重载。~~
- 追加认领 `b65ec26`，源码 `f457a36`，目录行为以本次为准。收藏保留原顺序；每次成功导入或主动打开普通卡都只将它提到收藏后，其他卡维持相对顺序。按动作先后写入目录及本机索引，不改导入日期或重写卡体与封面；发送、重试与导入后自动打开不额外提位。
- `node replay-action-order.cjs <网页目录> previous` 对 `d2ff971` 复现：同一时间戳下后导入的 D 仍排在先打开的 B 后。`node replay-action-order.cjs <网页目录> fixed` 在玥玥网格及经典叠卡通过完整操作：C 先上移，再 B、C，最后 D、B、C；重载、时钟回拨后主动重开、收藏顺序、发送与重试、本机镜像索引均通过。回放与日志在 `D:/rpl3/character-recent-order`。
- `node scripts/test-character-storage.cjs`、`node scripts/test-import-character-switch.cjs`、`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（207 项）及 `git diff --check` 通过。
- **U81 待安卓真机验证。** 源码在修复分支。后续安装包用已有卡库复核：导入后回到目录可在收藏下看到新卡，主动打开一张旧卡后顺序更新，重启后顺序保留。

## 2.9.252 更新日志补录、双版重构建与正式发布

- ~~**R252 发布认领**（RFLinggg / Codex，分支 `codex/release-2.9.252`，主线基线 `2c4aa29`，本地双版基线 `4910a95`）。对照发布与维护记录补齐软件内更新简报，更新 2.9.252 发布说明，重打原签名正式版（592）与 S 版（593）。发布正式 APK 与单版校验文件，同步并回读稳定更新源。~~
- 认领 `54831f9`，正式构建源码 `c7dd07b`。补录 45 条有发布或维护记录的旧版更新日志，现有条目按版本倒序排列，并更新 README 下载入口和 2.9.252 的发布说明。
- 正式包 10,287,301 字节，SHA-256 `13903b7a607be51a74e47fe0a6e2fb3d35a0c6ccc263aecae51c168e417f65aa`。S 包 10,631,521 字节，SHA-256 `a99f06253da62389def6c159cab8716d50b3b30c4f0deba4ea9cd5fc9ee742b0`。原签名 v1/v2/v3、安装序号、ZIP 对齐、CRC 和包内网页核对通过。相对先前各自的本地 252，包内仅更新简报资源有变化。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（正式 207 项、S 209 项）、发布预检 6 项、更新同步单测 7 项和 `git diff --check` 通过。从两个签名包提取网页，`test-release-notes.cjs`、`test-image-providers.cjs` 均通过，S 版两套布局审卡台回放通过。双包见 `D:/Codex work/rp-local/outputs/RP-local-2.9.252-补日志`。
- 主线已合入 `c7dd07b`，`v2.9.252` 对应 `11f4ad9`。GitHub 已将 2.9.252 设为最新版。正式 APK 和单版 SHA-256 校验文件均完整回读，正式包与本地签名包逐字节一致。S 版随双包在本地交付。[GitHub 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.252)
- 2026-12-18 北京时间 20:24，公网稳定源切换为 **2.9.252 / 592**，包名、10,287,301 字节和 SHA-256 与正式附件一致。稳定源的 APK 已完整下载，与 GitHub 附件及原签名正式包逐字节相同。
- 在 `D:/rpl3/r252` 运行 `python -X utf8 -B verify-live.py live` 通过。包内更新控制器读取公网清单后，2.9.251 双版可发现新版并给出正确的下载参数，2.9.252 双版显示已是最新。
- **R252 待安卓真机覆盖安装。** 检查原有存档、更新简报和生图设置，S 版再核对审卡台。

## U80 2.9.252 本地双版构建

- ~~**U80 本地构建认领**（RFLinggg / Codex，分支 `codex/dual-252`，基线 `ed02c8a`，U79 `077fe52`）。以各自原签名的 2.9.251 和 2.9.251-S 为底包，构建 2.9.252（592）及 2.9.252-S（593）。核对两包签名、包内生图接口及 S 审卡台，交付本地安装包。~~
- 认领 `1b23c69`，公开构建源 `97a6a37`。2.9.252（592）10,283,205 字节，SHA-256 `6b22245538fd8ee59a47e076a9ff73a8425605fcfd49f002a18be2f56a6ea9e0`。2.9.252-S（593）10,631,521 字节，SHA-256 `4c307f5fc3009093cd990065f1e37951e42ba10f534b8ae0f0ff31744e33e1b8`。
- 两包使用原签名 v1/v2/v3 和包名 `com.rphub.local2`。ZIP 对齐、CRC、两份 DEX、安装序号和包内网页逐字节核对通过。相对各自 251 底包，包内有效载荷变动为清单、网页版本、公告和 4 个生图相关脚本，共 7 项。两版之间的 8 项差异均对应版本及 S 审卡台。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、资源检查（正式 207 项、S 209 项）、`git diff --check`、发布预检（6 项）与更新同步单测（7 项）通过。两份签名包提取页均通过生图接口和图片管理回放，S 版审卡台在经典与玥玥布局通过。交付 `D:/Codex work/rp-local/outputs/RP-local-2.9.252`。
- **U80 待真机覆盖安装。** 交付状态为本地双包。主线合并和发布待后续授权。

## U79 生图接口仅发送自定义负面词

- **U79 认领**（RFLinggg / Codex，分支 `codex/image-custom-negative`，基线 `2c4aa29`）。在生图接口设置增加「仅发送自定义负面词」。验证新图、单图重生成、切换接口及旧配置的请求行为。
- 认领 `312accb`，源码与回归 `077fe52`。开关按接口保存，新旧配置默认关闭。原站任务及支持负面词的 NovelAI 兼容请求，开启后读取「生图风格」中当前选中的自定义负面词，留空时发送空字符串。使用精简请求的 NovelAI 模型沿用站点的负面词默认值。
- `node scripts/compile-ui.cjs`（64 个组件）、`node scripts/test-image-providers.cjs`、`node scripts/test-gallery-management.cjs`、`node scripts/check-resources.mjs`（207 项资源）及 `git diff --check` 通过。模拟接口覆盖默认关闭、新图及单图重生成、空值、切站、网页重载和备份。
- `node scripts/test-image-history.cjs` 在第 89 行等待新图超时，`node scripts/test-settings-resources.cjs` 在第 263 行匹配到两个 `<details>`，两项均在基线 `2c4aa29` 复现。已纳入 U80 的 2.9.252 双包。主线合并与 Android 真机验证待办。

## 2.9.251 正式发布与软件内更新

- ~~**R251 发布认领**（RFLinggg / Codex，分支 `codex/release-2.9.251`，主线基线 `9b549c4`，正式构建源 `189ab1b`）。使用 U78 已验收的 2.9.251 正式包（590），核对主线和标签、GitHub 正式附件、稳定更新源和旧版检查更新。仅公开正式 APK 及其单版 SHA-256 校验文件。~~
- 认领 `36bfa88`，构建源 `189ab1b`。主线包含标签 `v2.9.251` 对应的 `a31ad14`，与构建源的网页、Android 外壳及原生代码一致。`python -X utf8 -B scripts/check-release.py 2.9.251 --latest v2.9.248` 通过。正式包 10,283,205 字节，SHA-256 `5884b2660dbd335fad386369612a9dc167fed1d9ccd81229c497640396bdcc8c`，207 项网页与标签源码逐字节一致。
- [GitHub 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.251) 已公开为最新版，只有正式 APK 和单版 SHA-256 文件。草稿和公开下载均完整回读，原签名 v1/v2/v3 与对齐复核通过。公开附件解出的网页通过 `test-gallery-management.cjs` 和 `test-role-card-workshops.cjs`，U78 的发送和编辑回归见本地包验收。
- 更新服务找到 251 后从 GitHub 拉取 APK 超时且重试较慢。通过已有授权上传已从 GitHub 公开回读并验签的同一份正式包，`rpctl publish` 核对 GitHub 最新发布、长度、SHA-256 和包名后切换。`rpctl sync` 复核已镜像，服务退出 0，定时器 active/waiting。
- 公网稳定清单为 **2.9.251 / 590**，服务器 APK 完整下载与 GitHub 附件和本地签名包逐字节相同；签名与对齐通过。实际 APK 中的更新控制器读取公网清单，584、586、588 均能发现 590 并向模拟下载桥提交同一份版本、URL、大小和 SHA-256；590、591 显示已是最新。未进行 Android 覆盖安装。
- **R251 待真机验证。** 覆盖安装由玲确认，检查已有存档、贴底发送、历史楼编辑及系统键盘。

## U78 2.9.251 本地双版构建

- ~~**U78 本地构建认领**（RFLinggg / Codex，分支 `codex/dual-251`，基线 `9d42c3a`）。纳入 U76 和 U77 的发送与编辑定位修复，各以原签名的 2.9.250 APK 为底包，构建 2.9.251（590）和 2.9.251-S（591）并复验包内网页。仅交付本地包，S 保留审卡台。~~
- 认领 `aaedd93`，公开构建源 `189ab1b`。2.9.251（590）10,283,205 字节，SHA-256 `5884b2660dbd335fad386369612a9dc167fed1d9ccd81229c497640396bdcc8c`；2.9.251-S（591）10,627,425 字节，SHA-256 `b9e1e84742211cfd4b00b11fbd2b46145f5a595645c1ba7039d1e9209ccb0b5a`。包名 `com.rphub.local2`，原签名 v1/v2/v3、ZIP 对齐、CRC、两份 DEX、包内资源逐字节核对通过。相对各自 250 仅变 4 项（清单、网页版本、公告、聊天代码）；两版之间 8 项差异均为版本及审卡台。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（正式 207 项、S 209 项）、`git diff --check` 和发布预检（6 项）、更新同步单测（7 项）通过。对签名包提取网页的 8 组长楼编辑、4 组发送、3 组长面板与晚排版、4 组远楼保存和取消、S 两套布局审卡台导入与意见操作均通过。交付 `D:/Codex work/rp-local/outputs/RP-local-2.9.251`。
- **U78 待真机覆盖安装。** 由玲验证系统键盘、旧存档、发送和编辑楼层；S 另查审卡台。正式包发布见 R251，S 仍为本地包。

## U77 编辑聊天楼层时的视口

- **U77 认领**（RFLinggg / Codex，分支 `codex/chat-edit-jump`，基线 `78247a6`，含 U76）。以线上 2.9.248 签名包为对照，修复点长消息的编辑后目标楼离屏、键盘打开后操作区不可见，以及编辑中误退远楼窗口导致无法保存或取消。
- 认领 `0eac49f`，源码 `0bc782c`。签名 248 与 U76 的 10 组对照几何一致。经典和蝶栖的第 90 楼长正文换成编辑框后，可见楼从 90–91 跳到 92–96；模拟键盘后编辑框仍约 591px。在 330 条历史里，从定位或搜索进入旧楼，旧返回路径能把编辑框移出显示范围。
- 进入编辑时保持同一楼，按聊天可用空间缩放编辑框；移除旧的 360ms 延迟滚动。刚打开、用户还未互动时用浏览器最新的可见状态处理迟到的排版，开始操作后停止。懒面板回收时优先保住完整可见的编辑区。保留原保存与取消逻辑；远楼和搜索编辑须先保存或取消才能退出。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、资源检查（207 项）、`git diff --check`、历史楼编辑及返回导航通过。包含三皮肤纯文本与模拟键盘（余量最小 304px）、6 组富文本与晚布局、4 组旧窗保存/取消回放。相同改动在签名 248 的提取测试页复验长楼和键盘；历史内容和输入栏草稿逐项核对。上一轮发送的贴底跟随和回复中主动回翻也复验通过。
- **U77 待真机验证。** 由实际设备确认原场景、系统键盘和常用卡片。源码随 U78 纳入 2.9.251 双包，正式发布和软件内更新状态见 R251。

## U76 发送新消息后的聊天位置

- **U76 认领**（RFLinggg / Codex，分支 `codex/chat-send-jump`，基线 `8bca03a` / 2.9.250）。对照签名 249 和 250，核对发送时视口、楼层显示和聊天落库。优先修复贴近尾部发送后新消息滚出屏幕，并保留主动回翻。
- 认领 `b443bfd`，源码 `e1afb3d`。反馈所指为线上版本，公网更新清单与 GitHub Release 都是 2.9.248（584）；本地 248 APK 与更新清单的大小、SHA-256 一致。用该签名包的实际网页复现：贴底发送的对话末尾距底 0 → 712px，旧楼、新用户楼及回复均保存；离屏面板回收则能把可见楼从 18–20 拉回 14–16。249 和 250 对照均存在相关行为。
- 发送前按真实距底判定，从聊天尾部发送时跟随本轮；触碰、滚动或离开会话会停止跟随。回收面板时按可见楼层保住位置，补偿只用于同一视图、范围与会话，滚动位置改变后不再应用。远楼局部窗口发送和切换分支期间发送是独立路径，现场未提供这些操作。
- `node --check web/assets/js/app.js`、`node scripts/check-resources.mjs`（207 项）、`git diff --check`、`test-chat-return.cjs`、`test-chat-page-io.cjs`、`test-reply-notifications.cjs` 通过。候选 Edge 离线触屏回放 12 组，包括三套皮肤、流式、Enter、模拟键盘收起、回复中主动回翻及存档逐条比对。另把同一补丁应用到 248 签名包提取页：贴底、距底 100px、模拟原生键盘收起均在回复完成后回到距底 0px；主动回翻停在 92–96 楼，懒面板回收后保留 18–20 楼。
- **U76 待现场验证。** 尚无反馈者角色卡、录屏及安卓真机结果。源码随 U78 纳入 2.9.251 双包，正式发布和软件内更新状态见 R251。

## U75 2.9.250 本地双版构建

- ~~**U75 本地构建认领**（RFLinggg / Codex，分支 `codex/dual-250`，基线 `546f8a1`）。纳入 U74 已验证的菜单与设置动效调整，使用各自的 2.9.249 签名包构建 2.9.250（588）与 2.9.250-S（589），核对包内资源和版本差异，双包本地交付。~~
- 认领 `4b64b82`，公开构建源 `4fbef095`。2.9.250（588）10,279,109 字节，SHA-256 `e6dffbf946aff33528ddc589e14a46bd5e9faa77e9824a85b36058d7df60b797`；2.9.250-S（589）10,627,425 字节，SHA-256 `0a46b8a226cd8558223f7b36e629a552054a0f73d58ec0f28ef2dd55f1e684e7`。两包 `com.rphub.local2`，签名 v1/v2/v3 与上版一致，CRC、对齐、原有 DEX、清单和包内网页逐字节核对通过。各版相对 249 仅变化 7 项，双版彼此 8 项差异仍只涉及版本与审卡台。
- `node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（正式 207 项、S 209 项）、`git diff --check`、发布预检（6 项）及更新同步单测（7 项）通过。对两份签名包提取的网页，`test-nav-settings.cjs` 共通过 12 组菜单和设置回放；`test-review-desk-s.cjs` 通过经典和玥玥的审卡入口、PNG 导入、清空及意见复制。交付 `D:/Codex work/rp-local/outputs/RP-local-2.9.250`。
- **U75 待真机覆盖安装。** 由玲验证原有存档、菜单和设置切换，S 版另查审卡台。本次仅交付本地包，主线、标签、GitHub Release 与更新源均未推进。

## U74 菜单和设置切换性能

- **U74 认领**（RFLinggg / Codex，分支 `codex/navigation-settings-perf`，基线 `8893237` / 2.9.249）。核对经典、蝶栖与现代菜单，验证打开设置和切换分区的耗时，定位可减少的绘制和控件创建工作。以签名正式包资源作为比较基线。
- 认领 `ee8f2fc`，源码 `721bdf6`。经典、蝶栖叠卡模式的导航抽屉保留预挂载和实色底，从 21 个菜单子项级联改为一次 140 ms 的面板位移。设置页取消重复的 560 ms 动画，保留 160–180 ms 的路由动效。
- 曾试验把 API 与生图控件按分区挂载。玥玥依次首开 API、首开生图时，等待从前者转移至后者；断言聊天已渲染后对照，首开生图就绪帧约 179 → 403 ms。已恢复原模板与分区逻辑。
- `node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（207 个文件、0 错误）、`git diff --check`、`node scripts/test-back-navigation.cjs` 和 `node scripts/test-role-card-workshops.cjs` 均通过。Edge 触屏对照复验菜单坐标与关闭、三套皮肤两种动效偏好、设置值回读以及经典和蝶栖的「全部设置」。
- 签名包与最终源码的 Edge 触控对照使用 390×844、4 倍 CPU 降速、96 条聊天并确认已渲染 20 楼。两版各 48 次点按进入目标页面。重复打开设置时，520 ms 观察窗口内布局次数中位数：经典 61 → 21、蝶栖 73 → 21。到目标状态的首个帧回调未显示稳定改善。撤回分区挂载后，玥玥首开生图回到约 200 ms，接近签名包的约 179 ms。
- **U74 待真机验证。** 本地 2.9.250 双包均已纳入。按原反馈场景检查冷启动后首次点菜单、同一聊天内反复进出设置和切换分区。

## U73 2.9.249 本地双版构建

- ~~**U73 本地构建认领**（RFLinggg / Codex，分支 `codex/dual-249`，基线 `0270c28`）。集成 U71 图片管理与 U72 角色卡工坊，构建原签名 2.9.249 / 586、2.9.249-S / 587，核对包内回放和审卡台差异。双包本地交付。~~
- 认领 `b90393d`，公开构建源码 `ce007bf`。两包沿用各自原 248 底包，S 重新编译审卡布局的网页资源。正式包 10,279,109 字节，SHA-256 `09b9b4a9d89a59e591dca48e79882d5c277b17e5d2b5d345ebc5f027ea070ff6`。S 包 10,627,425 字节，SHA-256 `b548999290b71c804dd093a106c5f6ae8b9add940ce3a443daba7e03322343cf`。两包 `com.rphub.local2`、原证书 v1/v2/v3、CRC、对齐和两份 DEX 核对通过，清单仅改版本，包内网页逐字节比对通过。排除签名后两版共 8 项差异，均对应版本和审卡台。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（正式 207 项、S 209 项）和 `git diff --check` 通过。`python -B -m unittest discover -s scripts -p test_release_preflight.py` 和 `python -B -m unittest discover -s scripts/update-server -p test_sync.py` 分别通过 6 项、7 项。正式和 S 的签名包分别抽取资源执行 `test-gallery-management.cjs`、`test-role-card-workshops.cjs` 通过；正式版追加图库采集和后台通知回归，S 版经典和玥玥布局通过审卡入口、PNG 导入、意见复制和清空。双包和摘要交付目录 `D:/Codex work/rp-local/outputs/RP-local-2.9.249`。
- **U73 待实体机验证。** 由玲按当前版本覆盖安装，检查原有存档、图片管理和两个工坊入口，S 版另检查审卡台。本次本地交付，主线、标签、GitHub Release 与更新源未推进。

## 2.9.248 正式发布与软件内更新

- ~~**R248 发布认领**（RFLinggg / Codex，分支 `codex/release-2.9.248`，基线 `95851b9`）。集成 U69 安卓后台回复提醒与 U70 角色卡正文样式修复。构建 2.9.248（584），核对原签名、包内回放、Git 主线与标签、GitHub 正式附件、更新服务器及软件内更新。公开附件仅含正式 APK 和校验文件。~~
- 认领 `45eb63c`，主线合入 U69 `e22341a` 和 U70 `880df15`，构建源码 `31754b4`。开启「后台回复提醒」后，切到后台的聊天在回复生成并保存成功时发出通知。正文样式可以加载服务器允许读取的外链 CSS，规则按楼层隔离。
- `node scripts/compile-ui.cjs`（62 个组件）、`node scripts/check-resources.mjs`（206 项）、`git diff --check`、`node scripts/test-api-scheduling.cjs` 均通过。原证书 v1/v2/v3、包名、版本、对齐、CRC、两份 DEX 和包内网页逐字节核对通过。对签名包解出的网页执行 `node scripts/test-reply-notifications.cjs`、`node scripts/test-card-css-imports.cjs` 和 `node scripts/test-card-css-layers.cjs`，并用原卡样式快照回放三套皮肤，均通过。
- `python -B -m unittest discover` 的 `-s scripts -p test_release_preflight.py`（6 项）与 `-s scripts/update-server -p test_sync.py`（7 项）均通过。`python -X utf8 -B scripts/check-release.py 2.9.248 --latest v2.9.247` 通过。`main` 包含标签 `v2.9.248` 对应的 `84645c7`。[GitHub 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.248) 仅含正式 APK 和 SHA256SUMS，两个附件均完整回读。
- 软件内更新在北京时间 20:23:10 切换至 2.9.248 / 584。服务器拉取较慢，使用 `rpctl publish` 校验已从 GitHub 回读的同一份正式包并切换，随后 `rpctl sync` 成功且定时器正常。公网清单、完整下载与 GitHub 和本地一致，10,328,168 字节，SHA-256 `38de8ed4a177957a31afb8ef65e2cb66103bef8ea239190f9d432265bfab5510`。用实际 APK 中的更新控制器访问公网清单，582 和 583 能发现 584，模拟下载桥参数正确，584 和 585 显示已是最新。
- **R248 待真机验证。** 由玲覆盖安装后检查旧存档、锁屏通知及原聊天的正文与面板。

## U71 图片管理入口整合与图库稳定性

- **U71 认领**（RFLinggg / Codex，分支 `codex/gallery-management`，基线 `9b549c4` / 2.9.248）。将底部独立「画廊」与高级菜单「图片管理」整合为同一页面，以「角色相册 / 聊天图片历史」标签切换；在线入口「生图台」保持独立。同步修复大图库读取、对象 URL 回收、全选范围、批量删除失败保留、加载状态和选择入口。
- 认领 `465e3d8`，源码与回归 `70eca91`。现代和经典布局共用图片管理页，返回依次处理预览、多选、相簿和来处页面。角色相册每批读取 48 张，浏览器通过游标继续读取现有图片库。聊天历史先读取目录，再按批读取缩略图，支持角色与来源筛选，加载失败可重试。两页均有明确的选择入口和选择范围，移除失败项保留选中。聊天历史移除只记录图库状态，原聊天与图片来源保留，再次采集会跳过已移除项。保存文案以提交给系统相册或开始下载为准。
- `node scripts/compile-ui.cjs`（63 个组件）、`node scripts/check-resources.mjs`（206 个资源，0 项错误）、`git -c core.whitespace=cr-at-eol diff --cached --check` 均通过。Edge 执行 `test-gallery-management.cjs`、`test-gallery-materials.cjs`、`test-gallery-capture.cjs`、`test-back-navigation.cjs` 和 `test-ui-boundaries.cjs`；`test-backup-recovery.cjs long-press delete-failure` 两项均通过。100 张聊天图片样本首批读取并显示 48 张，继续加载后保留已有缩略图地址，离开标签后释放。已有 `test-shell.cjs` 的「生图设置」标题断言在候选与原版 `9b549c4` 同样失败。
- **U71 待真机验证。** 检查 Android 系统返回、原有相册和聊天图片回读、保存到系统相册。当前为开发分支源码，未构建 APK 或进入正式发布流程。

## U72 角色卡工坊选择与公益模型限制

- **U72 认领**（RFLinggg / Codex，分支 `codex/role-card-workshops`，基线 `4015803`）。恢复原版角色卡工坊，统一入口弹窗左侧为原版工坊、右侧为紫临工坊。紫临工坊识别并阻止 `api.sta1n.site` 标注仅限 RP-Hub 的公益模型，验证两套布局、返回顺序、请求拦截和付费模型。
- 认领 `862a94a`，源码及回归 `a8a05fb`。在线入口、空角色目录与「添加角色卡 → 生成角色卡」统一打开选择框。原版工坊从自己的嵌入页面接收主界面配置，紫临使用独立配置。紫临在模型列表与请求处识别 `api.sta1n.site`、`sta1n.ai` 上带「[公益]」前缀的模型，保留旧配置并拦截选用和调用。当前公开的「公益/免费」组只有 `[公益]Gemini`，标为仅限 RP-Hub 使用；目录无跨域读权限，新增无标记的模型需要更新规则，站外客户端由站方控制。[站点公开模型目录](https://api.sta1n.site/api/pricing)
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（64 个组件）、`node scripts/check-resources.mjs`（207 个文件、0 错误）和 `git diff --check` 通过。Edge 通过 `test-role-card-workshops.cjs`、`test-independent-image-count.cjs`、`test-ui-boundaries.cjs`、`test-back-navigation.cjs` 和 `test-gallery-management.cjs`。现代 360px、经典 1280px 验证左右布局。模拟两站及第三方 API，模型列表与选择入口拒绝公益模型，请求在网络发送前拦截，付费与其他站点试验请求通过。
- **U72 待设备验证。** 检查 Android 点击在线入口、系统返回和紫临的公益模型提示。目前交付开发分支源码，未打包。

## U69 安卓后台回复提醒

- ~~**U69 源码与试装包**（RFLinggg / Codex，分支 `codex/reply-notification`，基线 `95851b9` / 2.9.247 正式版）。实现安卓聊天后台回复完成提醒，默认关闭。~~
- 认领 `7190a46`，源码 `e22341a`。在「聊天界面」主动开启；通知权限按设备保存。按 Home 切后台，整条回复生成并保存成功才发「回复已生成」，不带角色名或正文。点通知返回聊天。前台、取消、失败、仅思考和写入失败不提醒；修整后台等待画面帧的发送和增强记忆召回路径。
- `node scripts/compile-ui.cjs` 编译 62 个组件、`node scripts/check-resources.mjs` 206 项通过。`node scripts/test-reply-notifications.cjs` 在源码与两个签名包抽出的网页上通过，含缺失通知桥、异常、流式与工具续写、取消、站点与网络错误、保存失败和落盘时序。API 调度、记忆及五组设置入口回放通过。`git diff --check` 通过。
- ECJ、D8、Apktool、v1/v2/v3 原签名、对齐、CRC、DEX 校验和包内网页逐字节检查通过。正式 2.9.247 / 582 与 S / 583 均为本地试装；正式包 10,324,072 字节，SHA-256 `aa0264acb2fba756f9e9894665a60f769349b64504594878192fafa1231d8eee`。试装包未发 Release、未改更新源，S 保留审卡台并仅留本地。
- Android 14 / WebView 113 真系统通知使用专用 QA 包实测，运行代码与正式试装包的 DEX、网页资源逐字节一致。默认关闭、拒绝权限、重新授权、前台静默、后台流式保存完成才通知、点回原聊天并消除通知、关开关回放均通过。
- **U69 待真机：** 由用户用同版试装包覆盖，检查存档和设置、锁屏与厂商后台策略下的通知。根据用户安排停止额外的模拟器覆盖验证，不计为已验收。

## U70 角色卡外链样式兼容

- ~~**U70 认领**（RFLinggg / Codex，分支 `codex/card-style-compat`，基线 `95851b9` / 2.9.247 正式版）。对照 RP-Hub 原版和本地版正则、HTML、CSS 三段。复现角色卡正文的外链样式丢失，让可读外链样式沿用逐条消息的 CSS 隔离；验证同一规则顺序、既有 @layer、正文与交互保留，以及失败和长聊天场景。~~
- 源码修复 `880df15`。比对 [RP-Hub 原版](https://github.com/STA1N156/RP-Hub/tree/9124647ff45842e55c95048d34433ec54485e6da)，确认正则执行逻辑一致。247 把正文样式送进构造型样式表解析时丢弃了 `@import`。修复后内联及外链共用消息样式隔离；外链去重、限时、限量，失败保留正文、内联样式与已声明的层顺序。样式返回时只更新该消息的样式节点。
- `node scripts/test-card-css-imports.cjs`、`node scripts/test-card-css-layers.cjs`、`node scripts/test-text-cache-budget.cjs`、`node scripts/test-high-floor-perf.cjs` 通过。原卡在经典、蝶栖、玥玥经典用实际两份样式快照离线回放：各导入 24 条正则、只请求两份样式，正文纸底及对白恢复，挂载样式前后开场 iframe 和消息外节点保持。网页构建、资源检查和 `git diff --check` 通过。
- `node scripts/test-history-message-editor.cjs` 通过。源码留在认领分支，尚未合并主线、构建或发布 APK。
- **U70 待真机验证。** 使用包含修复的版本，在报告者原聊天中查看正文、面板、下拉查看旧楼和切回会话。

## 2.9.247 正式发布与软件内更新

- **R247 发布认领**（RFLinggg / Codex，`codex/release-2.9.247`）。从 `bf6a8dc` 准备正式版 2.9.247（582），沿用 `13945ac` 构建并已验收的蝶栖界面修订包。核对原签名、提交、公开下载和软件内更新；公开附件仅正式版和该包的摘要。
- **R247 待设备验证。** 实体机覆盖更新后检查旧存档、角色卡样式、迁移和备份。

## D247 蝶栖木刻墨蝶皮肤

- ~~**D247 认领**（RFLinggg / Codex，分支 `codex/dieqi-247`，基线 `c3f0fe5` / 2.9.247）。将已选定的木刻墨蝶稿接入经典布局，松烟原拓、朱砂残拓和青灰素拓作为同一皮肤的可选配色，默认松烟黑。适配外观设置图标、启动加载页和日夜模式，保存配色并验证切换与重启。本轮交付本地原签名 247 皮肤包。~~
- 认领 `5338e07`，皮肤实装 `d76e8cc`，导航选中项对比度 `6d0323e`。从设置的「对话与外观」进入「外观与皮肤」，一张蝶栖卡下切换三色。首次启用用松烟原拓，所选配色用于日夜模式并在重开后回读。加入线刻设置图标及「正在展卷」启动画面。
- `node scripts/compile-ui.cjs` 编译 61 个组件，`node scripts/check-resources.mjs` 正式版 206 项、S 版 208 项资源通过，`git diff --check` 通过。使用 `D:/rpl3/dieqi247/final` 的 `python -B build-both.py` 与 `python -B verify-apks.py` 验证两包沿用 `com.rphub.local2`、原证书与 v1/v2/v3 签名。对齐、CRC、版本、网页资源逐字节核对通过。相对各自原 247 仅 12 个网页项发生变化，Android 清单和两个 DEX 逐字节一致。
- 从最终签名 APK 解包运行 `validation/theme.cjs`，两版各 26 张截图。覆盖 390×844、1100×380、1440×930 的角色卡、聊天、导航、设置和启动画面。三色日夜、无效配色回退、重载与经典主题色回读均通过。测试消息文字和导航选中项最低计算对比度 5.28∶1。既有皮肤切换回归也通过，运行时将测试副本的图像开关定位限定为「固定已生成的图片」。
- Android 14 / WebView 113.0.5672.136 的独立模拟器先后验证原正式版 582 → 蝶栖正式版 582、原 S 版 583 → 蝶栖 S 版 583 的 `adb install -r`。两路首次安装时间和数据目录延续，覆盖前的测试称呼可回读。正式版朱砂残拓、S 版青灰素拓在强制停止后重开均保持选中。交付目录 `D:/Codex work/交付/RP-local-2.9.247-蝶栖双版` 内双包摘要已回读核对。
- **D247 实体机验收待完成。** 从当前正式版或 S 版覆盖安装同版蝶栖包，确认现有存档、聊天封面背景与重开后的配色。此次为本地安装包交付。


## D247-B 蝶栖聊天与经典页顶栏

- ~~**D247-B 认领**（RFLinggg / Codex，分支 `codex/dieqi-247`，基线 2.9.247 蝶栖双版）。恢复蝶栖聊天顶栏透明，输入栏贴底，导航改用 RP Local 主标题并保留原署名。检查蝶栖与经典皮肤的记忆系统及同类页面顶部间距，验证后本地原签名交付。~~
- 认领 `1ebe584`，源码修订 `13945ac`。蝶栖聊天顶栏沿用经典透明渐变，消息区在贴底输入栏上方滚动。导航使用 RP Local 大标题，保留蝶印、Based on RP-Hub 和红花玲署名。经检查的经典管理页预留设备安全区，返回栏在页面滚动时保持贴顶。
- `node scripts/compile-ui.cjs` 编译 61 个组件，`node scripts/check-resources.mjs` 正式版 206 项、S 版 208 项通过，`git diff --check` 通过。在 `D:/rpl3/dieqi247/revision2` 执行 `python -B build-both.py` 和 `python -B verify-apks.py`，两包包名、安装序号、原证书、v1/v2/v3 签名、对齐与 CRC 都通过。对比上一版蝶栖成品，每包有 5 个网页文件更改，Android 清单与两个 DEX 逐字节一致。
- 分别从两个签名包解出 `assets/local-site`，运行 `node validation/layout.cjs <解包目录> <结果目录> <版本>` 与 `node validation/theme.cjs <解包目录> <结果目录> <版本>`。每版 9 组输入栏、32 组页头和 4 组导航检查通过，含 320px 窄屏、横屏、键盘缩高、展开记忆设置后滚动及返回聊天。三色切换、重开回读和启动页通过。
- 独立 Android 14 / WebView 113.0.5672.136 模拟器以 `adb install -r` 分别完成上一份蝶栖 582 → 修订 582、上一份蝶栖 583 → 修订 583。首次安装时间与数据目录延续，覆盖前的测试称呼与角色卡可读。经典皮肤（正式版）和蝶栖（S 版）各实测输入法弹出、收起及草稿保留。S 版蝶栖的记忆设置实际滚动后，返回栏位置一致，「返回聊天」有效。初次安装上一份 582 的模拟器上曾触发 Vue 挂载超时，重启后可继续测试。
- 本地交付目录 `D:/Codex work/交付/RP-local-2.9.247-蝶栖双版-界面修订`。两包 SHA-256、预览与验证记录已回读。
- **D247-B 实体机验收待完成。** 用原有正式版或 S 版覆盖安装对应 APK，确认设备安全区、输入法和已有存档。

## 2.9.247 本地双版构建

- ~~**U68 本地构建认领**（RFLinggg / Codex，分支 `codex/dual-247`，基线 `70bc9f7`）。在 2.9.246 双版基础上集成聊天 CSS 层兼容、卡片版本迁移 UI 变量与变更记录修复，以及可选的重新生图后删除图库旧图。构建原签名 2.9.247 / 582 与 2.9.247-S / 583，逐包核对兼容和回归。本次为本地交付。~~
- 认领 `f7edf4b`，样式 `76f5d59`，迁移与图库 `e97c713`，版本 `f7aa780`。保留消息内 CSS 层并限制其影响范围，恢复死神卡正文和状态栏。迁移按已搬运分支保存角色及全局模板的 UI 变量和变更记录。默认关闭图库旧图清理，开启后仅在新图和聊天成功保存时清理已替换的旧图。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（61 组件）、`node scripts/check-resources.mjs` 和 `git diff --check` 通过。`python -B -m unittest discover` 分别运行 `-s scripts -p test_release_preflight.py` 与 `-s scripts/update-server -p test_sync.py`，6 项、7 项通过。
- 本机 `D:/rpl3/u68` 运行 `python -B build-both.py`、`python -B verify-apks.py`、`python -B replay/replay.py <正式包> <私用包>` 和 `python -B deliver.py` 通过。两包沿用 `com.rphub.local2` 原签名，v1/v2/v3、对齐、CRC、网页资产 202/204 项逐字节核对。相对各自 246 仅版本清单及 9 个网页文件有变化，两个 DEX 完全一致。排除签名后，两版 8 项差异仅涉及版本和审卡。正式包 8,836,849 字节，SHA-256 `23f38c4783e5746e70413bf28acfcbd50b49bdb21f160e6fcea6cecfcf700336`。双包、摘要、说明与验证记录已回读。
- 签名包抽出的页面在 Edge 进行 23 组回放全部通过。两版分别验证 UI 迁移覆盖、跳过、变量写入失败保留源卡，以及关闭或开启图库清理、切卡和写入失败。原始死神卡另在两版的经典、辰月布局复验，80 条已启用，正文和状态栏完整，实际点击弹出面板。安卓模拟器 Android 14 / WebView 113.0.5672.136 使用原签名成品按 246 → 247 → 247-S 覆盖安装，安装时间、数据目录延续，三版角色页均可打开。246 第一次打开触发启动诊断，单独重启后通过。
- **U68 待实体机验证：** 从原有正式版或 S 版覆盖安装对应 APK，读回旧存档、迁移分支 UI 变量与变更记录，并确认原生图库清理及重启结果。主线、标签、正式发布和更新源仍未推进。

## 2.9.246 本地双版构建

- ~~**U67 本地构建认领：RFLinggg（Codex），分支 `codex/dual-246`，基线 `bec3cbb`（含 U66 `b58f254`）。** 构建原签名 2.9.246 / 580、2.9.246-S / 581。核对版本、证书、双版差异、原生存储接口和成品回放。双包本地交付，S 版仅供本地使用。~~
- 认领 `decffb5`，版本提交 `2d7041b`。沿用 245 功能和 v8 备份结构，两版均含 U66 的附件分块读写、按实际文件检查空间、失败前后采样和进度保护。未合并主线、未打标签、未上传安装包、未更新服务器。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（61 组件）、`node scripts/check-resources.mjs`、`git diff --check` 通过。`python -B -m unittest discover` 分别指定 `-s scripts -p test_release_preflight.py` 和 `-s scripts/update-server -p test_sync.py`，6 项与 7 项通过。
- 独立目录运行 `python build-both.py`、`python verify/verify-apks.py` 和 `python replay/replay.py <正式包> <本地私用包>`。两包同为 com.rphub.local2，原证书、v1/v2/v3、4 字节对齐、ZIP CRC、包内版本与网页 202/204 项逐字节核对通过。相对各自 245 仅版本、两个 DEX 和 U66 相关资源共 10 项变更。两版间排除签名后共 8 项版本和审卡差异。DEX 回读确认新增存储接口和写失败清理前采样。
- 最终安装包解出的页面在 Edge 以合成数据和模拟接口回放 17/17 通过。每版各 12 个低存储场景，两种编解码路径下 8 MiB 附件与 4 MiB 扩展字段恢复、重新加载后回读一致。另验聊天分页、保存时跳楼、旧楼编辑、记忆、卡体、合并保存、缓存限额及两种布局的下载和审卡入口。正式版 8,832,753 字节，SHA256 `3b7ec320cc8b493b9f7f2aee053553964352404c4b7dfcd42bab275839a2bd15`。交付目录双包哈希均已回读。
- **U67 待真机验证：** 从上一版分别覆盖安装，检查原存档、低剩余空间备份与恢复、目录授权及应用重启后的数据。

## 2026-12-16 第四批：正式版存储稳定性

- ~~**U66 源码认领：RFLinggg（Codex），分支 `codex/storage-stability-phase2`，基线 `955ead5`（2.9.245 正式版源码，含主线 `2f821b0`）。** 优化大档备份与恢复的内存占用，细化实际保存目标的空间判断、失败前后采样和读写进度，验证失败保护及重试。沿用 IndexedDB、v8 备份和未知扩展字段。~~
- 认领 `44a0c3b`，源码 `b58f254`。手动和安卓每日备份按块写入附件，恢复时分块解码；流式导入按档位拆分过大的来源块。保留 v8 结构、分组和旧接口。导出只累计已确认的 UTF-8 字节，收尾失败不会显示完成。安卓按实际打开文件判定目录和可用空间，云端等无法确认时保留未知；低空间提示允许继续尝试。写失败先采样再清理，最近 20 条脱敏记录区分操作前与失败时的空间、目标和进度。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（61 个组件）、`node scripts/check-resources.mjs`（202 个资源、0 错误）、`git -c core.whitespace=cr-at-eol diff --cached --check` 通过（worker 源沿用 CRLF）。隔离编译 ECJ Java 8、D8 --min-api 21、Apktool b 和两份 DEX 的 `dexdump -c` 校验通过。模拟 Android 系统接口的 OutputTest 通过 15 项，包括默认目录回退、云端、管道、零空间和查询失败。
- `node scripts/test-low-storage-reliability.cjs` 两种皮肤共 12 场景通过。模拟第二块磁盘满、旧桥保存失败、关闭失败、截断 JSON、损坏 ZIP、事务中止和重试，原记录可回读。分别运行 `node scripts/test-<名称>.cjs`，storage-operations、backup-transfer、stream-import、backup-simple、backup-recovery、eviction-backup-recovery、cloud-backup 全通过。
- Edge 148 隔离样本：原版 245 和 U66 双向导入，应用重新加载后 8 MiB Blob、MIME 和 4 MiB 未知字段逐字节核对一致。新旧编解码路径中单次附件读取上限从 8 MiB 降为 192 KiB，单次解码从 11,184,812 降为 262,144 个 Base64 字符；首块写失败即停止读取。单项 JSON 和目标数据仍需内存，页面 JS 堆峰值有波动，不能推算整机内存降幅。
- **U66 待现场验证：** 报告设备的实际低剩余空间、下载与自选目录授权、写满后重试、恢复及重启回读。请保留系统余量、失败阶段、诊断和 WebView 版本。未合并主线、未发布 APK 或更新服务器。

## 2026-12-16 2.9.245 本地双版构建

- ~~**U62 本地构建认领：RFLinggg（Codex），分支 `codex/dual-245`，基线 `ddf4bd0`（正式 244 + U61 `a5ed9b8`）。** 构建原签名 2.9.245 / 578 与 2.9.245-S / 579；核对成品版本、原证书、资源、双版差异、数据读写优化和回放结果。本次双包本地交付，S 版仅供本地使用。~~
- ~~**U62-A 验包问题认领：RFLinggg（Codex），分支 `codex/dual-245`，首轮版本 `efc92ad`。** 在本会话保存提交期间跳转旧楼时，页面可能仍拿旧的分块版本读取，导致楼层已显示而面板缺失。检查并修复本会话重读，保留外部改写冲突保护，重打双包复验。~~
- 认领 `3cf41e7`，版本 `efc92ad`，验包问题 `fcc7be8`，修复和最终构建 `fe7da49`。首轮回放 S 版跳 349 楼超时，正式版另以写目录同时跳 151 楼复现；仅当同一活动视图已发布新版本，才按新位置重读当前窗口。外部变更仍拒绝，取消的旧窗口不回填。两版均重打后再交付。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（61 个组件）、`node scripts/check-resources.mjs`、`git diff --check` 通过。`python -B -m unittest discover` 分别指定 `-s scripts -p test_release_preflight.py` 和 `-s scripts/update-server -p test_sync.py`，6 项与 7 项均通过。
- 本地 `python -B build-both.py`、`python -B verify-apks.py`、`python -B tests/replay.py`、`python -B deliver.py` 通过。正式包 8,828,657 字节，SHA-256 `97a42dd4426c4d74a244296e7dc8aed0dc40afcbcd435a512167c675862d506c`。两包均为 `com.rphub.local2`，原证书 v1/v2/v3、版本、对齐、ZIP 完整性、交付摘要回读通过。正式 202 / S 204 个网页资源逐字节核对。每版相对首轮仅 `data-services.js` 变更；相对各自 244，两个 DEX 均相同；双版间仅版本与审卡功能相关的 8 项差异。
- 最终 APK 解出页面在桌面 Edge 运行，使用合成数据、模拟站点和模拟 Android 接口，15/15 通过。各版 `chat-page-io`、`memory-io`、`card-body-io`、`save-coalescing`、`text-cache-budget`、`history-message-editor`、`low-storage-reliability`（各 12/12），另完成双布局下载与 S 审卡台、审核本子入口隔离检查。两版跳 349 楼和保存时跳 151 楼均正常。仅构建分支及本地双包，未合并或发布，未更新服务器。
- **U62 待真机验证：** 244 双版分别覆盖升级、原存档与面板回读、低剩余空间的备份恢复、切后台后继续使用。

## 2026-12-16 第二批：数据读写优化

- ~~**U61 源码认领：RFLinggg（Codex），分支 `codex/data-io-phase2-20261216`，基线 `2f821b0` / 正式 2.9.244。** 聊天分页读取、卡体与记忆按需加载、缓存按体积限额、保存请求合并，减少完整快照和无效重写。保留旧存档、未知扩展字段、备份格式、导入和写入冲突保护。本轮为分支源码与隔离验证。~~
- **U61 分支交付：认领 `080103b`，源码及回归 `a5ed9b8`。** 聊天按范围取页，新块增加 256 条上限；活动会话从尾到头逐块读取全文，保留搜索与模型上下文，初始 20 条以外的旧楼大型状态面板按窗口恢复、离开后释放。回翻动画不改消息，编辑先核对对应页版本；按楼分支仅读所需前缀。卡体、封面和关闭的分块记忆按需加载；配置保存合并、按键核对，缓存按估算体积限额。无变化不重写聊天目录及镜像版本，超预算时保守逐块比较。聊天与记忆均覆盖前块已改、后块扩容时的重切问题。
- **U61 验证：** `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（61 组件）、`node scripts/check-resources.mjs`（69 脚本，0 错误）及 `git diff --cached --check` 通过。用 `node scripts/test-<名称>.cjs` 执行 `chat-page-io`、`card-body-io`、`memory-io`、`text-cache-budget`、`save-coalescing` 均通过。Edge + IndexedDB + 模拟文件桥：400 条 / 5 块，初始完整面板 200→10，首次读取峰值并发 5→1，编辑第 3 条读写各 1 块，文件镜像和导出均回读；关闭记忆时 6 块正文读取 6→0；20 次同批配置保存从 20 笔事务降到 1 笔。上述为合成样本计数，不代表整机内存或物理写入量。
- **U61 兼容验证：** `node scripts/test-chat-storage.cjs --file-bridge`，以及上述命令形式的 `high-floor-perf`、`history-message-editor`、`chat-import-atomic`、`chat-file-recovery`、`chat-return`、`chat-transport`、`chat-timeout-settings`、`character-loading`、`character-storage`、`memory-switch-timeout`、`memory-load-recovery`、`large-memory-storage`、`memory-pressure`、`backup-simple`、`eviction-backup-recovery`、`low-storage-reliability` 通过。旧 `test-settings-resources.cjs` 在 244 和候选均有选择器与公告/标题预期不符，隔离弹窗后另 7 项功能通过，原脚本未全绿。仅开发分支，未合并、未生成新 APK、未发布。
- **U61 现场待验证：** 真实 Android 低剩余空间、长聊天回翻、切卡切分支、编辑与后台恢复、升级和备份恢复回读。

## 2026-12-16 2.9.244 正式发布与软件内更新

- ~~**R244 认领：RFLinggg（Codex），分支 `codex/dual-244`，基线 `c275419`，线上主线 `5497822`。** 将 U58、U59、U60 已验收的正式版合入主线，发布原签名 2.9.244 / 576，核对标签、正式附件、稳定更新源和旧版更新控制器。S 包保留本地。真机验证按 U60 单列。~~
- ~~**R244-A 源码、标签和 GitHub 正式发布。**~~ 认领 `cfbb42a`，U58 `acf7f74`、U59 `18acc69`、U60 `151b13a` 和正式清单以 `1b35914` 合入 `main`；`v2.9.244` 固定指向该提交。`python -B -m unittest discover` 运行 `test_release_preflight.py` 6 项、`test_sync.py` 7 项，`git -c core.whitespace=cr-at-eol diff --check`、`python -B scripts/check-release.py 2.9.244 --latest v2.9.243` 均通过。
- 北京时间 **01:52:12**，[GitHub Release](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.244) 公开为 Latest。正式 APK 与校验附件经草稿、公开下载链接和匿名 API 完整回读。原证书 v1/v2/v3、对齐、包名与安装序号 576 通过。正式包 **8,816,369 字节**，SHA-256 `be04f7083cee2cadf3639d4d4519d719f35fbcea9fb13c014190e6a8d6f32660`。
- ~~**R244-B 软件内更新。**~~ 02:02:10 公网清单仍为 243 / 574。期间本机连接短暂超时，恢复后确认服务器在北京时间 **02:02:57** 已同步 **2.9.244 / 576**。`python -B stable.py watch 35` 按公网清单完整下载 8,816,369 字节，SHA-256、原签名、包名、安装序号及更新说明与上述发布内容一致。`python -B verify.py live` 使用正式 APK 的 `createUpdater` 请求实网清单：243 提示更新，版本、地址、大小和摘要正确传给模拟下载桥；244 无重复提示。未做真机安装。

## 2026-12-16 2.9.244 本地双版构建

- ~~**U60 本地构建认领：RFLinggg（Codex），分支 `codex/dual-244`，基线 `d0ffc00`，包含正式 243、U58 和 U59。** 构建原签名 2.9.244 / 576 与 2.9.244-S / 577 本地安装包，核对双版实际包内的存储与聊天优化、差异范围和回归。S 版只在本地交付。~~
- 认领 `4eb2b3b`，版本提交 `151b13a`。已本地交付两版 APK、SHA-256、版本说明和验证记录。两包均纳入 U58 `acf7f74`（设置写入失败时仍可备份、分块体检、空间估算和同名保护）与 U59 `18acc69`（兼容响应类型标错的流、主聊优先、分段超时与诊断、避免误补开场白）。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs` 通过（61 组件、202 资源、0 错误）；`python -B -m unittest discover` 分别指定 `-s scripts -p test_release_preflight.py` 和 `-s scripts/update-server -p test_sync.py`，通过 6 项和 7 项。`git diff --cached --check` 通过。
- 本地 `python -B build-both.py`、`python -B verify-apks.py`、`python -B deliver.py` 通过。两包 `com.rphub.local2` 原证书 v1/v2/v3、版本、对齐、CRC 和交付文件 SHA-256 回读一致。正式 202、S 204 个网页资源与构建源逐字节一致。两版主 DEX 一致，第二 DEX 仅审核窗口两类有差异；包内 8 项差异仅涉版本与审卡功能。核对了原生存储查询和同名保护。
- `python -B tests/replay.py` 直接回放两包解出的网页。每版 `test-chat-transport.cjs` 24/24、`test-low-storage-reliability.cjs` 12/12、`test-chat-opening.cjs` 8/8；`test-api-scheduling.cjs`、`test-chat-timeout-settings.cjs`、`verify-download-review.cjs` 通过，含两布局设置、诊断、普通下载及 S 审卡入口和本子。使用桌面 Edge、合成数据、本地模拟服务与模拟 Android 桥。
- **U60 待真机验证：** 用 243 和 243-S 分别覆盖升级并回读旧数据；核对仅余约 2 GB 存储时的备份与恢复、报告站点的首字与超时、Android 切后台后恢复。正式版主线、发布页与更新源状态见 R244。

## 2026-12-16 聊天请求兼容与超时诊断

- ~~**U59 源码认领：RFLinggg（Codex），分支 `codex/api-reliability-20261216`，基线 `c0ef0d1`（2.9.243 + U58）。** 修复同一 SSE 被中转标为普通文本或 JSON 时持续输出仍超时；区分首个有效输出、后续静默和总等待，提供双布局设置、主聊优先的同站后台调度和匿名诊断。核对上下文重复来源，保留角色、预设、历史、工具和记忆语义。仅分支源码与隔离验证。~~
- 认领 `d1cda53`，源码 `18acc69`。按实际内容识别 SSE 和普通 JSON，取消本地伪心跳；正文、思考和工具增量可续期，空白、注释、角色和用量帧不能续期。主聊与工具续答默认等首个有效输出 300 秒、静默 180 秒、单次总计 1200 秒（含持续输出），两套布局在 API 设置中可改。复制聊天诊断只取本次运行最近 10 条的计时、数量和分类，不附正文、地址、模型或密钥。
- `node scripts/test-chat-transport.cjs [web目录]`：公开源码与隔离 S 网页各 24/24，含拆分 UTF-8、多行 SSE、普通 JSON、分阶段超时、定时器延迟、工具及用量、取消、空回、断网、429、504 和错误正文挂起。Edge 148 本地 HTTP 126 秒实流：243 的 text/plain 和 application/json 两组均在 120.017 秒超时，修复后分别 79/83 ms 首次回调、26/26 段完整，标准流也完整；9 组对照与原请求体摘要对应相同，各一次请求。单独模拟复用旧连接并在响应头前断开时，应用和裸 fetch 均可一次调用到达服务端两次；普通超时没有新增应用层重发。
- `node scripts/test-api-scheduling.cjs [web目录]`、`test-chat-timeout-settings.cjs`、`test-chat-opening.cjs` 双版通过。同站自动摘要、向量和模板分析一次只发一个，主聊及工具交接优先，前置召回直通，手动并发保留；取消、换卡和异站独立通过。两布局重启、旧设置与扩展字段、模拟剪贴板及诊断脱敏通过。首条对话带思考、空白或前置系统消息时开场不再补发；8 个场景保留缺失兜底和真实重复。默认、关闭预设、自定义卡与世界书、100 条历史、经典记忆五组合成回放，规范化请求和原始字节数与 243 一致。
- `node scripts/test-memory-system.cjs`、`test-memory-extract.cjs`、`test-memory-pressure.cjs` 通过，13,000 楼手动补录首批 355 ms、正文解析 6 次，停止后仍为 13,000 楼。S 网页审卡和下载专项通过。`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs`（61 组件、202 资源、0 错误）、`git diff --cached --check` 通过。
- **U59 现场待验证：** 仅完成分支源码与桌面 Edge 隔离验收，未合并 `main`、未升版、未打包或发布。仍需用含本次修改的版本在报告设备及站点核对流式开关、准确错误、首字与失败时间、Android/WebView、切后台恢复和诊断记录。本地复现不等于已确定该用户根因。

## 2026-12-15 低剩余存储可靠性第一批

- ~~**U58 源码认领：RFLinggg（Codex），分支 `codex/low-storage-phase1-20261215`，基线 `5497822` / 正式 2.9.243。** 用户批准整体审查后的第一批实施：解除备份前无关设置写入依赖；数据体检逐卡逐块、避免编辑基线与全量 JSON；协调导入/导出/体检/压缩；补原生可用空间、按操作预算及匿名故障诊断。保留双版共有功能、旧卡、备份格式、未知字段和恢复镜像，不删除用户数据。~~
- 2026-12-16，认领 `d449097`，源码 `acf7f74`。手动 JSON 与每日备份从内存获取设置快照，即使设置未落库也只输出一次；仍等待挂起的聊天保存，缺卡或记忆未就绪时继续阻止残缺导出。默认备份目录同名文件拒绝覆盖。物理卷、浏览器配额分开估算，未知目标不假定容量。体检/压缩、导入/导出、恢复和云备份共用操作锁；「运行环境 → 复制诊断信息」可附上本次会话最近 20 条匿名存储错误。
- `node scripts/test-low-storage-reliability.cjs [web目录]`：正式源码、S 版隔离网页各 12/12，通过经典与现代布局的设置写入失败、选项及扩展字段、旧桥、互斥、写满中止与重试、体检读事务中止、旧恢复取消/权限失败和坏 ZIP。S 版审卡与下载专项通过。使用合成数据、桌面 Edge 与模拟桥。
- `node scripts/test-data-health.cjs --browser`、`test-storage-operations.cjs`、`test-audit-repairs.cjs` 通过，含跨块轮次、旧格式、体检和压缩保留主库键。与正式 243 在同一合成库交替各测 3 次（24 卡、7200 条聊天、1600 条记忆），六次体检与备份统计一致。Edge 148 页面 JS 堆采样峰值中位数 245.42 → 179.63 MiB，耗时 1367.0 → 1131.7 ms，16 ms 定时器最大间隔中位数 754.3 → 36.7 ms。采样可能漏峰，不是设备总内存或 Android 实测。
- `node scripts/test-*.cjs` 中的 `backup-simple`、`backup-transfer`、`backup-recovery`（11 项）、`stream-import`、`transfer-lifecycle`、`eviction-backup-recovery`、`chat-import-atomic`、`chat-storage --file-bridge`、`cloud-backup`、`cloud-long-chat` 均通过。含取消后同一 ZIP 重试、慢清理不误释放新任务、恢复中断回滚、135,305,927 字节云聊天及 7 项失败保护。页面测试按 243 的「每日备份提醒」「浏览备份文件」定位；配额测试按本次体积与余量校验，不再要求固定 2 GB 文案。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs` 通过（61 个组件、202 个资源文件、0 错误）；ECJ 编译 `LocalFiles.java` 及依赖通过，API 21 组装 56 个 smali 类、`dexdump -c` 和同名保护控制流回读通过。沿用原文件 CRLF，`git -c core.whitespace=cr-at-eol diff --cached --check` 通过。
- **U58 现场待验证，继续保留：** 仍需报告设备型号、Android/WebView、数据量和失败阶段；用含本次修改的包实测仅剩约 2 GB、写满、同名、授权撤销、后台中断、原档升级和恢复回读。尚未确认报告者根因。仅完成分支源码与隔离验收，未合并 `main`、未升版或打包、未发布 APK、未更新服务器。

## 2026-12-15 2.9.243 正式发布

- ~~**R243 认领：RFLinggg（Codex），`codex/dual-243`，基线 `e6035c8`。** 将已验收的 U57 修复合入主线，发布原签名正式 APK 2.9.243 / 574；核对标签、GitHub 附件、稳定更新源及旧正式版更新提示。真机验证仍按 U57 清单另验。~~
- 认领 `4443cff`，修复 `47bec7d`；源码及发布清单以 `cafe767` 合入 `main`，`v2.9.243` 固定指向该提交。发布预检 6 项、同步测试 7 项与 `git diff --check` 通过。
- 北京时间 **00:54:09**，正式 APK 和 SHA-256 附件完整回读及原签名 v1/v2/v3 校验后，[GitHub Release](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.243) 公开为 Latest。S 包保留本地交付。
- 北京时间 **01:11:18**，软件更新源同步为 **2.9.243 / 574**。全量回读 **8,799,802 字节**，SHA-256 `14132d51f05e6878c6d185100ef8e3086c997bbbb1bcc3d08fd206886bc21f89`，与 GitHub 附件及本地原包逐字节一致。
- 用 242、243 双版 APK 内的 `createUpdater` 读取实网清单：242 和 242-S 可发现正式 243，版本号、链接、长度和摘要正确传给模拟下载桥；243 和 243-S 均显示当前无更新。S 用户应手动覆盖对应 S 包保留审卡功能。Android 真机覆盖安装与实际播放仍待验。

## 2026-12-15 2.9.243 双版构建

- ~~**U57 认领：RFLinggg（Codex），`codex/dual-243`，线上基线 `e6035c8`，承接 U56 验收 `3eacf16`。** 修复正式版经典设置的空「性能」标签，统一双版常用设置和普通下载文件名处理，保留 S 审卡台、本子及广场送审。纳入此前已认领的 U56、U-NAV-SURFACE、U-NETEASE-OUTCHAIN；本轮构建并验收两份本地 APK。~~
- 认领 `7aeba5e`，修复 `47bec7d`。经典布局从「数据与高级」调整聊天渲染等参数，现代布局保留「阅读与性能」。补齐 S 普通 HTTP(S) 下载文件名传递和对应原生桥。双版同时修复旧楼层编辑、经典菜单背景和网易云外链播放器兼容。
- 已本地构建并交付 **2.9.243 / 574** 与 **2.9.243-S / 575**。`python -B verify-apks.py`：原签名 v1/v2/v3、`zipalign`、版本、资源、SHA-256 通过；正式 200、S 202 个网页文件与构建树逐字节一致。两 APK 的包内差异仅为版本标识和审卡功能；原生第二 DEX 的差异只涉及审卡窗口。
- 对 APK 解包的网页跑 `test-history-message-editor.cjs`、`verify-settings.cjs`、`verify-navigation-surface.cjs`、`check-net-ease-render.cjs` 和 `verify-download-review.cjs`，专项通过：两版现代与经典设置及编辑、模拟旧 WebView 的经典菜单、四种网易云渲染路径、普通下载原名与 Data/Blob 写出、S 审卡入口及本子。广场和播放器使用模拟响应，Android 调用使用模拟桥。
- **待真机验收，继续保留：** 同签名旧版的覆盖安装与数据回读、U56 系统键盘和旧楼层输入栏、U-NAV-SURFACE 报告设备打开菜单、U-NETEASE-OUTCHAIN 真实播放、原生下载与 S 广场实际送审。正式版的主线、GitHub 和软件更新源状态见 R243。

## 2026-12-14 v2.9.242 历史楼层编辑

- U56：三楼对话中点第一楼的「编辑」后，输入栏隐藏但没有出现编辑框，无法保存或取消。**认领：RFLinggg（Codex），`codex/history-message-editor`，基线 `e6035c8`。** 验证范围：现代/经典布局的旧楼层和最新楼层，保存与取消后恢复输入栏。
- 认领 `aa7a612`，修复 `3cce879`。编辑框和输入栏共用原消息的编辑状态；保存后刷新旧楼层的显示副本，退出编辑后恢复面板的按需加载。
- `node scripts/test-history-message-editor.cjs [web目录]`：原版两种布局均复现第一楼只有输入栏隐藏。修复分支、正式版与 S 版的补丁源码副本均通过现代/经典布局触屏回归：第三楼编辑及取消，第一楼编辑、保存、重新打开、取消，输入栏草稿恢复，历史正文面板恢复，刷新后仍为保存内容。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/check-resources.mjs` 成功，资源错误 0；流式构建仅有依赖路径注释差异，已排除。`node scripts/test-mobile-editors.cjs` 改动前后均为 9/10，经典布局桌面场景按 Esc 后导航未关闭，同样超时。
- **U56 待真机验收，继续保留：** 修复已纳入 2.9.243 双版，正式版发布状态见 R243。用含修复的安装包在 Android 真机点第一楼「编辑」，分别确认保存、取消及系统键盘收起后输入栏恢复。

## 2026-12-12 v8 备份第四批（225 后，未升版）

- 选择性导入的名场面手记独立授权，默认不选；兼容完整恢复。跨块索引、折叠零挂载、50 项分页及实时勾选体积。分组导出不建立编辑基线，整项统一判断二进制，拦截缺片、错长、稀疏分片和分组中的无效日期。
- 桌面隔离回归 11 项通过；48 MiB File/URL 及 123 项实点通过。1 GiB 同口径旧→新：清点最大间隙 2759.4→52.6 ms，全选含刷新 2536.3→1.2 ms，导出 JS 堆采样 653.5→375.5 MiB，导出用时 7.14→7.52 s。700 MiB 恢复区间读取。大样本导出计流不落文件，非真机、非完整往返。

## 2026-12-12 v8 导入第二批（225 后，未升版）

- 第二趟分段计时：暂存写入及事务等待约75%，单纯放大事务无收益。Worker 在当前块内按聊天条目聚合暂存，每组最多128条、估算128KiB，保留每条编号；旧格式与大单条仍走原路径。仅同片完整的常规长串使用批量解码，保留原 UTF-8 校验和 token 路由。
- 约100MiB/13000楼 Edge 148 模拟桥三轮导入中位19.51→2.60秒，主线程最大间隙中位209→158ms。11组回归、115例解码差异及新旧暂存回滚通过。未测试真机、超大整包和内存峰值。

## 2026-12-12 v8 JSON 备份性能与暂存完整性（225 后，未升版）

- 清点结构符改为单向扫描；暂存数组按最大分片估算分页（最多128条、目标2 MiB，非堆上限），无元数据或超预算走游标；拒绝缺片和序号错位。保留事务保活、日志和镜像恢复。
- 原生导出优先使用可用的 toBase64，旧环境回退；显式回执复用 UTF-8 字节数，短串直接转义，限制进度回调频率。
- Edge 148 模拟桥、均衡档三轮中位数：约100 MiB / 13000楼导出 2070→671 ms，导入 48757→19507 ms，清点 29211→326 ms。主线程最大间隙中位数 165→209 ms，正式应用 2026→2449 ms，仍待优化。11组回归及缺片、错号、取消回滚通过；非真机数据。

## 2026-12-12 脱敏恢复与历史测试校正（本地，未出包）

- 流式导入默认脱敏包曾清空本机六处配置值。client.mjs 在目标写事务里读取本机设置，缺生图供应商快照且相应凭据为空时保留已配置的主连接、模板、生图台和独立记忆连接组；不把本机密钥套到导入地址。无显式标记的旧空值可能按脱敏处理，不覆盖自定义工具。重启回读通过。
- 修订四个仓库测试：备份恢复 11、记忆恢复 8、切卡 3 个场景，更新控件三皮肤两尺寸及模拟下载/安装。旧裸 1 是过期标记，真实跳过用 {at,times}；外部更新分无本地改动和本地草稿冲突两种。经典布局先进入数据与高级。未重新全跑 88 项。

## 2026-12-12 五批合并回归（未升版、未出包）

- 正式隔离原始 61/88（224 为 60/88），同名同参数。三项转绿：图标、返回导航补齐环境，补录压力由产品优化解决。两项转红：补齐 ios/Resources 后桥接 10/10；空轮错误累计摘要进度，已修复，原测试不改通过。累计单测覆盖通过 63 项，非重新全跑。
- 空轮扣减当前扫描的摘要和向量估算，不累加已完成；保留延迟正文解析。复跑八项全部通过，13000 楼首批正文读取 6 次、384ms。原始结果仍有 25 个历史失败，包含备份、记忆、更新和页面测试。隔离校正包名后更新控制和公告通过，设置面板仍超时。显式含密钥且保留导出 Promise 的测试中，浏览器与模拟文件桥生图配置往返通过；不能据此断言默认脱敏合并已验。

## 2026-12-12 长聊天保存专项（本地回归，未出包）

- data-services.js：独立聊天保存达到 4 个待写块时在同一 IDB 事务逐块续写，复核 guard，完成事件发布分块基线；旧卡基线设 32 块软预算，最新卡不拆。聊天、记忆无基线时不再用首尾 ID 代替正文一致性。local-files.js：前台长批次镜像分片让出主线程，末尾仍统一发布索引。
- 13000 楼四倍降速，完整模拟文件桥的最长 16ms 计时回调间隔 12850→573ms，完成耗时 25.96→28.12s；补录重叠首批 14047→4418ms。模拟文件桥留存全文，结束堆约 1798MB；仅计写出量时约 707MB；非真机峰值，未证明单次全量保存内存下降。普通样本本次首批 375ms，堆增量约 25MB。
- test-chat-storage.cjs 固化中断、失效、增量及冷缓存编辑追加；test-cloud-long-chat.cjs 增加显式确认。文件恢复、原子导入、大记忆和 135305927 字节云聊天回归通过。

## 2026-12-12 第四批 12–16（本地专项通过，待真机）

- 手动导出按任务 UUID 去重缺封面；选择位置、下载、当前备份文件夹分别反馈。磁盘日期另读标准命名手动包（按文件名倒序最多 3 个，检查 v8 头及导出时间，不等于完整校验），不加入自动轮换。
- 云恢复在暂存校验后、应用前确认已有对话及本机独有对话变动；取消可另存默认范围脱敏快照，需重新发起恢复。test-cloud-backup.cjs 已覆盖取消、快照、重试及异常保护。同哈希记忆保留另测通过。
- 同源卡脚本 parent.RPCardStore.open('game') 获取当前角色/分支句柄，await handle.write(json) / await handle.read()；每份上限 1 MiB，随本地状态进入全量备份，勿写密钥。不是安全沙箱，不接管独立数据库。切卡、分支、开关、干净环境恢复已测试。未升版、出包、提交或发布。

## 2026-12-12 第三批 08–11（本地专项通过，待真机）

- app.js：补录按窗口取正文，二次压缩只在缺摘要时构建快照。13000 楼普通首批 13006→6 次、356 ms；分组 2048 组对照一致，停止与空轮、记忆提取及系统回归通过。
- 四倍降速重型原用例 14047 ms、堆增量 1109376776 B；另等样本保存成功再启动为 1374 ms。保存结束已占约 1.8 GB，保存重叠的卡顿未解决，非补录单独分配量。
- image-workbench.js / app.js：取消覆盖提交、轮询、图片与错误正文；按实际接收索引分批插入。模拟站页面点击验证 3+1、拒收、混合附件、四阶段取消和取图超时。未调用真实接口，未升版、出包、提交或发布。

## 2026-12-12 第二批 04/05/06（本地验证完成，待真机）

- 删除与重生成采用受影响的模板、消息草稿；拒写不改原日志及分支。区分聊天提交前失败与提交后模板补写失败。切卡仅在确认外部 revision 改变且本地无未提交记忆时放行冲突，真实故障取消切换。
- 隔离 Edge：check.cjs 双版 9 组结果通过；正式版 test-{switch-memory-conflict,chat-delete,import-character-switch,memory-system,chat-storage,chat-return}.cjs 通过，最后加并发提交保护后重跑专项及实际删除点击通过。模板补写与聊天不是一笔事务，失败有提示，不承诺自动恢复。

- WorkBuddy · release/2.9.197 工作树，第一批之后：删除与模板回滚、切卡回写失败保护。未提交、未发布。

## 2026-12-12 第一批 01/02/03/07（本地代码及隔离验证完成，待真机）

- 两条导出通路在任务开始固定范围，本地存储双格式共用同一快照；关闭密钥时过滤生图台与记忆接口字段，关闭 UI 变量时保留模板定义和初值、排除历史面板快照。独立空写改为读取基线、检查遗留库和事务内比较；拒写返回失败。
- 隔离 Edge：test.cjs 与 roundtrip.cjs 覆盖浏览器及模拟原生手动/每日备份、开关、新环境恢复、聊天读失败与竞态；另运行 scripts/test-{backup-transfer,chat-storage,chat-delete,switch-memory-conflict,stream-import}.cjs 均通过。未测试已有接口密钥的目标机合并策略。

- WorkBuddy · release/2.9.197 工作树（以 2.9.224 发布包核对）：备份密钥、本地状态、UI 变量范围与独立聊天空写保护。未提交、未发布。

## 2026-12-11 2.9.224 生图台重排 + 可用性修复

- **根因：生图台在默认站根本出不了图。** `buildParams()` 漏了 token —— 密钥只出现在轮询地址上，
  提交那一步站点直接 401「密钥无效或已被禁用。」。实测默认站 `POST /api/jobs` 必须带密钥
  （body.token / `?token=` / `Authorization: Bearer` 三种都 202）。
- 连带修的：① `job.imageUrl` 是相对路径，直接 fetch 按页面 origin 解析必失败 ⇒ `new URL(job.imageUrl, cfg.url)`；
  ② `nocache:'0'` 实测命中缓存（同参数两次提交返回同一个任务号）⇒ 固定 `'1'`；
  ③ 裸 fetch 无超时、轮询 `while` 无总上限（站点一直回 queued 会无限循环）⇒ 单次 30/15/60s + 排队 120s / 单任务 300s；
  ④ `createObjectURL` 从不 `revokeObjectURL`；⑤ 离开再回来 `attach()` 无条件 `clearPreview()` 把结果丢了
  （`previews` 是模块级变量，本可活过 `v-if` 销毁）；⑥ 提示词草稿存 localStorage。
- **状态块移进新的 `.rpwb-foot`**（`flex:none`，在 `.rpwb-body` 之外）。原实现把状态放在 compose 页内，
  校验失败时「先 setStatus 再 switchTab」会让错误当场被 `display:none` 吃掉。
- **组数改用独立的 `settings.workbenchImage.count`**：原先读 `settings.imageGenCount`，该字段被角色卡生图占用，
  载入时被 `Math.max(2,…)` 强制抬到 2（选 1 重启就没），改动还会触发 `enforceSpecialRules()` 重写角色卡 NAI 正则。
- **插入聊天不再假报成功**：宿主 `handleChatImageSelection` 在 `availableSlots<=0` 时静默 return
  （`MAX_CHAT_IMAGES=3`，生图台最多出 4 张）⇒ 桥接加 `chatImageSlots()`，插不下直说。
- **复制嵌入代码不带密钥**：只用 `/api/images/{id}/content`（实测不带 token 也 200）；
  兜底那条 `/api/jobs/{id}/content` 不带 token 是 403，复制出去等于泄密钥。
- **步数滑块脱同步**：桥接原来只传 2 参，宿主 `setImageGenParam(name,value,input)` 的「取消后还原滑块」
  分支永不执行 ⇒ 透传第三参；滑块改 `change` 提交（`input` 提交会连弹 2–4 次确认）、提交期间禁用、结束回读真实值。
- **Android 侧滑二次返回**：`embeddedViewLabels` 加 `'image-workbench': '生图台'`。
- **UI 按 phase1-visual.md + phase2-ux.md（含 §10 修订 R1）重排**：触控 44px、主按钮 `--primary-700` 底 +
  `var(--c-surface)` 字（原来写死白字，深色皮肤下对比度只有 1.91–1.98:1）、输入框描边 `--c-text-3`
  （原来 `--c-raised` 对页面底只有 1.06–1.13:1，边界等于没有）、负面提示词默认折叠、预览区每张完成立即进网格、
  状态块 44/65px 两档（砍掉「预计分钟」第三行）、「插入聊天（N 张）」。
- **顺手修了 `build.ps1` 的版本盖章正则**：原写 `'versionCode://s*(//d+)'`，PowerShell 单引号串里
  `//s` `//d` 是字面量不是正则转义，匹配不上 ⇒ 盖章块被静默跳过，包内版本戳停在上一版
  （用户会看到「有更新」而下载被原生判成「更新包信息不匹配」）。改成 `\s*(\d+)`。
- 包：`2.9.224 / 536`，8,852,869 B，SHA256 `59ce8f0c1bb869df3cb3a298af797e96ba2495532c925cfd566986520c87ca94`。
- 边界：**未真机验证**；版本号 536 与已装的 `2.9.223-S`（536）相同，同签名可覆盖但更新服务器可能判同版；
  S 树（`rp-local`）未同步；预览页里的取消、剪贴板三级兜底、离开拦截只做了界面形态，逻辑已实现但未实测。

## 2026-12-11 2.9.220～2.9.223 备份可靠性三连

- **2.9.220 导出不再被单张坏卡拖死**：`readCharacter` 增加 `options.allowMissingCover`；
  备份导出与云端上传遇到封面记录缺失时用空封面继续，结束时提示「N 张卡缺封面」。
  「角色卡内容缺失」仍硬报错——那是整卡丢失，糊过去等于导出残档。
- **2.9.221 先回退读盘再谈缺失**：IndexedDB 的封面记录可能因渲染进程崩溃写入中断而丢，
  但磁盘 `角色卡数据/<folder>/封面数据.json` 往往还在。`readCoverFromDisk()` 先读它，
  读到就用（封面不丢），读不到才降级。顺带出旧线救援包（`com.rphub.local` / 531 / 旧签名 `568aa0e7`）。
- **2.9.222 备份提醒改看目录**：原判定只读 `autoBackupConfig.lastBackupDate`，
  换备份文件夹或手动备过都不认，于是反复提醒。新增 `lastBackupDayOnDisk`（文件名日期优先，
  取不到看 mtime），取「磁盘最新日」与记录中较晚者；提醒里的「备份」改为调 `exportAllData(true)`，
  与设置页「创建备份」同一条链；成功后写 `lastBackupDate` 并刷新历史。
- **2.9.223 只提示不删**：手动备份不参与轮换（`selectExpiredDailyBackups` 只认 `rp-hub-autobackup-*`），
  文件夹会一直涨。备份成功后统计占用，≥6 份或 ≥2 GB 时提示「已有 N 份、占用 X，可到数据与备份清理」。
  **不擅自删用户亲手留的包**。
- 包：`2.9.223 / 535`，8,840,581 B，SHA256 `1160f7bef8f18fa1ebcf3562fad23a3a8b45bc90be76726fb46ca110482dde61`。
- 边界：未真机验证；阈值 6 份 / 2 GB 是估的；手动备份仍无自动轮换。

## 2026-12-11 2.9.219 修设置页分节把跳转打断

- 现象（2.9.218 公开版）：现代/紧凑布局里点「API 连接与服务」「生图设置」「个人设定」全都没反应；默认布局点「外观」也没反应。
- 根因：2.9.218 把 `openSettingsSection()` 改成 `navigateWorkspace('settings')`。但**现代布局的 `settings` 视图是设置首页列表**
  （`app-shell.js` 的 `ShellSettings`，每行 `$emit('section', key)`），跳回 `settings` 等于原地弹回列表；
  默认布局的「外观」也是同一路径，`settings` 里没有皮肤设置，于是看着像点不动。
- 修法：恢复跳 `settings-detail`（按节渲染的详情页），只保留 `showAllSettings=false`。
  classic 顶部 chip 仍走 `selectSettingsSection()`（纯本地切节，不动导航）。
- 顺带：2.9.218 残留 4 处 `showSection('performance')`（该节已并入数据与高级），会导致三个滑块在分节里永不显示；已改成 `advanced`。
- 包：`2.9.219 / 526`，8,836,485 B，SHA256 `d5391c3d8e65da314a7022b9863cf1ccc52417c2d3f620a077e96fa5251c5d87`。
- 边界：未真机验证三套布局的点击链路。

## 2026-12-10 2.9.212～2.9.218 设置页分节与生图模型适配

- **设置页分节**：`settingsSection` 早就有 6 节定义但只有一个卡片用了它，其余全堆在一页。
  现在 `settings` 视图顶部加一排横滑 chip（个人设定 / API 与模型 / 生图 / 对话与外观 / 数据与高级）+「全部设置」开关，
  每张卡片按 `showSection()` 显示；「全部设置」打开时恢复一页式。`openSettingsSection()` 改为跳 `settings` 并选中节，
  `reading`/`legacy` 等旧键做了别名映射。
  - 踩过的坑：生图块原本嵌在 API 卡片里，用 `v-if` 包住 API 侧内容会把它一起关掉（表现为「生图设置」卡片空白）；
    正确做法是只删容器、保留生图块自己的条件。
  - **在线时长 / 向量缓存不在模板里**：分别由 `web/assets/native/sakura-features.js`（`#sf-presence-card`）与
    `web/assets/native/rphub-embedding-cache.js`（`#rphub-emb-cache-card`）运行时 append 到 `.settings-stack`。
    给两张卡加 `data-rp-section`（persona / advanced），`app.js` 的 `applySectionGate()` 监听 section 变化切 `display`，
    挂卡后立即调用 `window.__rpApplySectionGate()`；「全部设置」时两张都显示在底部原位。
- **生图模型清单**：`GET {base}/v1/models` 拉清单（实测该站 31 条，`{data:[{id}]}`）。非 NAI 模型
  （gemini / gpt-image / seedream 等）排到后面并加「· 非 NAI 协议」后缀，因为本站出图走 NAI 协议。
- **模型参数限制自适配**（该站 medium 档：步数固定 14、不许改 sampler 与噪声调度）：
  1. 选到 `-medium` 模型时先把步数压到 14；
  2. 受限模型改发**最小参数** `{width, height, n_samples, seed}`，其余交给站点默认值（实测 `POST /ai/generate-image`
     用最小参数回 200 + zip；带 sampler/steps 则报「不支持修改 sampler」）；
  3. 兜底：报错里出现「步数固定为 N」「不支持修改 sampler / 噪声」时解析后重试（最多 4 轮），
     并把限制写进 localStorage `rphub-image-model-limits`，同一模型下次直接用正确参数。
- 包：`2.9.218 / 524`，8,836,485 B，SHA256 `34ba7ed46ef2b400c57dead5caec6e8303406101259c48d6af0fe5332f4ac508`。
- 边界：未真机验证；sampler 的合法值是按默认值猜的；改的是全局参数，不按模型分别记忆；curated 档未强制最小参数。

## 2026-12-10 2.9.210～2.9.211 自定义生图模型清单 / 修更新包误报与断点续传

- **2.9.210 自定义生图站点可拉模型**：内置「生图版本」写死两档（`uiOptions.imageModels`：`nai-diffusion-4-5-full`、`nai-diffusion-5-full`），
  `image-providers.js` 的 `fetchModels()` 开头 `if (protocol !== 'openai') return`，所以换 NovelAI 兼容站后下拉永远只有两档。
  现在设置里加「获取生图模型」按钮（仅非 builtin 站点显示）：按接口地址推导 base（去掉 `/v1/images/generations`、`/ai/generate-image`、`/api/jobs`），
  先试 `{base}/v1/models` 再试 `{base}/models`，解析 `data[].id` / `models[]` / 纯数组；401/403 直接报站点原文不再瞎试第二条。
  拉到的清单存 `settings.imageModelsCustom`，与内置合并成 `imageModelOptionList` 供下拉、`getImageModelName`、启动校验、生图台 `modelOptions()` 共用
  —— 否则自定义模型会在下次启动被打回第一档。实测 `https://nai.lycoris-radiata.fans/v1/models` 未带 key 回 401 JSON 且带 `Access-Control-Allow-Origin: *`，
  普通 fetch 可用，未动原生。
- **2.9.211 两个真问题，同一个根因**：`web/index.html` 第 7 行的 `window.RP_LOCAL_VERSION / RP_LOCAL_RELEASE` 是写死的，
  从 2.9.203 起没跟 `apktool.yml` 同步（S 树停在 `2.9.202-S / 509`、正常树 `2.9.202 / 508`）。
  1. 前端 `app-updates.js` 用 `currentCode: RP_LOCAL_RELEASE` 判断「有没有新版」⇒ 509 看到服务端 515 就提示有更新并展示 515 的更新内容；
  2. 原生 `UpdatePolicy.validate()` 用 `PackageManager` 里**真实安装**的 versionCode 校验，撞 `versionCode <= currentCode` 就抛
     **「更新包信息不匹配，请重新检查更新。」** ⇒ 已经装了 515 的用户点下载必报错；
  3. 右下角「版本 2.9.202」也是这个常量。
  修法：`build.ps1` 在 `Copy-Item web → android/assets/local-site` 之后，用 `apktool.yml` 的 versionName/versionCode 重写**暂存副本**的 index.html
  （`stamped version X / Y` 日志，不动源码），源码常量同步到当前版。以后再漏不掉。
- **2.9.211 更新包断点续传**（`AppUpdates.java`）：原来 30 s 读超时，一断流就把 `update.part` 删掉，慢网络永远下不完（实测有用户到 3.7 MB 挂死）。
  现在半包保留，重试时带 `Range: bytes=N-`（206 追加 / 200 覆盖重来），读超时放宽到 60 s，读流结束但没到声明长度时抛
  「下载中断，已保留进度，重新点「下载更新」可继续。」；只有校验或大小不符（文案含「重新下载」）才删半包。
- 服务端核实：`/srv/rp-updates/updates/stable/RP-local-2.9.209.apk` 8,832,389 B、sha 与 `latest.json` 一致，Range 可用 ⇒ 那两个现象与服务器无关。
- 包：`2.9.211 / 517`，8,836,485 B，SHA256 `e626a6936f932c0201b23057dda3b0d73211704fb8bc5d280ff6ba68f48d996b`；
  classes.dex 112,160、classes2.dex 56,388；证书 `5c60d5df…b57b`。
- 边界：装 209/515 的旧客户端不会因服务端换版而自愈，必须手动装一次 211；断点续传与真实慢网络未在真机验证。

## 2026-12-10 2.9.199～2.9.209 角色卡版本迁移与广场更新检查

- 背景：卡从 v2 升到 v3 时 uuid 会重新生成，聊天/记忆按 uuid 存、图库按 storageFolder 存，新卡全是空的；只能手工导出 JSONL 再导入。本轮把「迁移」做成产品功能，并把广场那边的「查新版」接进同一条链路。
- 各版要点：
  1. **2.9.199 版本迁移**：导出选项 → 版本迁移。分支按名字对齐（缺的沿用旧 id 追加、父级挂主线），聊天批量写、记忆 `replaceMemoryScopeList`、记忆工具 4 键原样复制、UI 变量按模板名走 `restoreUiVariablesFromChatImport`、图库 `LocalFiles.copyFolder`。默认覆盖、保留旧卡。
  2. **2.9.200 迁移到当前卡不生效**：`selectCharacter` 在 index 相同时直接 return，库写了界面不刷；随后切卡回写旧状态撞 `StorageConflictError`。改为原地 `readStoryBranchesForCharacter` + `loadStoredChatHistory` + `loadCharacterMemories` 重设基线，用 `_isApplyingCharacterScopedData` 包住。
  3. **2.9.201 通用切卡卡死**：`_b1MemoryState` 只在载入/保存时更新，任何外部路径改同一 scope 的记忆都会让基线过期，下次切卡回写即抛冲突，异常冒出去无提示。改为记忆回写 catch 后继续、聊天写失败 toast 并取消切换、旧卡保存异常 toast 后继续。
  4. **2.9.202 迁移带走历史图片**：图片本体不在消息里，而在 localStorage `rphub-image-freeze::<作用域>` 与 IndexedDB `RPHubImageVaultV1`（键 `<作用域>::<tag>`，owner=角色 uuid）。迁移按分支映射复制冻结表，vault 记录改写作用域并用新 owner 重新落盘。
  5. **2.9.203 手动选目标卡 + 广场查更新**：候选不到时「没找到？手动选择」切出全量列表，选中后补读统计。广场接口 `GET /api/cards?q=…&search_scope=work&zone=reviewed&limit=40`，按归一名相似度 ≥0.5 过滤。
  6. **2.9.204/206 原生取数**：App 页面是 `file:///android_asset`，`setAllowUniversalAccessFromFileURLs(true)` **对 CORS 模式的 fetch 不生效**，真机报 `Failed to fetch`。改由 `RPLocalFiles` 的原生请求发出，并带上 WebView 里广场的 cookie。广场对未登录访客隐藏 R18 卡（实测 `q=希尔薇v3.1` 返回 0 条），登录后才可见。
  7. **2.9.207 弹窗内登录与直连下载**：`POST /api/user/login {username,password}` → token；`Authorization: Bearer`；`POST /api/cards/<id>/download {delivery:'browser'}` 未登录 401「请先登录后再操作」，下载消耗账号下载次数。下载后走与广场导入相同的 `parsePngCharacterData → importCharacterData`，可选一键迁移。
  8. **2.9.208 两个视图拆开**：`VersionMigrateModal` 增加 `mode`。更新视图不再显示「迁移到 / 覆盖-跳过 / 保留旧卡 / 开始迁移」，迁移视图不再显示广场区。
  9. **2.9.209 下载卡死**：`httpGetBase64` 是同步 JS 接口，网络读 30 s 期间 JS 与渲染线程都被按住，界面全冻。拆成 `startPlazaDownload`（后台线程落盘）/ `pollPlazaDownload`（150 ms 轮询）/ `readPlazaDownloadChunk`（1 MB 分块 RandomAccessFile）+ `releasePlazaDownload`。
- 构建链修复（本机踩出来，已写进脚本）：
  - `build.ps1` 的 `Get-Content -Raw` 按 ANSI 读签名配置，中文备注会让 `ConvertFrom-Json` 报错 → 加 `-Encoding UTF8`；
  - `.tools/signer.jar` 已是子命令式 apksigner，旧 `--apks/--ksAlias/--overwrite` 报 `Unsupported command` → 改 `sign --ks --ks-key-alias`；
  - `compile-native.ps1` 在 JDK17 + 仅 android.jar 下报 `LambdaMetafactory cannot be resolved` → 加 JRE8 `-bootclasspath`；
  - **`build.ps1` 原先没有 zipalign**：apktool + finalize 产物未 4 字节对齐，Android 11+ 装不上，MIUI 报「安装失败(-124) 与系统不兼容」。现在 finalize 之后、签名之前插 `zipalign -f -p 4`。判据只能是 `zipalign -c -v 4` 与 `resources.arsc` 的 `stored + 偏移%4==0`，**体积完全不变**，不能看体积。
- 测试：`check-resources.mjs` 0 errors；zipalign / apksigner(v1+v2+v3) 通过；Playwright(msedge) 组件级验证两套视图互不混、登录表单、下载中态、事件流；分块下载用假桥把 3.5 MB 分 4 块还原，字节一致。
- 包：`2.9.209 / 515`，8,832,389 B，SHA256 `08ba0301c63930c3d49e1a46df0786695f75c60efa3cda4befb1faa1b6b0f372`；classes.dex 112,160、classes2.dex 56,024；证书 `5c60d5df…b57b`。
- 边界：**未连真机**，登录 / 下载 / 导入 / 一键迁移的端到端未在设备上验证；广场 `download_url` 的形态（推断为站内相对路径）只有间接证据；广场下载会消耗账号次数配额；同名但改名发布的新版（本地「X v3.0」→ 广场「X·重生」）按名字匹配会失手，需手输搜索词。

## 2026-12-09 2.9.198 万相广场下载保留卡片原名

- 现象：广场下载落盘统一是 `file.png`，连下 3-5 张出现 `file (2).png`。
- 根因：广场改成 `triggerDirectDownload(data.download_url, 卡名.png)`，即 `<a href="https://…/file" download="卡名.png">`。WebView 的 `onDownloadStart` 不传 `download` 属性；原生 `URLUtil.guessFileName` 只认 `attachment; filename="…"`，RFC5987 `filename*=UTF-8''…` 与通用尾段都落到 URL 最后一段 `file` + MIME 扩展，于是 `file.png`，同名批量再被去重成 `file (2).png`。
- 改动：
  1. `web/assets/native/download-hook.js` 增加 http(s)+`download` 分支：只调 `setDownloadName(node.href, name)`，不 preventDefault，下载仍由 DownloadManager 流式完成；blob/data 路径不变；分离节点 `a.click()` 也递名字。
  2. `MainActivity` 增加 `pendingDownloadName` / `pendingDownloadNameUrl` 与 `setDownloadName` / `resolveDownloadName`（URL 完全匹配才用提示，否则回退，避免批量串名）；`enqueueDownload` 的 `URLUtil.guessFileName` 换成 `resolveDownloadName`。
  3. `AndroidBridge`（`MainActivity$6`）与 `RPHubLighthouse`（`MainActivity$14`）各加一个 `@JavascriptInterface setDownloadName`。
  4. 新增 `native/com/rphub/app/DownloadNames.java`（进 `classes2.dex`）：`filename*` → `filename=` → URL 尾段，按 MIME 补扩展名、清洗非法字符、90 字截断保留扩展名。
- 测试：DownloadNames 13 项 JVM 单测 PASS；Edge 点击验证 http 只递名不拦、无 download 不接管、分离节点可递名、blob 仍拦；旧 WebView 500、保留楼层 80 PASS。
- 包：`2.9.198 / 500`，8,799,621 B，SHA256 `cbd699e4f154d55af456180be3bfea91fed8244cc4a70c21f3faf578faa665f9`；classes.dex 112,160、classes2.dex 48,316。
- 边界：S 线未同步该改动；未连真机，批量落盘名与 emoji 文件名显示待设备确认。

## 2026-12-08 2.9.197 WebView HTML5 全屏

- 角色卡内「全屏」按钮调用 `element.requestFullscreen()`。官网浏览器支持，Android WebView 壳的两个 WebChromeClient 只有 onCreateWindow，没有 onShowCustomView/onHideCustomView，所以按钮无反应。
- 主 WebView 的 `MainActivity$8` 补 `onShowCustomView`/`onHideCustomView`；`MainActivity` 增加 `customView`/`customViewCallback`/`customViewShowing` 与 `enterFullscreenView`/`exitFullscreenView`；custom view 铺满 rootLayout，隐藏/恢复 WebView，退出回调 `onCustomViewHidden`；`handleBackPressed` 优先退出全屏。灯塔 `$17` 未改。
- 只重编 apktool 的 `classes.dex`（111784 B），helper classes2 未变。网页层、正则、记忆、存档未改。
- 正常 197/498：8,795,525 B，SHA256 `8224d830e2f327488ac86753b54a6fac23419f514c59aa614d0aabbce144ac58`；classes.dex 实际含五个全屏符号；旧 WebView/保留楼层通过。
- 已知边界：卡的全屏容器若固定高度且 overflow:hidden，仍可能不可滚动，属卡 CSS；本次只覆盖主 WebView，灯塔未覆盖。未连真机。

## 2026-12-08 2.9.196 画师串示例图预览

- 新增 `ArtistPreviewModal` 与 `showArtistPreview` / `previewArtistEntry` / `openArtistPreview` / `setArtistPreviewImage` / `removeArtistPreviewImage`。
- `settings.customImageArtists` 每条新增 `previewImage`；加载归一化保留该字段，旧数据补空串。
- UI 在 index 与 classic layout 三处画师串头部加「预览」；弹窗支持选择/更换/移除；图片 `compressImage(file,720,0.8)` 后存本机，单图 20MB 上限。
- 模板改动后必须运行 `scripts/compile-ui.cjs` 更新 `main-render.js`，否则按钮不出现。
- 验证：上传 53KB JPG 压缩为约 10KB；弹窗显示；刷新后 `previewImage` 仍存在；移除清空；旧 WebView 496、保留楼层 80 通过。
- 正常包：**`2.9.196 / 496`**，8,795,525 字节，SHA256 **`e8c5e7bc10f84b86bee0a1dfbd9d6d6874e6dbf1177cb639797dc5fb686f199e`**；GitHub Release `v2.9.196`。
- S 包：**`2.9.196-S / 497`**，9,147,937 字节，SHA256 **`7566b749a523249d569f814ece945e86c300065c3a185ee2c21253ed07e51305`**；审卡台/本子保留，只留本地。
- 本地 196 包未连接真机；相册选图与覆盖安装需设备端确认。

## 2026-12-08 最终确认统一local2新签名维护线

- 用户与合作伙伴最终决定只维护local2新签名线，不继续双包发布；**本节优先于下方17:36的旧签名495恢复记录**，旧记录保留作历史。
- GitHub Release 472342380标准APK/校验附件恢复最初的2.9.195/494，包名com.rphub.local2，8,791,429字节，SHA-256 `dc86e6473513159db23bdf3b3dd864e3ca1d221481854db60ac406bc7c26b25c`，证书SHA-256 `5c60d5df0a803e825a7dab9477942c23415d7daea14854d94e4de8bc8c24b57b`。495兼容包附件改名为local-build495留档，未删除，标签未移动。
- 服务器目标包名恢复local2。先在独立暂存目录使用该身份先前的494清单作为同身份防回退基线，复用现有sync.publish完整校验生成清单；不是在旧身份495上忽略版本回退错误。校验完成后切换正式文件，原495 APK、清单、配置备份在`/opt/rp-updates/restore-local2-20261208/`。同步程序没有修改，长度、哈希、真实包名和同身份安装序号检查均保留。
- 公网完整APK与原正式附件一致；193/486、194/492可发现195/494，195/494为current；旧local身份客户端仍拒绝跨包。旧用户遇到问题单独联系维护者，不承诺旧身份自动升级。真实手机覆盖安装和数据迁移未验证。
- Git源码已使用local2/494，无需套用上一轮旧身份补丁。旧签名交接ZIP仅作历史资料，不要作为后续正式签名安装。本机已经验证的共享密钥是旧证书，**当前新签名私钥是否在本机有有效备份尚未确认**；合作伙伴须私下提供实际对应新证书的keystore及密码/alias配置。不能从已签名APK恢复私钥，不能因换电脑或维护者而自动生成新密钥。


## 2026-12-08 195原正式签名修正版下发

- 用户明确授权同版本替换并下发。2026-12-08 **17:36:03（Asia/Shanghai）**，复用现有sync.publish校验与原子替换，更新源切到 **2.9.195 / 495 / com.rphub.local**。恢复原正式证书 `568aa0e73a26d402bfb03e9061dbba1fd2d639265283bfce02dc3e7add06bdab`，与178及现存共享密钥一致。此前local2/494确实使用了另一证书，不能覆盖旧身份。
- GitHub Release **472342380** 的标准APK与校验附件已经替换、完整回读一致。新包 **8,816,005字节**，SHA-256 **`d02ed84a3f67fcc2b8ed4e21665a69d1d2f7b6f3e119723a1fd09b2bda688a70`**。旧494附件改名为带local2-build494的留档文件，没有删除；服务器旧包、清单和配置保存在 `/opt/rp-updates/original-signing-restore-20261208/`。
- APK以原195为基准，只变更清单、资源表的包名、更新器包名与网页安装序号；其余应用文件和两个原生DEX逐字节一致。v1/v2/v3签名、ZIP CRC/唯一性、对齐、原生UpdatePolicy和更新器检查通过。**17:38:38** 公网完整下载大小/摘要一致；旧178/456和旧身份494可发现495，495为current。local2身份仍拒绝跨包，未宣称覆盖两条身份线。
- 同步服务Result=success/ExecMainStatus=0，timer active；服务器目标包名已恢复com.rphub.local，线上同步脚本未改，SHA-256仍为 `facd4ab22d71c1a74fc90352ea7f2e8c48e38f58568b74ad6593ed5b7f515f58`。
- 原v2.9.195标签保留为历史源码，**主线产品源码尚未应用旧包名/495修正**；已在私下签名交接包附四文件补丁及检查工具，合作伙伴后续打包前必须同步身份和序号。签名私钥和密码未进入Git、公开Release或服务器公开目录。
- Android实际覆盖安装与存档保留未验证：模拟器启动先前被自动审批拦截，没有操作当前连接的实体手机。此次公网验证首轮因测试适配器把fetch选项误作只计算摘要参数而失败，修正测试适配器后通过，产品代码未因此更改。


**所有维护成员开工前优先读取本清单。** 先同步远程信息，检查本表、工作分支和 `git status`；认领后提交并推送状态再动手，避免两边重复修。修复后先提交代码，再注明提交、验证结果并划线，不能删除记录。

当前发布维护分支：`codex/release-maintenance`，修复 **`c668815` 已合入 `main`**。截至 2026-11-17，GitHub 与软件更新源均已核验为维护者发布的 `2.9.133`；本轮只更新发布与同步流程，没有重新打包 APK。发布相关维护者及其 AI 必须先读 [发布与更新维护必读](RELEASING.md)。此前 `hh/compatibility-maintenance` 的兼容修复及 117/126 验收保留如下，手机现场安装验证仍未完成。详细复现记录见 [问题排查记录](问题排查-20261116.md)。

当前发布 R04：**`2.9.134` 已正式发布，软件内更新已同步**。2026-11-17 02:20（Asia/Shanghai）服务器完成同步，公网清单、完整 APK 和更新控制器均已核验。源码、原签名和其他维护者已有功能保留；手机现场覆盖安装与真实 API 补录仍待报告者验证，见 U13。

当前最新发布 R05：**`2.9.136` 已正式发布，软件内更新已同步**。2026-11-17 14:34:58（Asia/Shanghai）服务器完成同步，公网清单、完整 APK 和实际更新控制器均已核验。包含 U14 历史图片保护和 U16 云端长聊天修复；手机覆盖安装、回翻及原云端备份恢复仍待现场验证，U12/U15 的既有失败保留。

当前最新发布 R06：**`2.9.138` 已正式发布，软件内更新已同步**。源码 `2d184c9` 包含 137 与 U17 修复 `a9d154f`；2026-11-17 18:57（Asia/Shanghai）公网清单、完整 APK 和更新控制器均已核验。报告手机的实际切卡与底层记忆读取为何无响应仍待现场回测，U12/U15 旧失败保留。

当前最新发布 R08：**`2.9.153` 已正式发布，软件内自动更新已下发**。源码 `9fa42e8` 基于包含 U19a/U19c/U20 修复的 2.9.152，并补回快捷面板的“输入混淆”开关；2026-11-20 20:41（Asia/Shanghai）公网更新源切至 153 / 412，GitHub、更新服务器和本地原签名包的 APK 大小与 SHA256 完全一致。已用实际更新控制器验证 411 能发现 412 并生成正确下载参数；报告者设备覆盖安装与现场复测尚未验证，详见 U19/U20/U21。
当前最新发布 R09：**`2.9.154` 已正式发布，软件内更新已同步**。源码 `ca555e5` 修复 U22 补录等待文案；2026-11-20 **22:12:05（Asia/Shanghai）**服务器完成同步，公网清单为 `2.9.154 / 413`。公网完整 APK `7,967,709` 字节，SHA256 `98598d91ad5b1794e1478bda6e163a1892fbad037d7f828aad7cb2ea67df1973`，与 GitHub 和本地原签名包一致。实际更新控制器确认 412 能发现 413，下载参数正确；报告者手机覆盖升级与复测另验。先前“本地没有对应私钥”的判断已纠正：归档内已有授权连接凭据，本轮使用该连接成功核验。
当前最新发布 R10：**`2.9.155` 已正式发布，软件内更新已同步**。源码 `a1bcac4` 包含 U23～U29 的 `7f9becc`、U15 与版本准备 `6acd34e`。2026-11-21 **08:59:30（Asia/Shanghai）**服务器同步至 **155 / 414**。公网完整 APK **7,967,709 字节**，SHA256 **`050ac8bd3ece203d5e6a200b51196dae599bdeb3c6db584dfa6df2d7b0029e39`**，与 GitHub 附件及本地原签名包一致。完整回归 **79/79**；隔离 Android 15 覆盖升级、干净安装备份恢复及实际图库操作通过。原手机现场和系统文件选择器另验。
此前 R07：**`2.9.150` 已正式发布，软件内自动更新已下发**。源码 `200176b` 包含 U18 修复 `5577661`；2026-11-19 23:26（Asia/Shanghai）更新源切至 150 / 409，公网完整 APK 与 GitHub、本地原签名包一致。138、148、149 对应安装序号均检查到新版；原手机覆盖安装与实际记忆恢复另验。

当前最新发布 R11：**`2.9.157` 已正式发布，软件内自动更新已下发**。源码 `70763b6` 包含 U39 输入法遮挡修复；2026-11-22 **13:01:17（Asia/Shanghai）**服务器同步至 **157 / 416**。公网完整 APK **7,971,805 字节**，SHA256 **`21142710c7c781f542f197516f56e079ccca1f063f0db5c7c32ee097300b94da`**，与 GitHub 及本地原签名包一致。实际更新控制器确认 155、156 均发现 157，157 显示已是最新版；原手机及其输入法现场另验。

## 当前发布：159功能回退版 2.9.162（R16）

**用户报告160、161存在致命问题，两版已撤回。** 2026-11-29 **10:28:14（Asia/Shanghai）** 服务器已切到 **2.9.162 / 422（159功能回退版）**。网页功能源码完整恢复 `0784384696bea084705e22026d21296905f590d8`，只更改版号、回退公告和贡献说明。提高安装序号仅为让160/161免卸载覆盖，不能把APK内部序号降回419。源码/标签 `0379c68`，原签名包 **8,013,009字节**，SHA256 **`37d169fe36b577de01b4dbf65d39eff3b48a7d92c2e694c1aad3c3bca92ce272`**；本地/GitHub回读/公网完整下载一致。实际控制器确认419/420/421可取得422。原手机现场与致命问题根因另验。

## 已撤回：2.9.161（R15，保留原验收历史）

**2.9.161 / 421 已正式发布，软件内更新源已同步。** 2026年11月29日 **02:56:45（Asia/Shanghai）** GitHub公开，**02:56:53** 服务器经原同步程序完整校验切换。源码/标签 `163c890`，包含游玩兼容修复 `20312cf`。原签名 APK **8,816,478 字节**，SHA256 **`fa3ba389289543da4cfb170c4a332fb70bb62b8b0014c15e17a906924112b3a9`**，本地、GitHub回读及公网完整下载一致。Android15隔离模拟器160→161覆盖升级及原卡玩法通过；原手机现场另验，详见R15。

## 已撤回：2.9.160（R14，保留原验收历史）

**2.9.160 / 420 已正式发布，软件内更新源已同步。** 2026年11月29日 **01:10:51（Asia/Shanghai）** GitHub 公开；**01:14:17** 更新源完成校验切换。主线与标签源码为 `c1e8f8a`，包含 `936481d` 和此前隔离、人物开关修复；后续维护记录提交仅更新文档。原签名 APK **8,816,478 字节**，SHA256 **`3adb7b8fdf7e5d2e1a0c2fce04456be4a39f0435d8ce0e47774e13a18697f738`**，本地、GitHub 回读与更新源完整下载一致。最终回归 86/86，Android 15 隔离模拟器覆盖升级通过，原手机现场另验。历史发布记录继续保留。

## 文档维护

- ~~D01：**Codex，`docs/contributor-credits`，2026-11-29，修改 `ebaeb42`**。按用户确认补全Git仓库鸣谢：红花铃为主要贡献者，雪风月提供生图参数，榻榻米提供记忆工具，柳贯一提供大量插件，蝴蝶协助修复bug，保留启元鸣谢；先贡献者后RP源码来源，整理Markdown排版。仅改README/协作说明，并纠正README仍指向已撤回160的下载入口；未改web、公告、版本号或服务器。~~
- D01 验证：逐项检查七个署名、主要贡献者/其他贡献者/源码来源的顺序、来源章节唯一性和本地文档链接；`git diff --check` 通过，产品目录差异为空。纯Markdown文档变更，未构建安装包或运行产品测试。

## 发布认领

- ~~R16 紧急回退：**Codex，`codex/rollback-159`，2026-11-29，认领 `dfc33b0`，回退 `0379c68`**。用户要求服务器迅速下发159，已完成159功能恢复、原签名162/422封包、GitHub与服务器下发。160/161标为撤回，原标签和附件历史保留，服务器旧下载地址返回404。~~

## 2026-11-29 紧急回退159与服务器下发（R16）

- 用户报告160/161有致命问题，本轮先撤回，不继续叠加修复。首步停止同步服务/定时器，将161原清单归档到 `/srv/rp-updates/rollback-159-20261129/withdrawn-latest.json`；公网清单返回503。随后160/161的GitHub发布标为预发布、标题注明已撤回，未删标签/附件。**现场致命问题尚无具体复现资料，不能因前次测试通过否认反馈，不能声称本轮已查明根因。**
- 回退基线 **159源码 `0784384696bea084705e22026d21296905f590d8`**；恢复整个web和scripts以及Android版本配置。网页逐文件Git比较仅 `web/index.html` 的版号和 `release-notes.js` 的回退公告/主要贡献说明不同，编译后的 `main-render.js` 与159一致；native、iOS、smali、服务器同步和发布检查脚本与159无差异。160/161新增玩法隔离、清理、人物开关、长聊天、赛事改动均撤回。不强制迁移或重写玩家卡片/存档。
- 安装包用 **2.9.162 / 422**，只为覆盖419/420/421，不要求卸载。`scripts/build.ps1 -Version 2.9.162`、`python -B scripts/check-apk.py --version 2.9.162` 通过：196网页文件逐字节、5档图标、v2/v3原证书、无重复资源；APK **8,013,009字节**，SHA256 **`37d169fe36b577de01b4dbf65d39eff3b48a7d92c2e694c1aad3c3bca92ce272`**。资源检查缺jszip仍跳过历史APK基线比较，未冒充已比包。
- Android15只读隔离模拟器：先在实际161中保存双向聊天、角色未知字段和玩家设置，强制结束重开核对，再原签名覆盖162；角色/聊天/设置/未知字段保留，159的旧卡宿主访问可用，无源码注入；截图已查看。此处只证明该测试路径，不保证任何已损坏历史状态自动恢复，也不是原手机实测。证据 `verification/rollback-159/{upgrade.json,android.png}`。
- 专项聊天完整保存、角色导入后切卡、159低空间保护/备份拦截/补录测试、更新控制器通过；发布预检6/6、更新同步7/7、差异检查通过。完整回归 **76/84**，8项失败保留：`test-chat-defaults.cjs` 和 `test-release-notes.cjs` 的旧鸣谢原句断言、`test-competitions.cjs` 的公告首项断言、`test-no-site-announcement.cjs` 的旧版本文案等待、`test-ios-web.cjs` 的镜像等待、`test-memory-pressure.cjs` 的13000楼首批预解析断言、`test-settings-resources.cjs` 的高步数确认取消流程、`test-ui-polish.cjs` 的原配色差异断言。不因回退修改159产品代码迎合这些检查，不宣称全量通过；不是用这组检查定位了用户所报致命问题。
- 源码已合入main，标签 **v2.9.162→`0379c68`**，发布预检通过。GitHub **10:26:05（Asia/Shanghai）**正式公开，Release ID **462016256**；草稿两份附件先完整下载核对一致，才公开。160/161仍为已撤回预发布，162为最新正式版。
- 标准服务器同步从GitHub下载较慢；将同一份已回读的正式包、校验文件和Release元数据经授权SSH传入独立 `/srv/rp-updates/stage-162/`。161原清单以原字节恢复供防回退检查，但权限600使公网仍不可读；核对GitHub实时Release ID、两附件digest/size和APK序号422后，停止慢下载，以rp-updates用户调用原有 **sync.publish/inspect_apk**，保留长度、哈希、包名、序号防回退和原子替换检查，**10:28:14**切换到162。新清单644正常公开，未改同步脚本或手写版本清单。
- 公网完整下载8,013,009字节与本地/GitHub一致。实际createUpdater确认 **419/420/421** 均提供422且下载桥参数正确，**422**为current且不下载；仅测试进程放宽自签名站点TLS校验，APK摘要仍完整核验。首次公网验证在切换前明确返回“更新服务暂时不可用”，切换后重新运行通过，未隐藏该阶段。
- 服务重跑确认 `Release already mirrored: v2.9.162`，Result=success/ExecMainStatus=0，timer已恢复active。sync.py摘要仍为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43`。旧160/161服务器APK原样移到同一归档目录，公网旧地址分别404，保留取证副本。证据 `verification/rollback-159/live-verification.json`。
- 本轮TEMP/TMP、Java和模拟器写入均在 `D:\RP-Hub-tests\rollback-159-20261129-temp`，原QA镜像只读，原签名及用户数据未删除；模拟器/CDP转发已结束。
- 服务器暂存的4份上传文件已逐项核对绝对路径并清理，撤回版本的取证归档保留。Windows本轮临时目录确认无链接、无在用进程后，删除被自动审批以 `blocked by policy` 拒绝，无更具体理由；未重试或绕过，16个文件 **8,058,920字节** 暂留。隔离说明文档标为已撤回的历史记录。

- ~~R15：**Codex，`codex/ui-variable-investigation`，2026-11-29**。用户授权将 U54/U55 游玩兼容修复作为新更新封包下发；2.9.161 / 421 已沿用原签名发布，源码合入main、新标签和GitHub正式附件齐备，软件内更新源已完成回读验收。~~

## 2026-11-29 游玩兼容更新验收（R15）

- 认领 `8b2720f`，修复 `20312cf`，版本准备 **`4d4e2ad`**。2.9.161 / 421 优先保证旧卡正常游玩，恢复正式页面宿主访问、清理退出页面的运行对象并保护隐藏状态 JSON；U53 数字字段来源尚未确认，不列为已修复。直接修改宿主样式/公共配置的任意脚本仍可能跨卡，不承诺完全隔离。
- `scripts/build.ps1 -Version 2.9.161`、`python -B scripts/check-apk.py --version 2.9.161` 通过。APK **8,816,478 字节**，SHA256 **`fa3ba389289543da4cfb170c4a332fb70bb62b8b0014c15e17a906924112b3a9`**；202 个网页文件逐字节一致、五档图标、v2/v3 原证书、零重复资源。资源审计因缺 jszip 跳过旧 APK 基线比较，该项未冒充已验。
- 本轮全量首轮 **85/86**，唯一失败为 `test-mobile-editors.cjs` 的 journal 桌面菜单聚焦后可见断言；代码未改，单独复测该专项 **10/10** 通过。保留首轮日志，不改写成一次全量通过。U54/U55 最终修复源码此前全量 86/86，卡片专项 28/28。本轮发布预检 **6/6**、服务器同步测试 **7/7**、差异检查通过；HTTPError 清理有 ResourceWarning，无测试失败。
- Android 15 只读隔离模拟器实际原签名 **160 / 420→161 / 421 覆盖安装**，角色、聊天和未知扩展字段保留。测试先在 160 保存双向对话并强制结束重开核对，再升级161。首轮测试只设置单条助手消息，触发已有“初始开场白不回写”保护，聊天未持久保存；完善测试保存/读回后通过，没有改产品或清空数据。
- **本轮直接使用161包内脚本，无源码注入**：原卡文件逐字未变；实际回车/点击 HTTP 发送各有且仅有一份合法骰池，A→B→A、改名重建后继续附骰，四包 ID 不同，B 卡不附骰；立绘、变量更新、历史恢复只读和返回最新均通过，页面错误0。模型与图片使用模拟响应，无真实计费请求；不是原手机或 iPhone 验收。截图已查看，简要证据 `verification/release-161/{upgrade.json,original-card-android.json,original-card-android.png}`。
- 主线/标签 **`163c89099696205a93560a7fc3276bd85ef8913a`** 已推送，发布预检 `check-release.py 2.9.161 --latest v2.9.160` 通过。首次漏设PYTHONUTF8导致Windows中文解码报错，补上既有UTF-8环境后通过。按手动发布约定先建草稿、上传两份附件并完整回读，大小及哈希与本地一致后，**02:56:45** 正式公开为最新版；没有覆盖160或移动旧标签。
- 服务器现有同步服务于 **02:56:53（Asia/Shanghai）** 自行下载、校验并原子切到 **161 / 421**；本轮未使用暂存附件发布、未改服务器脚本或手写清单。服务 `Result=success / ExecMainStatus=0`，定时器active，线上sync.py SHA256仍为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43`。
- 公网完整APK **8,816,478字节**，SHA256与本地/GitHub一致。实际createUpdater连接公网清单确认 **419/420** 提供421并将版本、URL、长度、摘要正确传给模拟原生下载桥；**421** 显示current且不下载。测试进程为自签名更新站点临时放宽TLS证书验证，仅该进程生效；APK摘要仍完整核验。未代替原手机实际安装，简要结果 `verification/release-161/live-verification.json`。
- TEMP/TMP、Java临时目录和模拟器写入均在 `D:\RP-Hub-tests\release-161-temp`；模拟器及CDP转发已结束。用户原卡、原QA镜像、签名与历史包保留。
- 清理前已核对临时目录绝对路径、无目录链接、无在用进程。删除 `D:\RP-Hub-tests\release-161-temp` 被自动审批以 `blocked by policy` 拒绝，未给更具体理由，未重试或绕过；17个临时文件合计 **17,690,528字节** 暂留。仅保留必要的简要验证报告及脚本，未使用的排查/备用发布脚本已移除。

- ~~R13：**Codex 完成，`codex/skin-isolation`，2026-11-27**。用户明确要求“封包替换158”，按授权替换同名正式附件与标签，对外仍为 2.9.158，内部序号升至 418，使前包用户可收到修正版。源码/标签 `ef2dd1a`，下载分支 `e4a0c59`；已合入 main，默认广场恢复 `https://rphforum.zeabur.app/`。~~
- R13 备份：原 417 包及校验文件在 `D:\RP-Hub-tests\replace-158\previous`，服务器旧包和清单在 `/srv/rp-updates/replace-158/previous`；原源码标签保留为 `archive/2.9.158-build417`（`b39dd83`），原下载提交 `140d93c` 仍为新版下载提交的父提交。此次覆盖是用户明确授权的单次例外，未更改常规发布规则。
- R13 验收：新原签名包 **8,004,817 字节**，SHA256 **`cf403ad5debfd23e2e930ad65b68ecb4736f381483efc6797baab2c88edb2f1a`**；v2/v3 原证书、196 网页逐字节、5 档图标、零重复资源、包内默认广场与 418 序号检查通过。在线手势、站内跳转与界面边界、更新控制器专项通过；本轮未重跑全量，先前五项失败仍保留。GitHub 同名两附件已替换并完整回读一致，发布说明标明本次修正版。
- R13 下发：**19:48:54（Asia/Shanghai）**复用现有 `sync.publish` 校验与原子切换，同版本早退逻辑无需修改；服务重跑成功、定时器 active。**19:49:09** 公网完整下载与 GitHub/本地新包一致，实际更新控制器确认旧 157 / 416、前包 158 / 417 均发现修正版，158 / 418 显示当前版本。详细报告 `D:\RP-Hub-tests\replace-158\live-verification.json`。真机覆盖安装未在本轮验证。

当前最新发布 R12：**`2.9.158` 已正式发布，软件内更新已下发**。源码/标签 `b39dd83` 包含 U43～U46 和当前主线已有修改，APK 分支提交 `140d93c`。2026-11-27 **19:28:59（Asia/Shanghai）**更新源同步为 **158 / 417**；原签名 APK **8,004,817 字节**，SHA256 **`8a35798cd63266ced5a53c053c41f46cc1dd682541bb1a7a8a8566d6ccb3a228`**。本地、GitHub 回读和公网完整下载一致，实际更新控制器验收通过；手机覆盖安装与系统返回仍待现场验证。

- ~~R12：**Codex 完成，分支 `codex/skin-isolation`，2026-11-27**。用户授权封包并下发更新，2.9.158 / 417 已合入 main 并正式发布；U43～U46 包含在原签名包中，GitHub 与软件内更新源分别验收。~~
- R12 验收：Actions 发布前校验 **`45990046539`**、正式发布 **`45990186964`** 均成功。GitHub **19:24:26（Asia/Shanghai）**公开正式版，APK 和 SHA256 附件均存在；回读完整 APK 与本地一致。`check-apk.py --version 2.9.158` 验证包名、v2/v3 原签名、196 网页逐字节、5 档图标及零重复资源；另检查包内上游协议正文与第三方署名。发布预检 **6/6**、同步单测 **7/7**，版本准备后的聊天返回及更新提醒专项通过；全量保留 U46 的复测 78/83 及五项旧失败，不称全绿。
- R12 同步：服务器 GitHub 下载缓慢但有进度；将正式附件回读后经 SHA256 核验的同一 APK 与校验文件传入服务器专用暂存目录。再次核对最新正式 Release ID、附件 digest 与长度后停止慢下载，复用现有 `sync.publish` 的包名/安装序号/哈希检查和原子切换；未修改同步脚本、服务配置或直接手改版本清单。随后同步服务重跑成功确认 `v2.9.158` 已镜像，定时器 active。**19:29:13** 实际更新控制器验证 **414 / 416** 均发现 **417** 且下载参数一致，**417** 显示当前版本；公网完整 APK 下载大小与哈希一致。报告位于 `D:\RP-Hub-tests\release-158\live-verification.json`。本轮未运行真机安装，用户设备覆盖升级、系统返回与皮肤重启记忆仍待现场回测。

- ~~R11：**Codex 完成，分支 `codex/mobile-editor-keyboard`**。2026-11-22 用户明确要求下发自动更新；U39 修复 `1a9c92e` 已随 `70763b6` 合入主线与 `v2.9.157`，原签名 **157 / 416** 正式发布并完成软件内更新验收。原手机现场验证留在 U39。~~
- R11 发布验收：APK 提交 **`237b00e`** 位于 `codex/download-2.9.157`，标签对应主线 **`70763b6`**。Actions 发布前校验 **`44986760942`**、正式发布 **`44986836078`** 均成功，GitHub 于 **2026-11-22 12:51:14（Asia/Shanghai）**公开正式版，附件完整回读及原签名校验通过。服务器沿用已有同步程序和配置，未手改清单；**13:01:17** 同步完成，服务 `Result=success / ExecMainStatus=0`、定时器 active。**13:03** 再次通过公网完整下载和实际更新控制器核验：大小、SHA256 均一致，414 / 415 检查到 416 并生成正确下载参数，416 显示已是最新版。线上报告位于 `D:\RP-Hub-tests\20261122-keyboard\live-verification-157.json`。

- ~~R10：**Codex 完成，分支 `codex/backup-gallery-repair`**。用户授权修复后同步 Git 并发布服务器更新，基线 `e8c045d`。U23～U29、U12 与 U15 修复已合入 `main a1bcac4` 和 `v2.9.155`，原签名 **155 / 414** 已正式发布并完成服务器更新验收。原手机现场验证单独保留。~~
- R10 发布前验收：源码 **`6acd34e`** 包含 U15 修复与 155 / 414 版本准备，保留 U23～U29 的 `7f9becc`。`test-image-providers.cjs` 和 `test-image-relays.cjs` 改用实际入口后，先分别复现第二站请求缺失及 V5 误取 V4.5；修复后均通过。会话缓存使用角色/分支、消息主身份与当前接口、参数匹配，不再用另一条消息的正文兼容键兜底。图库测试仅适配现有按钮名；生图测试补齐本机图片读取路由，并验证启动历史不自动扣费、新消息正常生成。
- **完整回归 79/79 通过**，JS 语法 **135/135**、发布预检 **6/6**、同步单测 **7/7**、构建与 APK 检查通过。APK 为 **7,967,709 字节**，SHA256 **`050ac8bd3ece203d5e6a200b51196dae599bdeb3c6db584dfa6df2d7b0029e39`**，193 个网页文件与源码一致、5 档图标、v2/v3 原签名、零重复资源。隔离 Android 15 模拟器验证 **154 → 155 原签名覆盖安装**保留角色正文、聊天、生图接口；实际原生文件导出立刻更新的密钥，清空测试安装后导入完整恢复，再次编辑密钥后强制结束重开仍保留。测试使用虚构配置，未调用真实生图接口；原手机及系统文件选择器另验。记录位于 `D:\RP-Hub-tests\20261121-release-155`。
- R10 发布验收：APK 提交 **`611e52d`** 位于 `codex/download-2.9.155`；标签指向已合入主线的 **`a1bcac4`**。Actions 发布前校验 **`44846885709`**、正式发布 **`44846948743`** 均成功，GitHub 正式版附件重新下载核验一致。服务器沿用原同步程序和原子发布检查，没有改写 `latest.json`；同步服务 `Result=success / ExecMainStatus=0`，定时器 active。公网完整下载再次核对大小和 SHA256，实际更新控制器验证安装序号 **375 / 412 / 413** 均发现 414 且下载参数正确，414 显示已是最新版。
- Android 15 模拟器补验：实际原生图片文件加载、触屏长按松手保持选中、实际删除和计数通过；图库混合删除失败保护另由桌面文件桥专项覆盖。所有测试进程与隔离模拟器已结束。固定 D 盘临时目录清理再次被自动审批以 `blocked by policy` 拒绝，本轮临时文件保留，未绕过限制；签名材料和原数据未删除。
- ~~R09：发布 U22 补录等待文案修复，**Codex 完成，分支 `codex/release-2.9.154`**，修复 `ca555e5` 已合入主线及 `v2.9.154`。GitHub 正式附件、公网完整 APK、更新控制器和服务器同步服务/定时器均核验通过；报告者手机覆盖升级与现场复测保留在 U22。~~
- ~~R07：发布 U18 记忆显示与重复补录修复，**Codex 完成，分支 `codex/release-2.9.150`**，基线 `394b593`（148），修复 `5577661` 随源码 `200176b` 合入主线及 `v2.9.150`。原签名 150 / 409 正式发布，GitHub 附件回读、公网完整下载、更新控制器及服务器服务/定时器均通过。149 源码未提供，不声称收入其额外改动；原手机验证留在 U18。~~
- ~~R06：发布 U17 记忆超时后无法切卡修复，**Codex 完成，分支 `codex/card-switch-memory-timeout`**，基线 `11ff074`（137）。源码 `2d184c9` 已合入主线并建立 `v2.9.138`；原签名 `2.9.138` / versionCode `397` 已正式发布，GitHub 附件回读、公网更新清单、完整 APK 及更新控制器通过。保留 137 高楼层优化与此前修复，U17 手机现场切卡另验。~~
- ~~R05：发布 U14 历史翻页误生图保护及 U16 云端长聊天恢复，**Codex 完成，分支 `codex/release-2.9.136`**，远程基线 `0297c07`，包含修复 `3e1b349`、`8c1a650`。源码 `2561065` 已合入 `main` 并建立 `v2.9.136`，原签名 `2.9.136` / versionCode `395` 已在 GitHub 正式发布，附件回读、软件内更新源、完整 APK 和更新控制器验收通过。用户已授权发版与云端修复，保留 U12/U15 既有失败与 U14/U16 手机现场待验证状态。~~
- ~~R04：发布包含 U13 修复 `cf53e38` 的 `2.9.134`（versionCode `393`），**Codex 完成，分支 `codex/release-2.9.134`**，基线 `e3ec581`。源码 **`fe7037b`** 已合入主线并建立 `v2.9.134`；原签名 APK **`fcdbf5b`** 已上传并回读校验。授权后 GitHub 正式发布、软件内更新同步及更新控制器验收通过，详见 R04 记录。手机现场验收继续保留在 U13。~~
- ~~R03：`v2.9.133` 自动发布误报及更新同步可观测性，**Codex 完成，分支 `codex/release-maintenance`**，基线 `e7fafb4`，修复 **`c668815`** 已合入主线。改为从 `main` 手动发布，增加发版前检查、同步进度与有限重试，并新增维护者/AI 必读说明。保留并记录三处原有、已部署的下载时限改动。专项测试、主线 CI、服务部署与公网更新验收通过，依据见下方 R03 验收。~~
- R01/R02 为 2026-11-16 的历史发布记录，其中标签自动触发约定已由 R03 的手动发布约定替代。历史失败任务保留，不移动旧标签、不重传已公开附件。
- ~~R02：补齐正式 Release 与软件更新服务器同步，Codex 完成。发布流程 `811bad3`、维护者发布兼容 `1c82cfb` / `756348b` 已同步主线；`2.9.117` 正式发布并验证，随后按包含本轮修复的较新 `2.9.126` 完成更新源同步及下载核验。~~
- R02 进度：发布流程提交 `811bad3`，GitHub Actions `43866527351` 成功；正式版 `v2.9.117` 的 APK 重新下载校验一致。随后 RFLinggg 发布 `v2.9.126`，其源码包含 `074328a` 和本轮其他修复；以该较新正式版继续核验服务器，不回退版本。未使用准备文件的手动发布标签会跳过此自动上传流程，避免干扰维护者原有发布方式。
- `v2.9.126` 标签自动流程首轮因缺少本流程的发布说明文件失败，维护者的手动正式发布已成功。后续补充“未准备则跳过”，维护分支检查 GitHub Actions `43868665095` 成功，上传步骤正确跳过，没有创建或覆盖发布。
- 2026-11-16 20:45（Asia/Shanghai）线上验收：`latest.json` 返回 `2.9.126` / versionCode `385`，APK `7,922,555` 字节，SHA256 `ac7399eff310b2a04d30265f3d40cb08dcf74f58cae13fed3fe1bc0346d545ac`；公网完整下载与正式发布附件一致。`check-apk.py --version 2.9.126` 通过，证书沿用原签名，192 个网页文件与该版本源码一致。
- 更新控制器使用真实线上接口验证：安装序号 `375`（2.9.116）、`376`（2.9.117）均提供 `2.9.126`，下载参数中的地址和 SHA256 正确；`385` 显示已是最新版。仅拦截原生下载调用核对参数，没有代用户安装。
- 本轮服务器同步首次因 GitHub 读取超时失败；通过已有 SSH 连接传入同一份已验证正式包，复用服务器 `sync.publish` 的完整性校验与原子发布，不直接改写版本清单。之后同步服务重跑 `Result=success` / `ExecMainStatus=0`，定时器保持 active。此次不等于保证外部 GitHub 网络永不超时；本地原有三处更新服务改动继续保留，未混入本轮提交。
- ~~R01：`2.9.117`（Android versionCode `376`）打包与 GitHub 上传，Codex 完成。源码提交 `cf3b249` 已同步 `main`，APK 提交 `acfe20a` 位于独立下载分支 `codex/download-2.9.117`，SHA256 文件随包提供。已从 GitHub 公开下载链接重新下载，字节数与 SHA256 均匹配本地验证包。~~
- 2026-11-17 18:08（Asia/Shanghai）RFLinggg 发布 `2.9.137`（versionCode `396`）：源码提交 `11ff074`（作者 qq1049323397，高楼层展开思维链 / 切换叙事视角 / 删除对话卡顿）。APK `7,951,325` 字节，SHA256 `b69d395393924521a08e36a614189c41377485d39ad344e81c1e341f49fc2f71`，附件含 `SHA256SUMS-2.9.137.txt`；已回读 Release 资产 digest，与本地包一致。标签 `v2.9.137` 指向 `11ff074`。
- 本次标签经 GitHub API 创建（`POST /git/refs`），未用 `git push`：本机代理拒绝 `github.com:443` 的 CONNECT（502），仅 `api.github.com` 可达。主线本身已含 `11ff074`，故无需推送代码。本地同时存在同名 annotated tag，下次 `git fetch --tags` 可能提示 would clobber，可 `git tag -d v2.9.137` 后重新拉取。
- 构建依赖坑：`scripts/ui-build/package.json` 新增 `@noble/hashes@1.8.0`（2.9.136 的 `stream-import/cloud.mjs` 引用 `@noble/hashes/sha2.js`），本机 `node_modules` 未安装时构建报 `Could not resolve`。拉上游代码后若该文件有变动，先在该目录 `npm install`。
- 待办：软件内更新源在发布后仍返回 `2.9.136 / 395`（`checkedAt` `2026-11-17T06:34:58Z`），需等 `rp-update-sync.timer` 下一轮同步后复核为 `2.9.137 / 396`，并核对字节数与 SHA256。
- 2026-11-17 19:22（Asia/Shanghai）RFLinggg 发布 `2.9.139`（versionCode `398`）：修「恢复文件夹档案」对大备份完全不可用。根因：原生 `prepareBackupFileRead` 发放的一次性令牌被清点（survey）与导入两趟读取共用，≥48MB（`SURVEY_MIN = 48 * 1048576`）必然两趟，第二趟 fetch 拿到 `Backup read expired`，界面报「读取本地备份失败，请重新选择文件」。修法：`stream-import-ui.js` 的 `launch()` 每趟 fetch 前调用 `fileRef.resolveUrl()` 重新申请令牌，`startUrl` 增加 `options.resolveUrl` 透传，`app.js` 提供该回调。**原生端未改动，也未看到 Java 源码**（`android/smali` 为 2.8.x 基线，无该方法），若原生对同一文件只允许发一次令牌则本修复无效，需真机验证。
- 同一版并入上游 `2.9.138`（记忆读取超时后允许切换角色卡，提交 `a9d154f`，测试 `scripts/test-memory-switch-timeout.cjs`）。上游 138 亦为 versionCode 397，与本机先做的 138 撞号，故本地改动顺延到 139 / 398；未回退上游版本号。
- 待办：软件内更新源在发布后需复核为 `2.9.139 / 398`；大备份恢复（≥48MB）两趟读取需在真机用真实备份验证，验证前不要把该修复当作已确认。
- 2026-11-18 15:54（Asia/Shanghai）`2.9.140`（versionCode `399`）：修转移数据后「记忆补录」卡在二次压缩 0/N。推断根因：`normalizeClassicMemoryForRuntime` 不保证 `id`，而压缩前的成员校验按 `id` 比对，缺 id 时整批静默 `continue` 且不推进进度。修法：加载时按「轮次 + 摘要 FNV」补确定性 id；跳过计入进度；结束提示跳过组数与原因。**未复现，靠用户实测确认**。
- 2026-11-18 15:54 同期 `2.9.141`（versionCode `400`）：生图黑图无提示。原成功分支只设 `img.src`，无 `onerror` 也无内容校验。修法：`onerror` 提示「地址过期/不支持直接访问」；加载成功后缩到 8×8 采样，平均亮度 <6 提示「可能被服务端内容过滤」（跨域污染画布时静默跳过）；复用会话内旧图前先用 `Image()` 探测，失效则删除记录并走真实请求。**未真机验证**。
- 2026-11-19 14:17（Asia/Shanghai）`2.9.142`（versionCode `401`）三项：① 自定义 API 站点支持改名（`layout.html` 两处设置页新增「站点名称」输入，调用已存在的 `updateCustomApiProvider(id,'name',value)`）；② 生图接口行去掉右侧加号，新增入口改为下拉项 `__add_image_provider__`（`app-shell.js`），保留新建能力；③ 向量补录进度改按「已处理」（`written + skippedChanged`）上报，连续三批写入被拒即抛出明确错误停止，避免 654 条全部请求后被丢弃。**未真机验证**；`intent` 持续失败的原因（基线是否被自动保存推进）尚未定位。
- 2026-11-19 14:19（Asia/Shanghai）`2.9.142` 正式发布：Release 资产 `RP-local-2.9.142.apk` `7,955,421` 字节，回读 digest `sha256:97d25bd10fd55c66a…` 与本地一致；`SHA256SUMS-2.9.142.txt` 同时上传；标签 `v2.9.142` 解引用指向 `da79a09`；非 draft、非 prerelease。发布后线上 `latest.json` 仍为 `2.9.139 / 398`，需等 `rp-update-sync.timer` 下一轮同步后再复核版本、编号与 SHA256；本次发布跳过了 `2.9.140`／`2.9.141` 的独立 Release，其修复已包含在 142 中。
- 2026-11-19 17:18（Asia/Shanghai）`2.9.147`（versionCode `406`）：导入备份不再撑大正式库。改动：`scripts/stream-import/storage.mjs` 把 `restore_*` 迁到独立库 `RPHubStagingDB`，新增 `deleteStagingDatabase()`；`client.mjs` 的 `stageEntries`/`recover`/`prepareCharacters`/`apply` 全部改为「读暂存、写正式」双库调用，`apply` 由单个跨表事务改成按 key 逐个事务；`data-services.js` 不再在正式库升级时创建暂存表；`recover()` 顺手 `clear()` 老版本留在正式库里的 `restore_*` 行。**代价：导入的原子性从「全成或全不成」降为「每个 key 原子」**，中途崩溃会留下部分 key 已更新的状态，靠 journal 只能恢复偏好设置与卡片键；导入本质是整表替换，重导一次即可覆盖，判断为可接受。**已由维护者用 235MB 备份实测：连续导入不再让存储持续增长，确认通过**。
- 2026-11-19 18:57（Asia/Shanghai）`2.9.148`（versionCode `407`）：补上角色卡文件夹与孤儿数据。改动：`local-files.js` 新增 `listCardFolders()`（按目录扫，不依赖 `inventory`，因为角色卡写盘从来没记账）与 `removeCardFolderFiles(folder)`（只删文件、不删目录，桥对目录删除语义无保证）；`app.js` 的 `performDataHealthScan` 遍历时按 `chat_<scope>` 的 owner 判定孤儿聊天，另列出本机对不上任何 `storageFolder` 的目录，两类都进体检列表、`cleanable: true`、**只提示不自动删**；`cleanDataHealthItem` 增加 `purge-orphan-chats`（走 `deleteScopedStoredValue('chat', scope)`）与 `purge-card-folders`；`deleteCharacterData` 末尾挂 `removeCardFolderFiles(char.storageFolder)`，删卡即清本机文件。**未真机验证**。
- 2026-11-19 18:58（Asia/Shanghai）`2.9.148` 正式发布（本批唯一正式版，覆盖 139～148）：APK `7,959,517` 字节，回读 digest `sha256:db9826db306bd3d4…` 与本地一致；`SHA256SUMS-2.9.148.txt` 同传；标签 `v2.9.148` → `0f67f4f`；非 draft、非 prerelease。发布前线上 `latest.json` 为 `2.9.142 / 401`，需等同步轮次后复核为 `2.9.148 / 407` 并核对字节数与 SHA256。140～147 不单独发 Release。
- 2026-11-21 18:32（Asia/Shanghai）发布 `2.9.156`（versionCode `415`）：承接 `52147f8` 的全应用审计修复（U30-U38），本地仅做版本号递增与公告文案，未改其业务代码。**未覆盖已公开的 v2.9.155 资产**（同号不同内容会造成无法区分），按递增规则另发 156。本地构建 APK `7,971,805` 字节。真机验证状态：仅维护者本地构建，未做手机端回归。
- 历史 [2.9.117 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.117)，当前 [2.9.126 正式发布](https://github.com/YeGuiiiiii/rp-local/releases/tag/v2.9.126)。仍需 Android 真机验收。
- RFLinggg 于 2026-11-17 00:14（Asia/Shanghai）发布 `2.9.133`（versionCode `392`）：源码提交 `fe1edf9`，标签 `v2.9.133`，随后与 `origin/main`（`cda8123`）合并为 `e7fafb4` 再推送。发布采用维护者手动上传：`RP-local-2.9.133.apk` `7,926,651` 字节，SHA256 `489bdeab67feb8deaf0a390b2ffebc7782d66201ba5bf4d4cd9188b59865fd05`，附件含 `SHA256SUMS-2.9.133.txt`。
- `v2.9.133` 标签建立在合并前的 `fe1edf9`，该提交内的 `android-release.yml` 尚无「未准备则跳过」判断，因此 Actions 任务 `43905344676` 因缺少 `dist/RELEASE-2.9.133.md` 失败；正式发布由维护者手动上传完成，未依赖该任务。之后从包含保护步骤的提交打标签即可避免同类红叉，不移动旧标签。
- 2026-11-17 00:26（Asia/Shanghai）线上核对：`latest.json` 返回 `2.9.133` / versionCode `392`，SHA256 前 16 位 `489bdeab67feb8de` 与本地发布包一致，`checkedAt` 为 `2026-11-16T16:26:29Z`。未做公网完整下载与真机安装验收。
- 本轮改动集中在两处图片页面：图片管理（`web/assets/native/rphub-image-gallery.js`）与画廊（`web/assets/js/gallery-page.js`），版本 `2.9.127`～`2.9.133`。验证方式为包内字符串断言（`rphub-gal-tick`、`rphub-gal-exit`、`HOLD_SLOP`、`worldinfo-pager` 等）与本地/线上 SHA256 一致；多选、长按、批量存相册与删除**尚未**在真机逐项点击验证，由维护者自行安装试用。
- 交接提示：发布流程新增根目录 [RELEASING.md](RELEASING.md)（来自维护方，本次随源码提交）。其中「`android-release.yml` 仅允许手动运行」「`scripts/check-release.py` 发布前检查」两项与 `origin/main` 现状不符——主线上该工作流仍是 `on: push`（branches / tags）触发，且仓库内没有 `check-release.py`；按文中 `gh workflow run` 命令当前无法执行。需维护方补齐后再据此调整。
- 2026-11-17 12:32（Asia/Shanghai）发布 `2.9.135`（versionCode `394`）：修复 OpenAI 兼容生图接口下「重新生成」发两次请求。根因是 `captureImageFreezeEntry` 对 `data:` / `blob:` 地址一律不记（2.8.64 防死链），而 OpenAI 兼容接口常直接返回 base64，正文令牌顺序一变即被当作新图重发 POST。修法是新增会话内结果表 `recentImageResults`（键沿用 `imageFreezeKeysOf`），生成完成与重新生成成功时各记一条，重渲染先查固定表再查此表；`blob:` 地址不复用以免裂图。验证方式：包内断言 `recentImageResults` / `recallRecentImage` / blob 排除分支存在；真实接口的调用次数需在服务商后台核对，尚未验证。
- 2026-11-20 13:20（Asia/Shanghai）更新源码 `2.9.151`（versionCode `410`，提交者 `qq1049323397`，U19）：修复超长对话（224.3 MB 现场备份样本：`18,677` 条聊天 / `9,328` 轮 + 单条 `96.33 MB` / `11,185` 节点经典记忆）在正常生成结束触发自动记忆提取或手动点击「补录记忆」时，因手机常驻堆已达 `662~703 MB` 且单次记忆保存执行多份整树克隆、生成 `6,581 万字符` 全表 `storageContentKey` 指纹字符串并整包读写回读 IndexedDB 与本地文件而引发 WebView OOM 白屏重载、记忆无法落盘的问题。1）`data-services.js` 为 `rp_hub_classic_memories_*` 引入与聊天同构的 4 MB 分块目录增量存储（`rphubMemory: 1`、`__rp_mem__:`，单块以内保持原数组格式不变），局部与尾部更新只写变化分块，提交后采用 `store.count` 核对分块而不反序列化拉回整包记忆，备份导出自动还原完整数组且保留未知扩展字段；2）`storageContentKey` 改为零大字符串分配的结构化哈希 + 长字符串有界缓存 + 节点属性浅邮票缓存，保留全部异常与原地篡改校验；3）`app.js` 将同批次并发生成的总结整合为单次提交、移除末尾重复保存并按需惰性克隆基线，同时修复同名向量模型切换 API 域名（如 `cdn.sta1n.cn` → `sta1n.ai`）后历史向量被判失效重算的问题。桌面隔离浏览器实测：`scripts/test-large-memory-storage.cjs`、`test-memory-load-recovery.cjs`、`test-memory-switch-timeout.cjs`、`test-memory-system.cjs`、`test-upstream-storage.cjs`、`test-high-floor-perf.cjs`、`test-release-notes.cjs` 等 12 项专项均通过；224.3 MB 现场样本在模拟接口下完整跑通逐轮总结 `5/5`、向量 `9328/9328`（既有 `9,324` 条同模型向量保留，仅请求新增/缺失 `4` 条）、二次压缩 `1/1` 全三阶段，32 个记忆分块仅写入变化的 `3` 个单块、提交后分块正文回读 `0` 块且零崩溃。本次仅提交源码与更新公告，个人备份与录屏未入库；尚未由原签名维护者打包发布 APK，Android 真机表现仍待安装验证。
- 2026-11-17 16:40（Asia/Shanghai）更新源码 `2.9.137`（versionCode `396`，提交者 `qq1049323397`）：修复高楼层（3,099 层 / 215 MB 聊天 + 9.84 MB 记忆样本）下点击展开思维链、设置页切换叙事视角、删除对话三处卡顿。1）`saveData` 增加 `saveChat` 控制，切换叙事视角、预设、人设与世界书等纯配置保存不再顺带克隆并全量重写聊天与记忆；2）`data-services.js` 分块大小改为零分配遍历估算，按 `revision:seq` 缓存已提交分块基线，支持等长单块局部更新与含无 `id` 系统消息的前缀增量写入，展开思维链改为 300 ms 防抖并按需渲染/缓存步骤；3）`compareAndWriteStoredValues` 与 `commitStoredValueBatch` 提交后对聊天改为核对目录与各分块键计数，不再反序列化回读整份历史，内部不可变克隆体复用 `storageContentKey` 指纹，聊天列表与 UI 面板改用稳定 `key` 并修正初始 20 条窗口删楼边界。桌面隔离浏览器实测：`scripts/test-high-floor-perf.cjs`、`test-chat-storage.cjs`（含 `--file-bridge`）、`test-chat-delete.cjs`、`test-upstream-storage.cjs`、`test-release-notes.cjs` 均通过；265 MB 现场备份样本实测切换视角 `0` 块聊天读写（`42.4 ms`）、展开思维链点击响应 `10.0 ms`、删末尾消息分块写入由 `113` 块降至 `1` 块且分块正文回读 `0` 块（界面更新 `55.2 ms`，3,098 条聊天与 1,442 份 UI 快照完整保留）。本次仅提交源码与更新公告，尚未由原签名维护者打包发布 APK，Android 真机高楼层表现仍待安装验证。
- 2026-11-16 打包验证：APK `7,918,459` 字节，SHA256 `0f1d48d30018b5b7aa263f104116a7df352bb39f001d886adfa4e6203d9f1cd6`；与 GitHub `2.9.116` 正式包及历史 `0.1` 包证书相同，签名检查通过。`check-apk.py --version 2.9.117` 校验包名、版本、192 个网页文件、5 档图标、v2/v3 签名及无重复资源；本版全量测试 **68/68 通过**。三处更新服务未提交改动不纳入；未安装 Android 真机。

## 已完成

未另注提交号的修复均在 **`a91d1f5`**，测试源码随同提交。认领与协作规则在根目录 `AGENTS.md` 和 `CONTRIBUTING.md`；后续维护者请先检查本表，不重复实现已划去项目。

- ~~生图接口尺寸及返回格式兼容：支持明确尺寸、留空使用服务端默认、相对 URL、base64/data URI；错误不自动重发。依据：`scripts/test-image-providers.cjs`。~~
- ~~聊天导入部分失败会留下半份分支数据：分支聊天与目录批量提交，普通 JSONL 保存成功后才更新界面。依据：`scripts/test-chat-import-atomic.cjs`。~~
- ~~记忆提炼标签格式变化会拆不出条目并丢失可见结果：兼容标签属性/引号/未闭合边界，无匹配时保留原文草稿。依据：`scripts/test-memory-extract.cjs`。~~
- ~~角色封面大图/超长图处理失败可能破坏卡片：限制最长边、处理失败保留旧图，避免原图转 base64 和旧上传覆盖新卡。依据：`scripts/test-cover-upload.cjs`。~~
- ~~测试脚本绑定维护者电脑上的 Playwright 绝对路径：统一经 `scripts/playwright.cjs` 加载，支持本地解析或 `RPHUB_PLAYWRIGHT_PATH`。依据：生图、聊天导入、记忆提炼、封面与批量选择专项均通过。~~
- ~~生图任务返回 `failed` 但带 ID 时把失败占位端点当图片显示并可能进图库：失败时不设置图片地址；图库仅收录完成/历史恢复状态且能解码的图片。依据：`scripts/test-image-providers.cjs`、`scripts/test-gallery-capture.cjs`。~~
- ~~批量选择测试仍假定世界书固定显示 100 项：更新为当前 125 项行为。依据：`scripts/test-resource-batch.cjs`。~~
- ~~默认页面缺少世界书翻页入口，200 条以后的条目无法翻阅：补齐已有分页控件，移除失效的滚动追加逻辑。依据：`scripts/test-settings-resources.cjs` 实际翻至第 6 页、编辑第 1107 条且保持 1200 条总数。~~
- ~~默认页面未挂载更新提醒组件，检查出新版却没有弹窗：复用现有组件和弹窗阻挡条件。依据：`scripts/test-update-notice.cjs`、`scripts/test-update-settings.cjs`。~~
- ~~云端恢复只比较角色卡而漏掉不同聊天：继续比较聊天和分支的哈希，有差异才进入现有恢复事务，不改云端格式。依据：`scripts/test-cloud-backup.cjs` 使用保存后完全相同的卡片，修复前明确漏恢复聊天，修复后恢复并保留下载失败回滚。~~
- ~~U10 已确认的两处图片引用滞留：删卡/筛选/更换列表图片后释放旧头像地址；下载适配脚本在地址撤销时释放 Blob 缓存，进行中的下载继续完整读取。修复提交 **`074328a`**；`scripts/test-import-memory.cjs` 覆盖 6 轮 PNG 导入/删除、搜索返回和两种下载点击。~~
- ~~U13 已复现的记忆模式按钮零宽度：经典和默认布局中的基础/增强按钮明确设置宽高，修复 **`cf53e38`**。Chromium 97、98 与当前 Edge 均通过触摸切换、说明按钮、键盘切换及模拟向量补录保存。源码修复已完成，手机安装回测单独保留在 U13。~~
- ~~U18 已复现的记忆未加载却显示空列表、补录反复请求，以及二次压缩保存/计数报错：源码 **`5577661`**。经典和玥玥布局各七项回归通过；原手机与截图中 149 的代码差异继续留在 U18，不以桌面验证代替。~~
- ~~U19 超长楼层巨型记忆（96.33 MB / 11,185 节点）生成后自动提取或手动补录触发 OOM 白屏重载、记忆无法录入，以及同向量模型换域名误判失效：经典记忆 4 MB 分块增量存储、零大文本哈希指纹、批次合并提交与同模型跨域名向量保留。依据：`scripts/test-large-memory-storage.cjs` 及桌面隔离复测；原签名打包与真机验证留在待处理表。~~

## 待处理或待证实

- U53 排查：**Codex，`codex/ui-variable-investigation`，2026-11-29，基线 `87693f4`**。用户提供伊利希恩原卡及 2.9.158 副模型变量分析截图，报未定义字段 `1n1t14l1z3d` 等；先核对原卡、实际请求、接口回复与校验边界，再确定修复位置。不将字段自动改名，不修改私人原卡，不因前次发布授权直接发布新包；现场副模型原始回复尚缺。
- U53 结果：原卡 21 个初始字段、说明及 49 条正则导入保留；用真实 `v2.9.158` 前端与当前 160 在离线浏览器对照，输入混淆开关两种状态下，副模型出站字段均正确，正常回复可更新并渲染；按截图构造的异常字段原样进入校验，报错且保留旧状态，随后正常回复可恢复。请求、响应和校验未发现字母转数字代码；但未取得现场当前变量、请求与原始回复，不能断言由模型或中转站改名，也不能排除现场旧状态带入。保留待证实，不以模拟回复代替现场归因。
- U54 原卡兼容：**Codex，`codex/ui-variable-investigation`，2026-11-29，关联 U02/U50**。伊利希恩直接读取 `parent.document`/Vue 获取本楼立绘状态、监听宿主发送附加环境骰池并注入历史界面管理脚本。对照实测同一 PORTRAIT_STATE 在 158 生成 1 个立绘节点且骰池监听已安装；160 下为 0 个，提示未连接，骰池因隔离拒绝父页面访问而未安装。**已复现，未修复**，与 U53 截图 158 的字段异常分开。待设计限定当前卡/分支/消息的只读消息与发送前接口，再适配卡内脚本；不恢复父页面全权访问。历史界面恢复流程、原手机与真实图片地址另验。
- U54 新方向认领：**Codex，`codex/ui-variable-investigation`，2026-11-29，基线 `1d48fed`**。用户明确纠正为“正常游玩最高优先级，隔离次要”，授权兼容优先并考虑放开宿主访问；本条取代上一条“不恢复父页面访问”的方案限制。先恢复游玩页面的旧卡宿主联动，保留独立页面样式、正则归属、分卡存储和现有消息来源校验；编辑/工坊预览继续隔离。先写失败回归，再用原卡验证真实发送附骰、立绘及 A→B→A，不以事件监听已安装代替玩法验收。放开直接宿主访问后不再承诺任意脚本完全不跨卡，不通过盲目删除全局状态或重写私人原卡补救；此次不直接发布更新。
- U55 追加认领：**Codex，`codex/ui-variable-investigation`，2026-11-29，基线 `5b3f102`**。U54 原卡真实发送复测发现文风过滤删除 `state_sync` 状态 JSON 字符串之间的逗号，`[{"character":"10_sln","tag":"selena_outfit_01"}]` 被写成缺逗号的无效 JSON，立绘解析失败。先用实际生成链回归复现，再将现有文本保护扩展至完整/未闭合 `state_sync` 块；正文文风过滤及显式匹配标签的卡内隐藏正则继续生效。不改原卡字段、数据格式或真实接口配置。
- ~~U54/U55 源码修复：**`20312cf`，Codex，`codex/ui-variable-investigation`，2026-11-29**。正常游玩页面恢复同源宿主访问，旧骰子/立绘/发送监听继续运行，预览仍隔离；保留正则归属、普通样式分离、分卡存储及消息通道/来源校验。同源后过滤宿主原始 storage 事件；退出页面只调用该页面自己创建的普通运行对象的 dispose 并删除同一对象，避免骰子残留“已安装”标记阻止切卡后重装，不删除宿主对象或猜测共享状态。state_sync 隐藏状态加入原有文本保护，修复文风过滤删逗号导致 JSON 无效。~~
- U54/U55 验证：改前父页面访问、历史模板访问、发送监听三项明确失败；隐藏状态 JSON 损坏、页面退出未清理各先观察失败再修复。最终专项 **28/28，页面错误 0**；最终全量 **86/86**，结果 `verification/card-compat/suite-final/results.json`。网页/流式编译、资源检查（202 文件、0 错误）、JS 语法与差异检查通过；资源检查因缺 jszip 跳过旧 APK 基线比对，未冒充已比包。
- U54 原卡验收：实际导入伊利希恩原卡（原文件逐字未变），回车/点击的实际 HTTP 请求均带一份合法环境骰池，四次 A 卡发送为四个不同包；立绘节点显示、变量更新、历史恢复只读/返回最新、A→B→A、改玩家名重建后发送均通过，B 卡不附骰。图片和模型接口用离线响应，未发计费请求、不声称外部原图地址可用。首轮配置重建揭示运行对象清理问题；历史恢复测试曾误等原卡不存在的 dice-send，改查原卡已有只读状态后通过，没有改私人原卡迎合测试。
- U54 Android：Android 15 只读隔离模拟器、实际 WebView 同组原卡玩法通过，页面错误 0，截图已查看。安装的是已发布 160；由于 APK 本地资源绕过 CDP 请求拦截，通过本轮测试会话的启动脚本替换 core-utils/data-services 为当前源码，其他网页和原生桥保留。此结果证明 Android 宿主下本次脚本可运行，**不是新 APK 验收，也不是用户原手机/iPhone 验收**。首次模拟器缺 system path、原卡测试被启动公告遮挡、先前仍载入旧脚本的失败均保留在排查记录；未改产品绕过测试。模拟器已关闭。
- U54/U55 交付边界：源码已推分支，**未合并 main、未改版本号、未打包或发布更新**。本方案按用户优先级允许直接宿主访问，主动注入父页面样式或全局配置、没有 dispose 的任意脚本仍可能跨卡影响，不能声称强权限隔离。已被旧版过滤坏的历史 JSON 不自动重建；U53 数字化字段来源仍待原现场请求/回复，未混为本次已修。详细证据 `verification/card-compat/验证结果.md` 与《卡片隔离与宿主接口.md》。
- U54/U55 清理：已确认测试进程结束、模拟器和转发关闭、新临时目录绝对路径及用途。删除 `D:\RP-Hub-tests\card-compat-20261129-temp` 被自动审批以 `blocked by policy` 拒绝，未给更具体理由；未重试或绕过，17 个辅助文件合计 69,383 字节暂留，未清理原卡、签名或原 QA 数据。
- U53/U54 证据：`verification/ui-variable-investigation/{排查结果.md,results.json,reproduce.cjs}` 及两版截图（忽略目录，不提交私人原卡）；两版最后一轮页面错误均为 0。首轮 Playwright 的 serviceWorkers 屏蔽脚本在隔离页面报错，撤下测试设置后重跑通过，未改产品。此次只排查和记录，软件源码、版本号及正式更新均未改，未重跑全量或手机验收。
- U53/U54 清理：测试进程结束，确认完整路径后的 `D:\RP-Hub-tests\ui-variable-161-temp` 删除被自动审批以 `blocked by policy` 拒绝，未给更具体理由；未重试或绕过，约 492 字节测试日志暂留。

- ~~U52 源码：**Codex，`codex/card-isolation`，2026-11-29，基线 `537e1d8`，修复 `936481d`**。用户已授权新赛事及横幅、长聊天补录性能、六项回归修正、主要贡献者说明，并在验证后沿用原签名封包上传。红花铃最高贡献说明、上游来源与其他署名已同步到 Git 和软件；尚未取得赛事主帖，外部按钮准确标为“灯塔活动专区”，未伪造赛事原帖。源码与隔离模拟器验收如下，原手机现场另验。~~
- ~~R14 发布：**Codex，`codex/card-isolation`，2026-11-29，源码/标签 `c1e8f8a`**。2.9.160 / 420 已沿用原签名发布；主线、标签、两个 GitHub 正式附件和软件内更新源均已回读核验。实际更新控制器确认 418/419 可取得 420，420 显示当前版本。~~

- ~~U51 隔离复审源码：**Codex，`codex/card-isolation`，2026-11-28，基线 `13a8c77`，修复 `3c9ad9c`**。修复同卡多个页面存储不同步、缓存页面重开读取旧存储两处问题；启动前读取当前状态，写入/删除/清空同步到同卡同分支页面并触发 storage 事件，预览和旧批次不参与。删除不再需要的 snapshot 状态分支，保留旧 UI 只读适配与玩家原始数据。~~
- U51 验证：缓存旧值明确复现；同步测试修正自身参数错误后，撤下同步处理确认失败，恢复后通过。最终全量 **80/86**，跨卡专项 **26/26、页面错误 0**；390/1280 截图已查看，构建/资源/语法/差异检查通过，历史 APK 比对缺 jszip 跳过。六项仍为 `test-competitions`、`test-release-notes`、`test-settings-resources`、`test-memory-pressure`、`test-ios-web`、`test-ui-polish`，失败位置与 U50 一致，压力与 iOS 不按“旧测试”忽略。详见 `verification/card-isolation-review/验证结果.md` 与 `suite/results.json`。
- U51 待发版：**未合并 main、未改版本、未封包上传**。正式更新前仍需处理/分类六项失败及实际卡片、Android 保存重开与覆盖升级回测；原生桥接口限制沿用 U50。测试进程结束，本轮新临时目录与重复截图清理被自动审批以 `blocked by policy` 拒绝，暂留，未绕过。

- ~~U50 源码：**Codex，`codex/card-isolation`，2026-11-28，基线 `0784384` / 2.9.159，修复 `75b6e05`**。正文/开场/正则美化/新旧 UI 与工坊预览共用隔离边界，保留卡内样式脚本；宿主互动校验当前角色、分支、来源窗口和运行批次，切换撤销旧卡权限与临时外观。卡内存储按角色/分支分开并沿用完整备份通道；内置生图规则同时识别全局归属，保留玩家已有全局配置和同名角色规则。~~
- U50 验证：`test-card-isolation.cjs` 先复现后修复，最终 **24/24**（含 A→B→A、分支、旧 UI 原文、存储重开、预览、伪造/旧来源、角标、动态高度、100vh、配色与宿主生图）；390/1280 截图已查看，错误 0。完整备份增加卡内状态往返断言，通过母版 118→本地→母版。全量 **80/86**，六项失败为 `test-competitions`、`test-release-notes`、`test-settings-resources`、`test-memory-pressure`、`test-ios-web`、`test-ui-polish`，保留既有缺口；配色断言在未修改 159 副本复现，Java 更新策略用现有英文路径别名通过。最后生图补丁后重跑跨卡专项、图片/历史图片、界面边界、三皮肤配色与高楼层性能均通过；网页/流式构建、196 文件资源检查及差异检查通过，历史 APK 比对缺 jszip 跳过。详见 `verification/card-isolation/验证结果.md` 与《卡片隔离与宿主接口.md》。
- U50 待现场：关联 U02，尚无用户具体问题卡；直接访问父 DOM/Vue/IndexedDB 的旧脚本需要适配，旧全局存储不猜测归属或盲目删除。本轮未改原生桥接口、未做 Android/iOS 真机测试，不能声称完整恶意代码隔离；**未合入 main、未改版本、未打包发布**。
- U50 清理：测试均已结束，核对路径后的本轮临时目录/重复证据清理被自动审批以 `blocked by policy` 拒绝；`D:\RP-Hub-tests\card-isolation-temp`、`verification/card-isolation` 的重复输出及用于基线验证复制的图标暂留，未换方式绕过。

- ~~U49 源码：**Codex，`codex/mascot-visibility`，2026-11-28，基线 `0784384` / 2.9.159，修复 `db80a09`**。现代皮肤外观增加独立“人物装饰”开关，保留原有默认显示；关闭后保留现代布局、皮肤配色、当前页面、玩家头像与数据，统一停用启动、页面互动、公告、更新与导入导出人物图。选择跨皮肤、重启及完整备份恢复保存；皮肤预览、应用图标和署名保留。~~
- U49 验证：新增 `test-mascot-visibility.cjs` 先复现缺少开关，后验证即时显隐、对白清理、布局/角色/分支/正文/草稿/玩家头像保留、日夜、弹窗、首屏、备份往返和跨窗口同步通过。网页与流式构建、资源检查、语法和差异检查通过；390/1280 宽两套现代皮肤截图已查看，独立界面审查 `ship`。全量 **78/85**；`test-competitions.cjs`、`test-release-notes.cjs`、`test-settings-resources.cjs`、`test-memory-pressure.cjs` 四项在未修改的 159 基线均复现失败，另三项为 WebKit/FFmpeg 缺失及 Java 中文路径问题，未声称全绿。报告 `verification/mascot-visibility/验证结果.md`。检测器缺失；临时目录清理被自动审批拒绝，暂留。仅提交源码分支，**未合入 main、未改版本、未打包发布，Android 真机待验证**。

- U48（`qq1049323397`，基线 `d10deed` / 2.9.158，**仅推源码 `2.9.159 / 419`、未打包 APK / 未发 Release / 未真机复测**）：
  1. **低存储空间局部驱逐反杀本地副本与自动找回**：`web/assets/js/local-files.js`、`web/assets/js/data-services.js`、`web/assets/js/app.js`。当主库 `RPHubDB` 因低空间驱逐丢失 `rp_hub_characters` 等核心键而随后被运行页写入零散设置/新聊天时，`initialize()` 不再把残缺主库误判为全量替代而调用 `call('remove', file)` 删除本地存活记忆/角色卡/分支副本；改为优先从 `个人数据/角色卡索引.json` 与 `inventory` 自动补回主库缺失记录（保留主库既有新聊天不倒退）并提示用户，同时 `initDB()` 主动静默申请 `navigator.storage.persist()`。
  2. **残缺备份导出拦路闸**：`web/assets/js/app.js` 在 `exportAllData` 与 `performDailyAutoBackup` 新增 `inspectBackupReadiness()`，当主库缺失 `rp_hub_characters`、当前角色记忆处于 `classicMemoryLoad.status === 'error'|'loading'`/`__rpMemoryLoadSkipped`、或库内缺少当前角色记忆正文时直接拦截并提示，不再默默产出缺卡/缺记忆残档。
  3. **导入前空间预警与底层 `indexedDB.open` 报错翻译**：`scripts/stream-import/storage.mjs`、`scripts/stream-import/worker.mjs`、`scripts/stream-import/client.mjs`、`web/assets/js/stream-import-ui.js`。追踪并安全关闭 `openStagingDbs` 暂存连接；`recover()` 在无未完成提交标记时对损坏/打不开的暂存库容错降级不锁死冷启动；`formatStorageError` / `translateImportError` 将 `Internal error opening backing store for indexedDB.open.`、`QuotaExceededError` 译为明确清理空间中文提示；`navigator.storage.estimate()` 预判低空间时展示琥珀色提醒。
  4. **补录记忆幽灵 `2/2` 假进度与向量总数跳变**：`web/assets/js/app.js` 抽取 `resolveClassicTurnMessage` 与 `hasClassicSummaryTurnContent` 同源判据，扫描待补录轮次时跳过无有效正文的空轮（含空内容与仅未闭合 `<think>` 吞掉正文的异常轮），不再将其计入 `summary`/`vector` 分母，消除每次点击重复显示假进度及分母收缩 2 条的现象。
- U48 验证与发布状态：构建（`build-stream.cjs` / `compile-ui.cjs` 59 组件 / `check-resources.mjs` 196 文件 0 错）通过；桌面无头 Edge + 模拟桥/模拟接口实测新增专项 `scripts/test-eviction-backup-recovery.cjs`（5/5 通过）、真实 230.38 MB 备份只读补录核验（19,057 楼层 / 1,928 条记忆，API 请求 0 次、跳过 2 轮空正文、0/0 结束），既有存储/备份/记忆/审计套件 `test-storage.cjs`、`test-chat-file-recovery.cjs`、`test-backup-recovery.cjs`、`test-large-memory-storage.cjs`、`test-memory-load-recovery.cjs`、`test-memory-switch-timeout.cjs`、`test-memory-system.cjs`、`test-memory-extract.cjs`、`test-stream-character-library.cjs`、`test-audit-repairs.cjs` 10/10 全通过，2.9.159 公告与版本号打开无错；`test-release-notes.cjs` 仍停在 U43/U44 既有基线断言（第 99 行赛事入口首屏可见）。详情见 `verification/2.9.159-驱逐丢档与导入补录修复报告-20261128.md`（未入库）；**本轮仅推送源码，未打包 APK、未发 Release、未做 Android 真机低空间复测**，待持有原签名的维护者打包 `2.9.159 / 419` 并回测。

- ~~U47 源码：**Codex，`codex/skin-isolation`，2026-11-27，修复 `50f85dc`，换行整理 `d303f02`**。按用户确认将默认广场恢复为 `https://rphforum.zeabur.app/`，首次打开和重进共用该地址。仅修改源码，暂不重新发布；已发布 2.9.158 中地址不变。~~
- U47 验证：在线入口专项新增断言先复现 nanami 地址不符，修改后 `test-online-gesture.cjs`、`test-ui-boundaries.cjs` 通过，覆盖首次打开、再次进入、原站帖子路径与查询参数保留、长按拖动/取消/返回、360/390/1280 宽度。隔离浏览器使用受控网页响应，未声称外网站点在线或真机验证；JS 语法和最终差异检查通过。

- ~~U46 源码：**Codex，`codex/skin-isolation`，2026-11-27，修复 `53ae6b5`**。设置页顶部改为标题/人物与按钮两列排布，装饰按实际宽度缩放，人物缩小并与按钮对齐，页头由 142 压到 88 像素。仅影响有返回入口的设置首页，保留完整装饰与固定返回入口。~~
- U46 专项：新增布局检查先复现装饰截断、未对齐和 142 高度，修复后玥玥/冬至日夜 × 360/390/768/1280 共 16 组通过。三皮肤返回、草稿、阅读位置、分支、生成中单次请求等专项通过；网页/流式编译、资源检查、差异检查通过。截图及报告位于 `verification/settings-header/`，已检查手机及桌面效果。本地 8766 预览已确认提供新 CSS；未打包发布，真机另验。
- U46 清理：清理本轮重复截图的请求被自动审批以 `blocked by policy` 拒绝；截图、D 盘测试临时目录暂留，未绕过。
- U46 全量：本轮首次 **77/83**，包含测试中途仍假设经典布局有插画设置首页的 `test-chat-return.cjs` 定位失败，修正该测试后完整专项重跑通过。其余五项仍为 U45 记录的公告首项、赛事首屏、公告弹层后续阻挡、旧配色断言与 iOS 镜像超时；复测合计 **78/83**，未声称全量通过。

- ~~U45 源码：**Codex，分支 `codex/skin-isolation`，2026-11-27，修复 `785d2c6`**。按《皮肤导航返回聊天方案-20261127.md》保留聊天进入设置的来源，设置首页、详情、记忆、缓存、备份、用量及关于页共用“返回聊天”。普通返回逐级回到原聊天，返回后清理本次导航记录；删卡或分支变化清除失效目标。复用原聊天视图与阅读位置恢复，遵守弹窗、导入和备份任务保护。~~
- U45 验证：`test-chat-return.cjs` 修改前明确复现返回角色目录，修改后通过；覆盖三套皮肤、设置内实际切肤、角色/分支/正文/草稿保留、长正文回翻位置、空聊天、删卡、弹窗和备份锁定、真实发送流程中的延迟模拟响应（仅一次请求）。390/1280 宽截图与三皮肤详情截图已检查，滚动设置后入口仍可见。`test-back-navigation.cjs` 30 轮逐级返回及 Android 桥脚本布尔值测试通过；JS 语法、网页/流式编译和资源检查通过（196 文件、59 脚本、108 引用、15 别名、0 错误；历史 APK 对比因缺 jszip 跳过）。
- U45 全量：`node scripts/test-suite.cjs` **78/83**；五项与 U44 记录一致：`test-competitions.cjs:140`（公告首项）、`test-release-notes.cjs:99`（赛事首屏）、`test-settings-resources.cjs`（旧公告断言后未关闭弹层）、`test-ui-polish.cjs:164`（配色断言）、`test-ios-web.cjs:108`（模拟文件镜像超时）。必要报告与截图保存在 `verification/chat-return/`。本轮只提交源码，未合入主线、未打包发布；Android 实际系统返回及 iOS 真机待验证。
- U45 清理：本轮临时输出及缓存位于 `D:\RP-Hub-tests\chat-return` 和 `D:\RP-Hub-tests\chat-return-temp`。必要证据已复制保留，测试进程已结束；已核对目标路径的递归清理被自动审批以 `blocked by policy` 拒绝，因此暂留，未尝试绕过。

- ~~U44 源码：Codex，分支 `codex/skin-isolation`，提交 **`426277e`**。按已确认的《皮肤收拢方案-20261127.md》将人物表现归到皮肤配置。经典默认显示原版书本与 RP HUB 加载页，公告、更新、导入导出及缺省头像不再显示玥玥；玥玥与冬至保留对应人物，切回经典清除问候和互动。保留有效皮肤选择，首屏直接读取，不因旧迁移标记缺失重置。~~
- U44 验证：新增 `test-skin-isolation.cjs` 先复现经典启动仍显示人物，修复后通过；覆盖首次/无效选择、缺旧迁移标记、三皮肤首屏/重开/日夜、无人物首屏请求、切换保留草稿/角色/正文、等待/公告/更新/失败重试。经典、皮肤日夜、启动、流式导入恢复、更新提醒专项均通过；实际恢复备份后应用保存的皮肤。390/1280 宽截图已查看。网页与流式构建、196 文件/59 脚本资源检查及差异检查通过；历史 APK 逐字节对比缺 jszip 跳过，设计检测器缺失。
- U44 全量：首轮 **73/82**；适配经典无人物与中性公告标题的三项测试、使用现有 D 盘英文构建别名后第二轮 **77/82**。剩余 `test-competitions.cjs:140`、`test-release-notes.cjs:99`、`test-settings-resources.cjs` 为既有公告顺序/赛事首屏断言及弹层未关闭；`test-ui-polish.cjs:164` 为旧配色断言；`test-ios-web.cjs:108` 等待模拟文件镜像超时。五项均在修改前 `8721281` 隔离副本复现，iOS 新旧源码均重新准备资源后核对。报告、汇总和失败日志保存在 `verification/skin-isolation/`。只提交源码分支，未合入主线、未构建/发布 APK、未触碰更新源；Android 强制结束/覆盖升级与 iOS 真机待验证。
- U44 清理：本轮测试与基线副本统一位于 `D:\RP-Hub-tests\skin-isolation-temp`。测试进程已结束，必要结果已保留；校验完整路径后的递归清理被自动审批以 `blocked by policy` 拒绝，临时副本暂留，未绕过限制。本地预览单独位于 `D:\RP-Hub-tests\skin-isolation-preview`，仍在运行。

- U43 文案纠正（2026-11-27，`87159ed`）：根据作者确认，明确“玥玥角色形象与相关皮肤由本地版作者原创设计，属于本地版新增内容”，删除易误解的“上游作者背书”，保留源码来源及许可条件。JS 语法、实际公告数据读取与原创说明断言、差异检查通过；仅修改公告文字，未重新打包发布。

- ~~U43 公告来源说明：**Codex，分支 `codex/license-announcement`，修复 `a0f5f2f`，基线 `c48e96e`**。公告首项明确 STA1N156 / RP-Hub 及增强版来源、CC BY-NC 4.0、玥玥为本地界面修改及既有许可入口。网页编译与资源检查通过；Edge 隔离浏览器在经典 390×844、手账 1280×900 下验证公告、两处本地文件读取、无横向溢出与页面错误。根目录、网页和 Android 协议正文忽略换行格式后一致。简要报告及两张截图位于 `verification/license-announcement-20261127/`。~~
- U43 验证边界：原 `test-release-notes.cjs --behavior-only` 停在“两个赛事入口须首屏同时可见”的断言，未声称公告全套通过；设计检测器缺失，未形成检测结论。只提交源码分支，未合入主线、未构建或发布 APK、未改软件更新源，Android/iOS 真机另验。U42 的增强版补丁、安卓外壳和部分素材授权来源仍待补证。

- ~~U42 文档与分发：AKkzzzz，`ae6068b`。核对上游正文，补齐网页及客户端许可与第三方署名。build-stream、compile-ui、check-resources、iOS 资源准备和 Android 装配夹具均通过。~~
- U42 权利来源待补证：增强版 2.8.80 / 2.8.118 APK 中独立新增的补丁、安卓外壳，以及部分供图、贴纸和宣传图所用第三方素材，应由维护者补充原作者、授权范围及可核对的出处。

- U41：AKkzzzz，`ff33ad4`。广场 PNG / JSON 导入保留作品 ID。Chrome 已验证实际导出的 PNG 经角色库保存和切换后，延迟返回的 130 token 仍计入原卡。隔离广场已验证断网重传去重、未报告用量跳过。已通过网页构建。Android 正式包及真机验证待发版。

- U40：AKkzzzz，分支 `feat/rph-square-domain`，修复 `3b83fb4`。首次打开和重新进入万相广场均指向 `https://rphub.nanamirui.eu.cc/`。Android 按 HTTPS 主机名分发新旧广场链接，保留深链。已运行 `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、`node scripts/test-online-gesture.cjs` 与 `node scripts/test-ui-boundaries.cjs`，均通过。Chrome 手机视口实测从在线入口两次加载新站，Android smali 已组装为 DEX。待签名新版在 Android 真机上核验广场入口及深链。

以下项目除已注明认领者外均为**待认领**；认领时填写维护者和分支，不要同时修改同一入口。

| 编号 | 项目与当前证据 | 下一步所需 |
| --- | --- | --- |
| U39 | **手机输入法遮住预设批量移动分组及人设编辑。** Codex，分支 `codex/mobile-editor-keyboard`，基线 `8039700`，修复 **`1a9c92e`**。分组弹窗复用通用壳，按键盘上方高度收缩；设置页滚动当前输入框，浏览器和 Android 采用同一可用高度。两布局专项 **10/10**，Android 15 系统键盘验证通过；原签名 **2.9.157 / 416** 已合入主线、正式发布并同步软件更新，见 R11。 | 原报告手机覆盖安装及其输入法现场另验。完整回归的五项基线失败见下方记录。 |
| U25 | **导入写到一半时取消，会留下部分新数据，原角色卡仍在目录里但正文读不到。** 隔离 Edge 在第一条正式记录提交后触发取消，复现旧目录、已覆盖的配置和 `StorageDataError` 同时存在。2.9.147 将写入拆成独立事务，`scripts/stream-import/client.mjs` 在替换目录前已删旧卡正文，恢复只处理偏好、名场面和本次暂存卡。界面仍显示「已取消，原数据已恢复」。 | 验证取消、磁盘写入失败、强制结束进程三个场景。保留原角色卡及其索引、聊天和记忆，直到新数据提交成功。真机上的文件副本能否补救待测。 |
| U26 | **云端恢复写完数据后报失败，界面停在 100%。** 模拟云端的现有用例已读回新聊天，界面仍显示「操作未完成，请重试」，未重开。`web/assets/js/cloud-backup.js` 在导入结束后仍拿正式库清理暂存，正式库连接已关闭，暂存表也已迁入独立库。 | 覆盖完整恢复、正式写入前失败、部分提交、重开恢复四条路径。清理失败的提示应反映实际写入状态。 |
| U23 | **完整备份漏掉自定义生图接口，并把其密钥恢复到了默认站点。** 2.9.154 正式 APK 在 Android 15 模拟器复现。自定义接口另存于 `个人数据/生图接口.json`，完整 JSON 未收集该文件，却保存了当前接口的 `settings.imageGenKey`。清空测试安装再导入后，名称、地址、模型、尺寸和选中项均未恢复，默认站点读到了自定义接口的测试密钥。同一安装导入会保留它已有的接口，容易掩盖问题。 | 先明确接口资料和密钥的备份规则。覆盖从旧备份、干净安装和已有接口三种恢复场景，并验证密钥始终和所属接口配对。 |
| U24 | **改完默认站点生图密钥立刻创建备份，可能导出旧密钥。** 2.9.154 正式 APK 在 Android 15 模拟器复现。界面和独立接口文件已更新，完整 JSON 仍直接读取尚未完成自动保存的设置库。确认保存落库并重开后再导出，备份包含新值。 | 验证改完立即导出时使用最新配置。设置保存失败时，避免提示备份已包含新设置。 |
| U27 | **软件自己导出的名场面备份可能超过导入上限。** 导出把同一列表同时写为 `sf_moments_db` 和 `SakuraMomentsDB`。导入只使用一份，却把两份都计入上限。隔离 Edge 模拟 32 MiB 单条上限，17 MiB 名场面导出后直接导入报超限，去掉一份兼容副本的对照组能导入。 | 保留兼容性，按实际恢复的副本计量。增加应用自身导出再导入的用例。 |
| U28 | **画廊长按首张图进入多选，松手时又取消选中。** 隔离 Edge 用鼠标按住超过 450 ms 复现。长按定时器已选中照片，松手产生的点击再反向切换一次。 | 覆盖鼠标、触屏、滑动取消和键盘点击。 |
| U29 | **画廊批量删除失败时，照片也从当前相簿消失。** 模拟本地单张删除失败，提示「已删除 0 张，失败 1 张」，但列表计为 0，退出再进相簿后该照片重新出现。`web/assets/js/gallery-page.js` 按请求删除的清单过滤界面。 | 模拟一批内成功和失败混合，保留失败项及其图片计数，核对 Android 和网页路径。 |
| U30 | **全应用审计：存储内核、本地文件桥与体检扫描一致性缺陷。** `qq1049323397`，分支 `hh/audit-fixes`，基线 `20542b5`，源码修复 **`52147f8`**。修补 `saveCharacterLibrary` 未回写 `storageFolder`/`uuid`、`compactDatabase` 并发写与中断恢复、`rememberChunkBaseline` 缓存槽位挤占、`pendingMirrors`/`mirrorFailed` 记账、记忆墓碑误落角色卡目录、体检漏检旧 `auto_backup_*` 及空目录死循环、以及临时诊断/夹具 `localStorage` 键污染磁盘与备份导出；桌面隔离回归 `test-audit-repairs.cjs`、`test-backup-recovery.cjs`、`test-storage.cjs` 通过。 | 仅推送源码，未发版；Android 真机压测与实际压缩存储恢复仍待实机验收。 |
| U31 | **全应用审计：流式恢复大记忆上限、旧快照清理、ZIP 导入回调覆写与重复申请读取令牌。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。`storage.mjs` 豁免 `rp_hub_classic_memories_*` 的 `maxCollectionBytes`；`client.mjs` 无暂存库时跳过无谓建库删库；`stream-import-ui.js` 修复 `purgeLegacyKeys`（补 `force: true` 与 `__ls__:`）、重复提示块及 `resolveUrl` 懒申请路径；`app.js` 修复 ZIP 导入 `request.onsuccess` 覆写 `putStoredRecord` 与预发废票；桌面回归 `test-upstream-features.cjs`、`test-backup-recovery.cjs`、`test-audit-repairs.cjs` 通过。 | Android 真机大备份两趟 `prepareBackupFileRead` 与 ZIP 导入现场另验。 |
| U32 | **全应用审计：API 超时/SSE 保活、用量统计密钥越界与向量缓存双发请求。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。`api-utils.js` 过滤 SSE 保活注释、落盘 `timeoutMs`、限制保活总时长并标记 `__rpEmbeddingCacheHit`；`runtime-services.js` 改用 `meta.apiKey` 避免主站密钥泄漏到副站余额查询、规范化 `/v1/embeddings` 路径并在缓存命中或零 token 时跳过余额轮询、补齐 `replaceEscapedHtmlParagraphs` 与 `saveImage` 提示；`rphub-embedding-cache.js` 区分读库失败与网络失败不再双发请求并补齐 LRU 与定时器清理；桌面回归 `test-audit-repairs.cjs` 通过。 | 真实中转站长时间思考流与实际扣费日志另由线上环境核对。 |
| U33 | **全应用审计：对话生成状态机死锁、生命周期清理与 Android `window.confirm` 自动确认风险。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。修复 `regenerateMessage`/`generateResponse` 提前返回未复位 `isGenerating`、`deleteMessage` 部分回滚、真实 IME 组合输入、`freezeGeneratedImagesExplicit` 过早锁定、`quickApiProviders` 占位项、`applyProviderModelMemory` 误覆写 `slot4`/`slot5`、`runMemToolsDiag`、`memTools` 副记忆重索引与置顶过滤、角色/分支删除残留键、未中止后台控制器、`pagehide` 刷新保存与导出 `saveData`；Android 原生壳下将画廊/图库/向量缓存的危险 `window.confirm()` 改走应用内确认弹窗。 | Android 真机输入法组合输入与多卡高频切换另验。 |
| U34 | **全应用审计：原生注入脚本与子页面污染（`character/`、`novel/`）。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。给主应用专用原生钩子加顶层窗口守卫并从 `web/character/index.html`、`web/novel/index.html` 移除无关主应用脚本；修正 `character/index.html` 脚本顺序及 `novel/index.html` 的 `onversionchange`；修复 `sakura-features.js` 的 `openDB` 连接泄漏与经典外观残留、`rphub-image-gallery.js` 现代皮肤监听风暴与原生 `.索引` 孤儿清理、`rphub-image-vault.js` 相对 URL 与失败态、`web-error-early.js` `<template>` 误判与 `download-hook.js` UTF-8 解码。 | 真机验证子页面内嵌打开、画廊清理与错误兜底页表现。 |
| U35 | **全应用审计：双布局模板漂移、缺失图标与主题 CSS 权重冲突。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。补齐 `RPShellIcons` 缺失的 4 个图标（`PackageCheck`/`ListTodo`/`BellRing`/`FileText`）；修正 `app-shell.css` `--gray-0`、`chenyue-theme.css` 用 `:where(:not([data-ui-skin="classic"]))` 保持 `(0,2,0)` 权重不压制吸血鬼/冬至皮肤；`RPHubThemeKit` 监听 `rp-ui-theme-change`、跳过现代布局冗余观察器并补 `applyRecolor` 尾随队列；同步经典与现代双布局遗漏控件。桌面回归 `test-theme-packs.cjs`、`test-classic-skin.cjs`、`test-chenyue-theme.cjs`、`test-worldbook.cjs` 通过。 | 真机深浅色切换与各皮肤渲染另验。 |
| U36 | **全应用审计：iOS 桥接缺口与更新入口误显 `.apk` 下载。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。`ios/Resources/ios-bridge.js` 与 `ios/Sources/RPViewController.swift` 补齐 `copyText` 剪贴板桥与不区分大小写的 `openLighthouse` 协议校验；`app-shell.js` 的 `UpdatePanel`/`UpdateNotice` 在 `rplocal:` iOS 环境下改为提示前往发布页获取新版，不再展示无效 `.apk` 下载按钮；`test-ios-bridge.cjs` 通过。 | 需 macOS / Xcode 与 iOS 真机编译运行验证（本机无 WebKit 与 Xcode）。 |
| U37 | **全应用审计：构建检查脚本硬编码清理。** `qq1049323397`，分支 `hh/audit-fixes`，源码修复 **`52147f8`**。清理 `scripts/check-resources.mjs` 的维护者个人路径硬编码并补充 `assets/themes/` CSS 校验、自动建输出目录；移除 `scripts/build.ps1` 过时程序集加载。`node scripts/check-resources.mjs` 0 错误通过。 | 仅脚本静态验证；Windows 完整 APK 构建由打包维护者另验。 |
| U38 | **全应用审计遗留：Android 原生 Smali 底层问题（待 APK 打包维护者处理）。** 本轮未手改 `android/smali/`。审计已确认：`MainActivity$18.smali` 在 Android API < 30 误用 `WindowInsets.CONSUMED`（API 30 新增）可能崩溃；`MainActivity$5$1.smali` 缺少 `access$8` 存在死路径风险；`MainActivity$8.smali` 的 `onJsConfirm` 直接自动点确定（Web 侧高危弹窗已改走应用内确认弹窗缓解）；`MainActivity$6.smali` 本地文件桥需复核规范化路径越界检查及 iframe 子帧桥暴露；`android/assets/` 含 41 个约 3.65 MB 过时种子文件（打包时会被 `finalize-apk.py` 剥离）及未使用的 `OfficialUpdateWatcher`/`PatchEngine` Smali。 | **待认领**；需持有 apktool / 原签名及 Android 低版本/真机测试环境的维护者单独修改并真机验收。 |
| U19a | 148 截图启动停在“读取角色卡目录”，另报告打开备份失败。**Codex，分支 `codex/startup-storage-investigation`**，基线 `cb18a0a`（150），认领 `76af724`。已复现旧格式角色卡迁移被固定 64 MiB 上限阻断；修复已随 2.9.152 公开，65 MiB 卡迁移保留正文和扩展字段通过。截图中的持续等待尚未直接复现，原手机覆盖升级待验证；完整修复随 2.9.153 自动更新候选一并提供 |
| U19b | 超长楼层（18,677 楼 / 96.33 MB 记忆）生成后或点击补录记忆白屏重载、记忆不录入。**`qq1049323397`，2.9.151 已于 2026-11-20 发布，versionCode `410`**；桌面隔离浏览器合成回归及 224.3 MB 现场备份模拟接口三阶段补录验证通过（32 分块仅写 3 块、回读 0 块、9,324 条同模型向量跨域名保留） | 报告手机覆盖升级后的实际生成、补录与内存表现待验证 |
| U19c | 同一用户在 `2.9.151` 用群备份插件导出后恢复失败，提示“名场面数据超过 32 MB”，导入档位为 64 MB。**Codex，分支 `codex/startup-storage-investigation`**。已确认 `prepareExtras()` 固定 32 MiB 总量；修复随 2.9.152 公开，33 MiB 名场面在 64 MiB 档恢复通过，并会包含在 2.9.153 自动更新候选中 | 自动更新源切至 2.9.153 后，请原报告手机重新导入；未取得原手机复测结果前保留现场待验证 |
| U20 | 记忆补录后“用量统计”看不到请求。**Codex，分支 `codex/startup-storage-investigation`**；确认记忆专用总结请求绕过统一计量入口，向量请求已有独立计量。修复已随 2.9.152 公开：总结请求标记为 `summary`，模拟补录后“记忆系统”筛选可见模型记录，并会包含在 2.9.153 自动更新候选中 | 自动更新源切至 2.9.153 后请反馈者确认补录请求是否显示 |
| U21 | 快捷面板“输入混淆”开关会随非 Gemini 模型选择整块消失，用户找不到开关。**Codex，分支 `codex/startup-storage-investigation`**；对比 2.9.151/152 模板后确认开关未被删除，而是与 Gemini 抗截断共用同一个 `v-if`。2.9.153 候选拆开显示条件：混淆开关常驻，抗截断仍仅 Gemini 显示；浏览器回归验证非 Gemini 可见/可切换，Gemini 下两个选项都可见 | 2.9.153 正式发布和更新源切换后，确认反馈者能找到并使用该开关 |
| U22 | 补录期间若当前回复仍在生成，补录会等回复结束后继续；阶段行却笼统显示“等待中”，容易误以为任务卡住。**修复提交 `ca555e5`，已随 2.9.154 正式发布并同步软件内更新源**；端到端回归确认等待时的提示和回复结束后的继续流程，模拟 API 请求 1 次、未调用真实接口。公网完整 APK 与正式包一致，实际更新控制器核验通过。全量测试 `64/78`，其余失败见 R09 验收 | 报告者设备覆盖升级及现场复测 |
| U18 | 记忆仍在备份中但页面显示“还没有记忆”，并反复补录后报 API 超时。**Codex，分支 `codex/memory-display-backfill`**，基线 `394b593`（2.9.148），源码修复 **`5577661`**。只读备份确认主线 46 条、分支 49 条；已复现启动跳过后缺少恢复入口、无基线时循环请求，以及二次压缩变量错误；桌面回归通过，已随 `200176b` 合入主线和 150 正式版，软件内更新已下发（R07） | 用户截图为 2.9.149，Git 当前未提供该版源码；需核对 149 差异并在原手机验证覆盖升级后的恢复显示与补录。接口本身是否超时仍取决于现场网络及服务 |
| U01 | 云端恢复停在“比对角色卡”：现场未复现；卡相同漏恢复聊天另已修复，不能据此关闭卡住问题 | 当时版本、进度与网络情况；继续核对下载/正文读取超时 |
| U02 | 正文样式跨页污染、增强模式按钮失效：模拟全局样式可影响其他页面，现场原因未确认；U50 已提交共用隔离及 24 项桌面验证 | 仍需报告者问题卡和异常消息、原设备回测；不能用合成卡验证替代现场归因 |
| U03 | 迁移后重新补录向量：配置一致的完整模拟迁移通过 | 现场 JSONL 和迁移前后记忆配置，核对模型/地址/原文指纹 |
| U04 | 完整备份插件数据超过 localStorage 配额：容量失败与回滚已复现 | 原始备份与键大小；保真迁移方案，不删除未知插件数据 |
| U05 | 摄像头/缺口挡住左上角按钮：已定位原生窗口/缺口处理 | 原生调整及对应 Android 真机验证 |
| U06 | 聊天丢失的全部现场原因及聊天/UI/记忆整体一致性：只完成聊天分支批量提交 | 现场备份及操作顺序；整体事务仍需单独设计和验证 |
| U07 | 已存入的“额度不足”旧图、浏览器导入图片只保留部分：失败任务不再入库，但无法从缩略图安全判断所有旧图片 | 原始图片/备份；服务若将错误内容作为成功图片返回，需其响应样本，不能靠颜色/尺寸删图 |
| U08 | APK 历史参考包/签名依赖私有环境；缺口、文件权限、覆盖升级、崩溃恢复不可由桌面浏览器代验 | 维护者打包及对应真实设备验证 |
| U09 | 测试仍有 Playwright 以外的本机依赖：两个脚本的 JSZip 路径、两项原生测试的构建目录别名 | 后续统一 JSZip 本地依赖与原生工具路径；不能把本轮 Playwright 路径修复说成全新电脑可直接运行全部检查 |
| U10 | 重复导入后内存占用增长：**Codex，分支 `hh/compatibility-maintenance`**；两处图片引用滞留已由 `074328a` 修复，手机现场整体占用仍待证实 | 新版 APK 上记录连续操作及闲置后的内存；区分角色数据增加、解码峰值、浏览器缓存与其他滞留，不能凭桌面通过关闭现场问题 |
| U11 | 快速导入→删除当前角色→立即再导入时，测试曾出现记忆“基线已被其他操作修改”，新卡留在库中但未激活；等待自动保存后未再出现。**待认领** | 独立复现并检查导入、删卡与自动保存交错；不能把测试中的等待当作产品修复 |
| ~~U12~~ | ~~旧图库测试仍等待“查看第 1 张图片”按钮。`6acd34e` 将定位改为现有“第 1 张图片”，保留打开、下载和其他原有行为断言；`test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs` 全部通过。~~ | 155 全量 79/79 通过，Android 15 模拟器实际图片读取、触屏长按松手保持选中和原生删除亦通过。 |
| U13 | 录像确认是记忆页“增强模式”点不动，并非正文引用跳转。**Codex，分支 `codex/memory-webview97`**，基线 `0e7d005`，源码修复 **`cf53e38`**；旧核心实测为空按钮宽度 0，补宽高后触摸与向量补录均通过。修复已收入 134 原签名 APK，正式发布状态见 R04。截图/录像及设备个人信息未提交 | 用原报告手机覆盖升级 134 后确认模式切换、向量模型入口及实际 API 补录。安装包已准备不代表手机现场已验证 |
| U14 | 向上翻历史消息触发重新生图：**Codex，分支 `codex/history-image-no-autogen`**，基线 `0297c07`，修复 **`3e1b349`**。134、135 原代码均复现；修改后滚动和重开历史不发生成请求，手动重生成一次、续写新增图片和新回复自动生图通过。已随 `2561065` 合入主线，136 原签名 APK 正式发布及软件内更新验收通过 | 报告手机覆盖安装与实际回翻待验证；首轮全量 65/70，后续 136 检查见 R05，U12/U15 五项旧失败保留 |
| U15 | 会话图片表跨不同消息复用结果：**源码修复 `6acd34e`**。先复现第二站请求缺失及切 V5 仍取 V4.5；会话复用改按角色/分支、消息主身份与当前接口及请求条件匹配，保留手动重生成和历史不自动扣费。两项原有生图用例与全量 79/79 通过，已收入 155。 | 模拟接口验证通过，用户手机真实生图接口和计费现场另验；未回退 135 的防重复请求功能。 |
| U16 | 云端恢复在 684.8 / 703.8 MB 失败：**Codex，分支 `codex/release-2.9.136`**，基线 `0297c07`，源码修复 **`8c1a650`**，已收入 136 正式版及软件内更新。先前只读核验确认最后一份聊天为 154,152,567 字节，大小及 SHA-256 正确，均衡档 128 MiB 限制触发位置与现场精确吻合；现已改为逐条解析、暂存，保留大小、哈希和整体失败回滚 | 135,305,927 字节模拟聊天在默认档完整恢复，七项失败保护通过；原报告手机的备份恢复与内存条件仍待现场确认，发布见 R05 |
| U17 | 更新后无法切换角色卡，截图出现“记忆读取超时已跳过”提示：**Codex，分支 `codex/card-switch-memory-timeout`**，基线 `11ff074`（137，包含 136），源码修复 **`a9d154f`**，已随 `2d184c9` 合入主线和 138 正式版，软件内更新核验通过。录像确认 136 的“进入对话”持续显示“正在切换”；原代码复现启动跳过后 `MemoryNotLoadedError` 及目标记忆读取无限等待，现已修复这两处阻塞 | 启动跳过/启动超时/目标卡超时、界面点击、分支、迟到结果及真实冲突保护回归通过，全量 68/73（U12/U15 五项旧失败）。原手机实际切卡和底层记忆读取无响应原因仍待确认，发布见 R06 |

## 2026-11-21 生图设置和完整备份（U23 / U24）

- 以 GitHub 正式版 `v2.9.154`（`ca555e5`）为基线。隔离 Edge 和 Android 15 模拟器使用虚构配置。模拟器使用正式 APK 写出 JSON，再调用应用的导入处理流程。手机真机和系统文件选择器待验证。
- 五项高级生图参数通过重开和干净安装恢复测试。原签名覆盖升级 `2.9.153 → 2.9.154` 保留高级参数和自定义接口。保存完成后导出的默认站点密钥可在干净安装正常恢复。
- 上轮全量执行 64/78 通过。补齐输出目录和 FFmpeg 后另有 2 项单测通过。其余 12 项包含旧图库、生图入口和存储断言，以及云备份、WebKit 启动超时。详细记录位于 `D:\RP-Hub-tests\20261120-image-backup-154\测试记录.md`。

## 2026-11-21 仓库代码复查（U25～U29）

- 修复认领：**Codex**，分支 `codex/backup-gallery-repair`，基线 `e8c045d`，范围 U23～U29。先验证正式库写入可以完整回滚，同时保留独立暂存库。随后处理云端恢复收尾、生图设置往返、名场面计量及画廊交互。

- 源码修复 **`7f9becc`**，旧暂存库测试适配 **`782dc2f`**。以下为发布前修复记录；后续已随 155 合入主线并发布，正式验收见 R10。待处理表保留 Android 真机与系统文件选择器的现场验收，不把桌面文件桥或模拟器当作原手机结果。
- U25：正式记录、旧卡正文删除和提交标记放在同一事务，读暂存时逐条取出。取消、偏好写入超限时保留旧卡正文、目录、聊天、记忆和偏好；提交前中断重开恢复旧状态，提交后本机文件写入失败则保留恢复记录，重开继续写入新数据。修正旧卡迁移不传进度回调时未推进记录序号的问题，保留共享主库连接，内部提交标记不写入本机文件。
- U26：导入组件统一负责暂存收尾，云端恢复不再去正式库查删暂存表。`test-cloud-backup.cjs` 完整恢复通过；`test-cloud-long-chat.cjs` 验证 **135,305,927 字节 / 516 条**聊天恢复及 7 种下载、校验或内容失败时原聊天保留。失败清理断言已迁往真实独立暂存库，没有删掉原断言。
- U23 / U24：手动与自动完整备份收集最新设置和全部生图接口（含选中项），新包的兼容 `imageGenKey` 只放默认站点密钥；设置或接口保存失败时导出报错。接口配置通过浏览器独立库、Android 文件桥两条路径恢复；快照在导入时消费，后续启动不会拿旧快照覆盖新编辑。未知设置字段保留。旧包只有 `imageGenKey` 时无法判断归属，保留现有接口资料，不把不明密钥注入默认站点；干净安装需重新填写该旧密钥。
- U27：名场面只按实际选用的兼容副本计量，保留导出兼容副本。模拟 32 MiB 限额下，17 MiB 名场面使用应用真实导出、导入组件往返通过。
- U28 / U29：长按松手产生的点击只抑制一次，后续点击、键盘和触屏仍可用，滑动取消长按；批量删除只移除实际成功项并更新计数，失败照片保留。混合成功、失败以及鼠标、触屏、键盘专项通过。
- `scripts/test-backup-recovery.cjs` **10/10 场景通过**：取消、超限、提交前后重启恢复、名场面往返、浏览器与文件桥接口往返、保存失败、长按和混合删除。另有旧卡迁移、角色卡存储、聊天存储、历史原版备份往返、记忆与 iOS 网页测试通过。中断用例为模拟恢复现场后的页面重载，不等同 Android 杀进程测试。
- 最后一轮完整回归 **70/79 通过**。其后 `test-stream-import.cjs`、`test-stream-limits.cjs` 适配独立暂存库后通过（包括 340 MiB 文件暂存和实际 32 MiB 恢复）；`test-update-notice.cjs` 单独重跑通过；`test-update-policy.cjs` 改用同一仓库的 D 盘英文路径别名后通过，原失败为 Java 解析中文工具路径异常。合计 **74/79 用例已有通过结果**，不写成一次全量通过。
- 剩余 5 项：`test-gallery-materials.cjs`、`test-shell.cjs` 仍查找旧按钮名「查看第 1 张图片」，`test-workspace.cjs` 复用后者；`test-image-providers.cjs`、`test-image-relays.cjs` 仍查找旧「添加生图接口」按钮，前轮跟随现有入口后的深层失败已登记 U15，本轮未扩大到图片结果复用修复。原始失败保留。JS 语法 **135/135**（本次检查 `web/assets/js` 与 `scripts`，含新增脚本）、发布预检 **6/6**、更新同步单测 **7/7**、流式资源构建、UI 编译、`git diff --check` 通过。
- 测试 TEMP / TMP、浏览器临时目录、Python 缓存及 Java `java.io.tmpdir` 均指向 D 盘；未使用真实接口密钥和个人备份。最终全量结果位于 `D:\RP-Hub-tests\20261121-backup-gallery-fix\final-suite\results.json`，复测结论以本节为准。
- 清理状态：已确认本轮测试进程全部结束，并核对待清理绝对路径；自动审批策略仍拒绝删除 D 盘临时目录，连单一固定 `tmp` 路径的删除也被拒绝。因此本轮缓存、截图和测试路径别名尚保留，没有改用其他方式绕过删除限制。

- 基线为远程 `main` 的 `e8c045d`，应用代码与 `v2.9.154` 一致。复查覆盖网页应用的存储、角色卡、聊天、记忆、图片、设置、备份和导入，以及 Android 文件与更新、iOS 桥接、发布与镜像脚本。网页自动化运行在隔离副本。复现用合成数据。
- 重新运行完整回归，**66/78 通过**。JS 语法 **151/151**、发布预检 **6/6**、镜像同步 **7/7**。十二个失败用例中，云备份已落实为 U26。图库 `test-gallery-materials.cjs` 和 `test-shell.cjs` 只替换测试中的旧按钮名后通过，`test-workspace.cjs` 复用 `test-shell.cjs`。U28、U29 来自独立交互复测。
- U15 的两个生图用例换到现有的下拉新增入口后，分别复现第二站没有新请求、V5 仍只读到前一次 V4.5 请求。保留原编号。两项数据库连接关闭、三项旧暂存表断言继续保留。iOS 预览先生成网页资源再重跑，能进入软件，随后等待角色卡文件镜像写入时超时，需在 iOS 模拟器核对。
- U25 的复现点是第一条正式记录提交之后。U26 已从数据库读回新聊天，失败发生在最后的暂存清理。U27 使用应用的完整备份导出与实际导入组件。各项真机复测状态保留。

## 2026-11-20 启动与空记忆排查（U19）

- 截图明确为 148，不作为 150 修复无效的证据。完整本地报告 `D:\大模型用\rp\outputs\启动与空记忆-排查-20261120.md`；本轮仅排查、登记，未改产品代码或另发版本。
- `readCharacterDirectory()`（`data-services.js:832`）对旧数组调用 `stageEntries()`；`scripts/stream-import/client.mjs:22` 给单张卡固定 64 MiB 上限。虚构 70,015,855 字符卡在 148 和 150 均于“读取角色卡目录”阶段明确报超限、未就绪。只证明此路径有确定的软件缺陷，未把它冒充截图那次无错误提示的持续等待。
- 之前 423,613,592 字节原备份只读统计：20 张卡，三卡 UTF-8 JSON 为 67,726,483 / 69,673,070 / 70,015,855 字节，均大于 67,108,864 字节。最大封面 PNG 42,575,478 字节，其中 39,840,591 为文本块、2,732,697 为像素压缩数据；读取开销不能仅归为手机硬件。尚未确认这份备份就是新截图用户的，也未确认设备是否仍为旧数组格式。
- 使用同一隔离小存档、一条已存记忆：Edge 157 上 148/150 的目录与旧数组启动均成功；模拟持久跳过记忆后，148 打开记忆页仍为 0，150 恢复为 1。150 在实际 Chromium 98.0.4695.0 上的两种格式也能启动；路径名称 `chromium97` 不代表实际版本为 97。未调用真实计费接口。
- 导入关闭主库确实可令直接复用旧连接的测试报错，但普通实际启动后续读取可重开，不能据此认定为本次现场根因。备份失败仅有转述，缺错误与入口；原手机覆盖升级、运行环境和记忆工具存储诊断仍需现场提供。未清除用户数据，未据桌面结果关闭本项。
- 本轮 TEMP/TMP 和 Java 临时目录指向 `D:\RP-Hub-tests\20261120-startup-investigation`；只留虚构复现脚本和简要 JSON 证据。产品未变，不重跑此前已有 11 项失败的全量测试，也不宣称全量通过。
- 本轮日志及空临时目录的删除被自动审批以 `blocked by policy` 拒绝，无具体原因；123 字节浏览器日志和临时目录暂留，未绕过删除。用户原备份、图片及签名未改动。

## 2026-11-19 记忆显示与重复补录（U18）

- 认领 **`2a886f1`**，修复 **`5577661`**，基线 **`394b593`**。Git 直连失败后，通过 GitHub Git 数据接口读取十个缺失提交和 48 个文件对象，逐一验证真实 Git 对象摘要，再建立工作分支；保留 139～148 的已有改动。没有改写主线或正式版本号。
- 用户备份只读解析：当前主线 46 条记忆、分支 49 条。主线的 126 个来源消息编号都能在原聊天中找到；正常路径可显示，未发现这份备份的记忆已经被清空。未向真实 API 发送备份、密钥或聊天。
- 根因复现：启动持久跳过记忆后，内存列表仍为空，没有恢复读取入口，页面却显示“还没有记忆”；手动补录先请求总结、后取得保存基线，基线缺失时返回未写入，外层再次扫描同一轮并继续请求。本地即时模拟接口分别观察到 10 次、9 次请求，旧代码仍未写入；随后接口若超时就进入截图中的失败提示。无法据此断定现场网络为何超时。
- 修复：打开记忆页或手动补录前共用一次有时限的恢复读取；读取失败展示真实状态和重试入口，不当作空记忆，不请求生成；已有基线冲突不自动替换视图。读取按角色/分支代次核对，迟到结果不能污染新作用域。生成前检查加载状态，保存基线失效或冲突后结束补录，保留原记录。
- 同一路径的二次压缩另外复现两处上游错误：先报 `sourceIds is not defined`；补回来源集合后报 `Assignment to constant variable`。恢复来源集合并区分提交结果与完成计数后，五条来源压为一条、未知扩展仍留在来源树，再次补录不重复请求。
- `node scripts/test-memory-load-recovery.cjs`：经典布局与 `RPHUB_TEST_SKIN=chenyue` 各 **7/7**，覆盖跳过后打开页面、直接补录、持续读取失败、目标卡超时后重试、读取期间切卡、保存冲突停止、二次压缩落盘与不重复处理。模拟读取超时由 20 秒缩至 500ms；不是手机耗时测量。读取失败的生成请求为零，真实接口未调用。
- 使用备份实际的 46 条记忆和原消息编号，在隔离浏览器中将聊天正文替换为测试文本，模拟启动跳过：打开记忆页后恢复 46 条，跳过标记清除；原数据与未知扩展未改写。原有 `test-memory-switch-timeout.cjs` 的三个场景及整套记忆相关检查通过。
- 最终 `node scripts/test-suite.cjs`：**63/74**，11 项失败均在未修改的 `394b593` 中逐项复现相同位置。六项存储/恢复失败：`test-character-storage.cjs`、`test-cloud-long-chat.cjs`、`test-cloud-backup.cjs`、`test-stream-character-library.cjs`、`test-stream-import.cjs`、`test-stream-limits.cjs`；分别涉及连接关闭、旧暂存表查询或恢复加载事件。五项图片入口失败：`test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs` 找不到查看图片按钮，`test-image-providers.cjs`、`test-image-relays.cjs` 仍期待已被上游调整的添加接口按钮。本轮不修改这些用例或相关产品行为，不声称全量通过，也不据旧入口失败关闭 U15 的模型复用问题。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、修改 JS/CJS 语法和 `git diff --check` 通过。构建流式导入资源无额外变化；编译后的界面随源码提交。测试临时文件、基线副本、截图、缓存及 Java 临时目录均在 D 盘。尚未合并主线、打包、发布或在原手机验证。
- 清理受阻：核对绝对路径与用途后，自动审批以 **`blocked by policy`** 拒绝清理 `D:\大模型用\rp\.memory-repair-20261119` 及本轮两份测试录像，没有提供进一步理由。目录与录像暂留，未换用其他删除方式；用户原备份、源码和签名未删除。该目录中的 340MB 测试样本是既有 D 盘样本的硬链接，未额外复制其内容。

## 2026-11-19 记忆显示修复打包与发布（R07）

- 基于远程 `394b593`（148），包含 U18 修复 `5577661`；认领提交 `66573b4`。用户已授权发布与自动更新下发。版本使用 **2.9.150 / 409**，以便截图中的 149 也能升级；149 未提供源码，不声称收入其额外改动。
- 本地原签名打包及 `python -B scripts/check-apk.py --version 2.9.150` 通过：包名 `com.rphub.local`、193 个网页文件、5 档图标、v2/v3 签名及与历史 0.1 相同证书、无重复资源。APK **7,959,517 字节**，SHA256 **`ef9663174155c0760c20945f6369e83d9ed39eb228742f6186545b1309e28d91`**。
- 发布包重新执行经典/玥玥布局各七项记忆恢复回归，**14/14 通过**；更新公告、更新弹窗和更新控制器专项通过。发布预检 **6/6**、更新服务 **7/7** 通过；HTTPError 404 清理仍有 ResourceWarning，无测试失败。先前全量 **63/74** 及 148 基线同样失败的 11 项保留，未修改或禁用无关测试。
- 构建和测试 TEMP/TMP、缓存、Java 临时目录均在 `D:\RP-Hub-tests\20261119-release-2.9.150`。GitHub 正式发布、软件内更新源与原手机验收分别补录。
- 发布补录：源码 **`200176bebf4f8a0d087aa652f333bcb70b19a187`** 已合入 `main`，新标签 **`v2.9.150`** 指向相同源码；`python -B scripts/check-release.py 2.9.150 --latest v2.9.148` 通过。GitHub 于 **2026-11-19 23:24:27（Asia/Shanghai）**公开为最新正式版，非草稿/预发布，两份附件齐备。草稿附件完整回读后，大小和摘要与本地完全一致，再验证 150 / 409、v2/v3 和原签名证书；此前回读有网络超时，未因此跳过检查或覆盖旧附件。
- 服务器先启动现有服务下载，直连 GitHub 较慢；停止该次下载后，将同一份已回读的正式 APK、校验文件和 GitHub 正式元数据传至独立暂存目录。核对线上 `sync.py` 摘要与仓库一致，再以 `rp-updates` 用户调用原有 `sync.publish` 和 `inspect_apk` 完整校验，于 **23:26:44**切换到 **150 / 409**，未修改脚本或手写清单。服务随后重跑确认 `Release already mirrored: v2.9.150`，`Result=success` / `ExecMainStatus=0`，定时器 active；前次主动停止产生的 signal 日志保留。
- **23:27** 公网完整下载 **7,959,517 字节**，SHA256 **`ef9663174155c0760c20945f6369e83d9ed39eb228742f6186545b1309e28d91`**，与 GitHub/本地完全一致。公网包的包名、150 / 409、v2/v3 与原证书再次通过。实际 `createUpdater` 读取公网清单：**397（138）、407（148）、408（149 的对应序号）**均提示新版并给出正确下载参数；**409（150）**显示当前版本。只截获原生下载调用，没有代替手机安装。
- 服务器三份上传暂存副本已检查路径并清理，正式发布目录保留。本地对本次临时目录的清理被自动审批以 **`blocked by policy`** 拒绝，无更具体原因；`D:\RP-Hub-tests\20261119-release-2.9.150` 的截图、回读副本、缓存和临时辅助脚本暂留，未绕过拒绝。简要公网/控制器验证结果为该目录 `live-verification.json`。U18 原手机现场验证及 11 项基线失败继续保留。

## 2026-11-17 记忆超时后无法切卡（U17 / R06）

- 认领 `3b567f2`，修复 **`a9d154f`**，基于 `11ff074`，保留 137 高楼层改动。仅把已有 20 秒记忆读取上限放到启动/切卡/切分支共用的读取处，并统一接收加载结果；新增产品代码净增加 10 行，没有新增存档字段。
- 原代码首先在虚构数据上复现两处：启动已有 `rphub.memoryBootSkip=1` 后，离开当前卡的保存流程强制保存未加载记忆，抛 `MemoryNotLoadedError`；正常启动后目标卡 `readMemoryState` 不返回，`selectCharacter` 一直等待，当前卡不变且切换标记保持目标卡。
- 没有记忆基线时，离开只保存聊天/分支，保留库内原记忆；记忆读取超时后界面清掉上一作用域的记忆副本，不标成已加载，禁止空列表覆盖。已有基线的真实冲突仍按原规则阻止离开。迟到的读取仅返回其旧调用，不发布到新界面。
- `node scripts/test-memory-switch-timeout.cjs` 三种回归通过：启动持久跳过、实际启动超时、目标卡记忆不返回。使用真实存储保留记忆正文和未知字段，切卡后仍保存聊天；超时/迟到读取通过替换外部读取返回模拟，测试将原 20 秒计时缩为 80ms，不是手机真实耗时测量。另验证分支往返、实际点击卡片进入对话，以及两次真实记忆冲突均阻止离开、不覆盖外部已提交修改。
- `node scripts/test-suite.cjs` **68/73**。五项失败仍为 U12 的 `test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs` 等待“查看第 1 张图片”超时，以及 U15 的 `test-image-providers.cjs:148` 缺第二接口请求、`test-image-relays.cjs:119` 读到旧模型；无新增失败。导入切卡、记忆系统、137 高楼层性能、云端长聊天和历史图片保护专项均通过。网页编译、语法和差异检查通过。
- 138 本地打包及 `python -B scripts/check-apk.py --version 2.9.138` 通过：**2.9.138 / 397**，193 个网页文件、5 档图标、v2/v3 签名、与原 0.1 证书相同、无重复资源。APK **7,951,325 字节**，SHA256 **`eb631a72e7c1beb4beef0aaf550862293a7b771f54ee114d7a1c91bcec83f191`**。GitHub 发布、软件内更新及手机验收分别补录。
- 只读取用户视频/截图并在 D 盘抽帧；个人附件未入库。测试与构建的 TEMP/TMP/缓存及 Java 临时目录均在 `D:\RP-Hub-tests\20261117-card-switch-timeout`。没有清空用户记忆或聊天，尚无设备日志证明底层读取卡住的具体原因；本修复的已验证范围是记忆异常不再拖住切卡。
- 发布补录：源码 **`2d184c9`** 已合入 `main`，标签 **`v2.9.138`** 包含同一源码与最新发布规则；2026-11-17 **18:56:13（Asia/Shanghai）**GitHub 正式发布并设为最新版。草稿附件先回读核验，APK 大小、SHA256、2.9.138 / 397、v2/v3 和原签名证书完全一致。更新说明专项、Python 发布预检 **6/6**、更新同步 **7/7** 均通过，Python HTTPError 临时清理有 ResourceWarning，无失败。
- 本次更新源复用已回读的正式 APK、校验文件和 GitHub 正式元数据，经已有授权 SSH 传至服务器。核对线上 `sync.py` SHA256 与仓库均为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43` 后，以 `rp-updates` 用户调用现有 `sync.publish` 和 `inspect_apk` 完整校验/原子发布，未手改清单或替换服务脚本。18:56:41 完成；随后同步服务重跑确认 `Release already mirrored: v2.9.138`，`Result=success` / `ExecMainStatus=0`，定时器 active。
- 公网实际完整下载 **7,951,325 字节**，SHA256 **`eb631a72e7c1beb4beef0aaf550862293a7b771f54ee114d7a1c91bcec83f191`** 与 GitHub/本地一致。实际 `createUpdater` 读取公网清单：**395（136）、396（137）**均提供 138，原生下载参数的地址/摘要正确；**397（138）**显示当前版本，无下载请求。原生下载仅被测试截获，没有代替手机安装；结果保存在本次 D 盘目录的 `live-verification.json`。
- 服务器本次三份上传暂存副本已逐一校验路径并清理，正式发布目录保留。本地自动审批以 **`blocked by policy`** 拒绝临时文件清理，未给出更具体原因；本次 D 盘目录约 14.6 MB 的缓存、模拟截图、抽帧和回读副本暂留，没有绕过拒绝。个人原视频与截图保留。

## 2026-11-17 云端长聊天恢复与 136 打包（U16 / R05）

- 云端修复 **`8c1a650`**，认领 `48dca52`。长聊天复用已有 `BackupStreamDecoder` 及 `stageEntries`，逐条暂存；新增 `@noble/hashes 1.8.0` 增量 SHA-256，许可证随网页分发。全部下载、语法和大小/哈希验证成功后才进入已有统一提交流程；失败移除暂存，不更改云端格式与原备份。
- 不再将完整聊天限制为档位的集合大小，仍保留总量 1 GiB、档位的单条消息大小及既有完整性保护；角色卡和其他集合继续沿用原限制。下载阶段不再攒出完整聊天的 ArrayBuffer、文本和 JSON 副本，最终本地存储提交仍沿用现有聊天数组结构，不能据此保证任意手机内存足够。
- 新增 `node scripts/test-cloud-long-chat.cjs`，真实本地 gzip HTTP 服务发送虚构聊天。修复前默认档在 128 MiB 后报“云端数据大小异常”；修复后 **135,305,927 字节、516 条消息**完整恢复，首尾、正文长度与未知扩展字段保持。错误哈希、声明偏小/偏大、坏 JSON、坏 gzip、超大单条消息和非数组聊天七项均拒绝、原聊天保留且暂存清空。另禁止大聊天整份 Blob 转文本/字节，防止恢复旧复制路径。
- `node scripts/test-suite.cjs` 首轮 **65/71**，失败为 U12 的 `test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs`，U15 的 `test-image-providers.cjs`、`test-image-relays.cjs`，以及 `test-gallery-capture.cjs` 的已完成图片采集断言。后者独立重跑通过，未修改该测试或图库产品代码；剩余五项旧失败保留。不能写成全量通过。
- 长聊天、原有云端备份及发布说明专项重跑通过；`test-image-history.cjs`、更新提醒/设置、本地大文件导入随全量通过。网页编译、语法、差异检查通过；发布预检 Python **6/6**、更新同步 Python **7/7** 通过。同步测试另出现 Python HTTPError 清理 ResourceWarning，无失败。
- 原签名 APK **2.9.136 / 395** 已构建；`python -B scripts/check-apk.py --version 2.9.136` 通过：193 个网页文件、5 档图标、v2/v3 签名、与 0.1 原签名一致、无重复资源。大小 **7,947,229 字节**，SHA256 **`ceb60d4e89bb5384aff81f2aa7941dfa405c2ceb4dec1f572cb7b76ecd1be7aa`**。
- 本段只记录本地源码与包验证；GitHub 正式发布、软件内更新和手机现场状态须在 R05 后续补录。原报告手机覆盖安装、回翻与原备份恢复尚未验证。临时目录和缓存均在 D 盘，未操作用户真实图片接口或写入云端备份。
- 发布补录：源码 **`2561065`**、标签 **`v2.9.136`** 已推送；GitHub 在 **2026-11-17 14:26:47（Asia/Shanghai）**正式发布并设为最新版，两个附件齐备。从草稿重新下载 APK 和 SHA256 文件，大小、摘要、包名、2.9.136 / 395、v2/v3 签名及原证书一致。线上更新源另行验收，不以 GitHub 上传成功代替。
- 线上补录：服务器在 **2026-11-17 14:34:58（Asia/Shanghai）**从 GitHub 完整下载并通过现有 `sync.publish` 校验/原子发布，日志确认成功，未修改服务器脚本或手写清单。公网 `latest.json` 为 **2.9.136 / 395**；实际公网完整下载 **7,947,229 字节**、SHA256 **`ceb60d4e89bb5384aff81f2aa7941dfa405c2ceb4dec1f572cb7b76ecd1be7aa`**，与 GitHub 和本地包一致。
- 使用实际 `createUpdater` 连接公网清单：序号 **393（134）、394（135）**均提供 136，拦截的原生下载参数中地址/摘要正确；**395（136）**显示当前版本，无下载调用。只拦截原生下载，没有代装手机。简要结果保存在 D 盘本次测试目录的 `live-verification.json`。原手机覆盖安装和原备份恢复继续留在 U14/U16，不随发布项划去。
- 自动审批再次以 **`blocked by policy`** 拒绝本次临时目录清理，没有提供更具体理由；`D:\RP-Hub-tests\20261117-release-2.9.136` 的临时缓存、测试输出及回读副本暂留。未绕过拒绝，源码、签名及用户数据未删除；简要验证仍记录在本清单。

## 2026-11-17 历史图片误生成保护（U14）

- 修复提交 **`3e1b349`**，基于远程 `0297c07`，保留 135 既有改动。认领提交 `3b1f3e6`。
- 首先只读源码并使用虚构存储聊天和模拟图片接口，分别验证 134 与 135：旧图原本在渲染窗口之外，仅向上滚动加载就新增一次 `/images/generations` POST；固定开关开启，无手动重生成点击。
- 载入聊天时用 WeakMap 记录已有图片 token 数量，不增加存档字段。恢复已有图片的路径仍优先；历史 token 没有可用图片时显示缺图，不进入生成任务。手动重生成绕过保护，续写新增 token 和新回复保留自动生成。
- `node scripts/test-image-history.cjs` 修改前明确失败（历史滚动新增一次生成，期望零次），修改后通过：历史滚动和重开无新增生成、已有图片恢复、手动重生成一次、续写新增图片、新回复自动生图。只模拟外部接口，不请求真实计费服务。
- `node scripts/test-suite.cjs` **65/70 通过**。失败：`test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs` 仍为 U12 的图库按钮超时；`test-image-providers.cjs`、`test-image-relays.cjs` 在未修改的 135 基线也以相同断言失败，另列 U15。本轮新增专项、云端恢复、聊天存储和图片仓库专项均通过，不能称全量通过。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、修改文件语法及 `git diff --check` 通过，生成文件与基线无差异。测试 TEMP、TMP、工具缓存和 Java 临时目录均在 D 盘；未改用户聊天、云端备份或真实图片接口配置。
- 尚未合并、打包、发布或在报告手机验证。自动审批以 `blocked by policy` 拒绝批量清理测试目录，临时截图和输出暂留 `D:\RP-Hub-tests\20261117-image-history`；简要结果见工作区 `D:\大模型用\rp\outputs\翻历史误触发生图-排查与修复-20261117.md`，不含用户密钥与聊天正文。

## 2026-11-17 新版打包与发布验收（R04）

- 源码 **`fe7037b`**、标签 **`v2.9.134`** 已推送主线，保留基线 `e3ec581` 全部历史；本版只更新版本与说明，包含先前修复 `cf53e38`，保留 133 图片管理。
- APK 提交 **`fcdbf5b393b1ffd60c5b5b7bed5587a76b52086e`**，位于 `codex/download-2.9.134` 的 `dist/RP-local-2.9.134.apk`。已从 GitHub 重新下载，**7,926,651** 字节，SHA256 **`7a322c7aeff5a96515e334db4f0af7b8d1fb9ac2312712f0e403e9d0c5e6f2f7`**。
- `scripts/build.ps1 -Version 2.9.134` 通过，沿用原签名，证书 SHA256 **`568aa0e73a26d402bfb03e9061dbba1fd2d639265283bfce02dc3e7add06bdab`**；对回读包执行 `python -B scripts/check-apk.py --version 2.9.134` 通过：包名、版本、192 个网页文件、5 档图标、v2/v3 签名与无重复资源。
- 本版重新执行 `test-memory-mode-compat.cjs`（实际 Chromium 97）、`test-update-settings.cjs`、`test-update-notice.cjs` 均通过；发布预检 **6/6**、更新服务专项 **7/7**，`git diff --check` 通过。此前同修复全量 **66/69** 的三项 U12 未关闭，本轮未重跑全量，也未用桌面结果代替手机验收。
- `python -B scripts/check-release.py 2.9.134 --latest v2.9.133` 通过。Windows 首次因默认文本编码报错，设置 `PYTHONUTF8=1` 后通过；不是产品代码失败。所有构建临时文件、测试输出与缓存均在 `D:\RP-Hub-tests\20261117-release-2.9.134`，Java 同时设置 `java.io.tmpdir`。
- 历史阻塞：首次工作流启动因 GitHub CLI 未登录被拒绝；浏览器工具也因无法确认当前地址是否允许访问而停止。北京时间 **02:11** 两处仍为 133。随后向用户提供 GitHub 设备验证页面，用户完成授权，CLI 登录成功；没有读取或绕过账户凭据，没有重打包、移动标签或覆盖旧正式附件。
- `Publish verified Android APK` 从 `main` 手动运行：预检 **`43927546472` 成功**，正式发布 **`43927647786` 成功**。`v2.9.134` 已公开为正式最新版，两个附件完整；重新下载 APK 与校验文件，大小和 SHA256 与已验收包完全一致。
- 通过已有 SSH 启动 `rp-update-sync.service`，服务器自行读取 GitHub 最新正式发布并下载全部附件，未使用本地代传或手改清单。北京时间 **02:20:40** 同步完成，`Result=success` / `ExecMainStatus=0`，定时器保持 active；同步脚本未改动，SHA256 仍为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43`。
- 公网 `latest.json` 实测为 **2.9.134 / 393**，**7,926,651** 字节，SHA256 **`7a322c7aeff5a96515e334db4f0af7b8d1fb9ac2312712f0e403e9d0c5e6f2f7`**；从该清单地址完整下载，与 GitHub 正式包一致。再次执行 `check-apk.py --version 2.9.134` 通过，原签名、192 个网页文件及资源均一致。
- 使用实际 `createUpdater` 连接公网接口：安装序号 **375、376、385、392** 均发现 134，传给下载桥的版本、地址、大小与 SHA256 全部正确；**393** 显示当前版本。只模拟原生下载桥核对参数，没有在手机安装或请求真实向量 API。
- 发布与软件更新验收已完成，R04 划线；U13 手机现场验证与 U12 三项既有图库测试失败继续保留。此前阻塞记录保留作为过程证据，不代表当前仍需再次授权。

## 2026-11-17 旧核心记忆入口验收（U13）

- 只在默认布局和经典布局各两处按钮添加已有 `w-full h-full` 类，共四处；保留切换逻辑、帮助按钮、数据格式和请求逻辑，重编译 `main-render.js`。没有新增兼容层或修改用户记忆。
- 先运行基线 `0e7d005`：Chromium **97.0.4666.0** 的增强按钮实测 **0 × 32**，触摸超时，重现录像中的文字有反馈而模式不切换。Chromium **98.0.4695.0** 也复现相同问题。当前 Edge 原行为通过，排除了只改 UA 的伪旧核心测试。
- 修复后 `node scripts/test-memory-mode-compat.cjs` 在 Chromium 97、98 与当前 Edge 均通过，覆盖经典及玥玥布局。旧核心按钮宽度恢复 **154/153 px**；模式往返切换、说明按钮不误切模式、键盘 Enter 与设置保存通过。
- 同一专项删除 `window.structuredClone`，走真实应用的向量补录路径、模拟 `/v1/embeddings`，每套布局仅发一次请求且保存三维坐标。未使用附件里的密钥或真实计费请求；不能据此承诺某个第三方接口一定正常。
- 旧核心专项可用 `RPHUB_LEGACY_CHROMIUM` 指向浏览器可执行文件；不设置时使用测试环境的 Edge。依赖浏览器、临时文件、截图和输出均位于 D 盘。录像抽帧和基线复制等本次临时文件已清理，用户原附件保留。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、新增脚本语法及 `git diff --check` 通过。全量 `node scripts/test-suite.cjs` **66/69 通过**，失败仍为 U12 的 `test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs`，均等待“查看第 1 张图片”超时，没有新增失败。完整结果位于 `D:\RP-Hub-tests\20261117-memory-compat\suite\results.json`。

## 2026-11-17 发布维护验收（R03）

代码提交 **`c668815`**，基线 `e7fafb4`，已推送维护分支并合入 `main`：

- `python -B -m unittest discover -s scripts -p test_release_preflight.py -v`：**6/6 通过**。覆盖可发布标签、旧发布规则、未合入主线、校验文件串版、非法版本与稳定版回退。
- `python -B -m unittest discover -s scripts/update-server -p test_sync.py -v`：**7/7 通过**，Windows 与服务器 Linux 均执行。真实本地 HTTP 服务覆盖 503 恢复、最多三次尝试、404 不重试、截断响应丢弃重下和字节进度；下载失败或校验失败保留原清单及原包；原有慢下载和总时限测试保留。
- 修复前已观察到 503 不重试、截断响应返回残片等失败，再修改代码使其通过。已有一小时二进制时限和 65 分钟服务上限在本轮明确入库，没有覆盖现场已部署策略。
- GitHub `Check release maintenance`：分支任务 **`43909863096`**、主线任务 **`43910983170`** 均成功。以只读权限执行实际发布脚本，确认手动触发配置及现有正式包核验成功，没有上传/改写 Release。新版本草稿上传路径本轮未实际发包，避免制造测试正式版。
- Python 语法、工作流 YAML 与 `git diff --check` 通过。`git diff --exit-code e7fafb4 c668815 -- web android native scripts/build.ps1` 无差异，133 功能代码完整保留。
- 服务器先核对原文件 SHA256，Linux 专项通过后备份并替换脚本。旧脚本保存在 `/opt/rp-updates/sync.before-R03-20261117.py`；临时上传目录已清理。北京时间 **00:41** 重跑同步，日志显示元数据字节进度并确认 `v2.9.133`，`Result=success` / `ExecMainStatus=0`，定时器 active。
- 公网清单与完整 APK 下载核验：`2.9.133` / versionCode `392`，**7,926,651** 字节，SHA256 **`489bdeab67feb8deaf0a390b2ffebc7782d66201ba5bf4d4cd9188b59865fd05`**，与 GitHub 正式附件的大小和摘要完全一致。APK 包名、版本、v2/v3 签名及与 116 相同的原签名证书均通过。
- 更新控制器连接真实公网接口：安装序号 `375`、`376`、`385` 均提供 133 及正确下载参数，`392` 显示当前版本。仅模拟原生下载调用，没有实际安装手机。
- 全量 `node scripts/test-suite.cjs` 首轮 **63/68**：两项由本轮浏览器缓存路径少写一级造成（WebKit 与 UI 录像 FFmpeg），修正为已有 `webkit-runtime/browsers` 后分别重跑 `test-ios-web.cjs`、`test-ui-polish.cjs` 均通过；其余三项画廊按钮超时见 **U12**，仍未通过。不能把本轮专项通过写成整套测试全绿。
- `RELEASING.md` 已接入 `AGENTS.md`、`CONTRIBUTING.md` 与 `BUILDING.md`。后续维护者应先读说明，再认领、修改和分项验收；历史 133 失败任务没有被重跑或改写。

## 本轮验收

2026-11-16，本地基线 `950b274`，修复提交 `a91d1f5`：

- `node scripts/test-suite.cjs`：最终 **67/67 通过**。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`：通过，生成文件随修复提交。
- 修改的 JavaScript/CommonJS 语法检查和 `git diff --check`：通过。
- 首轮 64/67：WebKit 未安装、录像所需 FFmpeg 未安装、旧图库用例缺少任务成功状态；补环境及修正模拟数据后重跑全量 67/67。不能省略这些首轮失败。
- 本轮 `TEMP`、`TMP`、浏览器安装与缓存均指向 D 盘；最终全量通过 `JAVA_TOOL_OPTIONS` 设置 `java.io.tmpdir`。构建目录使用已有 D 盘别名 `RP_BUILD_ALIAS`。
- 仅使用虚构数据与模拟接口；未再次发出真实计费生图请求，未构建/安装 APK，未做 Android/iPhone 真机验收。

U10 补充验收（2026-11-16，基线 `e832933`，修复 `074328a`）：

- 新增回归修改前明确失败：6 次导入/删除后旧头像地址累积为 6 个；下载缓存仍持有已撤销的 6 MB 测试对象。
- 修改后 `node scripts/test-import-memory.cjs` 及全量 `node scripts/test-suite.cjs` **68/68 通过**；每轮旧列表地址和已撤销 Blob 的存活数均为 0，搜索返回能解码头像，下载内容完整。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`、修改的 JS 语法与差异检查通过。流式导入已有的失败、取消和回滚检查也随全量通过。
- 本次临时目录和缓存仍放 D 盘，Java 设置 `java.io.tmpdir`。未打包、发布或安装 APK；没有据此承诺进程内存立即下降或全部内存问题已解决。
- 前期快速连操作测试的冲突及超时另列 U11；加入等待自动保存只是隔开本次资源测量，未修改产品保存逻辑。

## 2026-11-29 长聊天、赛事与贡献说明验收（U52）

- 修复提交 **`936481d`**，包含此前人物装饰开关及跨卡隔离提交。红花铃🔔明确列为本软件贡献最多的主要贡献者，承担大部分开发与内容贡献；README、CONTRIBUTING、NOTICES、关于与鸣谢和公告统一表述，不用本仓库提交数量代替完整贡献。保留 STA1N156 原作者、启元等贡献者署名和原许可，不重写 Git 作者历史。
- 长聊天先判断消息是否有可总结内容，再按批次解析正文；缓存只保留判断结果及原内容引用。13,000 楼用例修改前首批请求前完整解析 **13,006 次 / 26,701,318 字符**，修改后最终全量为 **6 次 / 12,318 字符**。正文编辑、隐藏状态、未闭合思考标签、代码示例和纯图片消息均有回归。重型 HTML + 历史界面快照、4 倍 CPU 限速用例通过；不能把桌面内存测量当成所有手机都不会重载的承诺。
- 新提丰杯、雷霆杯横幅为单独生成的横向插画，导出 1600×600 软件素材和带文字成品。提丰杯按用户海报，雷霆杯按最新已确认全案；未采用已废弃草稿，不编并列名次规则或工具下载地址。正式主帖未检索到，准确链接到已核实的灯塔活动专区，不拿旧赛事原帖顶替；提丰杯邮件草稿及雷霆杯广场标记均已内置。
- 赛事专项：两场独立规则、北京时间起止边界、邮件标题与邮箱、原生/内嵌外链、返回原页与公告阅读位置、三套皮肤、360/390/844/1280 宽度均通过。实际查看手机与桌面截图，图像正常且未进入玩家图片库。玥玥与冬至配色未修改。
- 原六项失败已处理：长聊天是实际性能缺陷；公告/赛事测试改为检查来源、贡献与可滚动到达，不再要求鸣谢必须第一或两赛事必须首屏全部露出；配色测试验证经典可换色、个人皮肤保留原配色；iOS 夹具增加用户消息，模拟真实已开始的聊天，未削弱空存档防覆盖保护。默认经典公告标题“更新公告”的测试定位同步修正。
- 首轮全量 **83/86**：`test-chat-defaults`、`test-no-site-announcement` 仍匹配本轮已替换的旧文案，修正为主要贡献说明；`test-memory-load-recovery` 在 3 秒等待上超时，未改变产品或放宽断言，独立七场景通过，随后完整重跑 **86/86**。最终结果 `verification/release-160/suite-final/results.json`；首轮日志保留。发布预检 **6/6**、更新同步 **7/7**、网页编译、资源检查和差异检查均通过。
- iOS WebKit：离线资源、聊天重开、图片索引、角色导出与完整备份、三种视口通过；未编译 Swift/Xcode、未在 iPhone 安装。Android 15 隔离只读模拟器实际从 **2.9.155 / 414 覆盖安装至 2.9.160 / 420**；原测试角色、聊天及未知字段保留，赛事点开、卡内样式、阻止脚本修改宿主通过。首次测试在公告 watcher 完成前关闭弹窗，导致公告截获点击；修正测试等待后通过，没有修改产品。原手机现场仍未验证。
- `scripts/build.ps1 -Version 2.9.160`、`python -B scripts/check-apk.py --version 2.9.160` 通过：**8,816,478 字节**，SHA256 **`3adb7b8fdf7e5d2e1a0c2fce04456be4a39f0435d8ce0e47774e13a18697f738`**；202 个网页文件逐字节一致，五档图标、v2/v3 原证书、零重复资源。源码提交与发布附件需分别核验，发布状态见 R14。
- 测试 TEMP/TMP、Java 临时目录、浏览器缓存、模拟器写入均在 D 盘。原有模拟器以只读方式启动，不修改其原始测试数据；付费美术生成与模拟接口测试分开记录。构建和测试辅助临时文件在 `D:\RP-Hub-tests\release-160-temp`，交付横版海报在 `outputs/软件赛事横幅-20261129/成品`。

## 2026-11-29 发布与更新验收（R14）

- 按已获授权合入 `origin/main`，标签 `v2.9.160` 指向 `c1e8f8a98c4b97833a9fcf33cf718c2d4e939e50`；`check-release.py 2.9.160 --latest v2.9.158` 通过。采用 RELEASING.md 允许的维护者手动发布路径，本轮未调用上传 Actions，也未覆盖旧正式附件或移动旧标签。
- GitHub Release **`461718995`**：先建草稿上传两附件，完整回读核对长度、GitHub digest、校验文件与原签名包摘要后公开，再次完整回读一致。正式发布时间 **2026-11-29 01:10:51（Asia/Shanghai）**，无 prerelease/draft 标记。
- 服务器自行下载正式包但速度较慢。本轮将已从 GitHub 回读校验的同一正式附件放入 `/srv/rp-updates/stage-160`，在原下载继续时先核对实时 GitHub 正式版 ID、附件长度与摘要、APK 序号 420；全部通过后停止该次下载，经现有 `sync.publish` 的完整校验及原子切换发布，再启动标准同步服务。没有手改 `latest.json`，没有绕开包名、安装序号防回退和哈希校验，没有更换同步脚本。
- **01:14:17（Asia/Shanghai）** 公网清单切到 2.9.160 / 420，**8,816,478 字节**，SHA256 **`3adb7b8fdf7e5d2e1a0c2fce04456be4a39f0435d8ce0e47774e13a18697f738`**。公网完整下载一致。实际 `createUpdater` 读取公网清单：418、419 识别新版并将版本、URL、大小、摘要正确传给模拟原生下载桥；420 显示 current，未发下载。桥参数验证未冒充原手机实际更新安装。
- 服务 `Result=success`、`ExecMainStatus=0`，定时器 active；再次标准同步确认 `Release already mirrored: v2.9.160`。线上 `sync.py` SHA256 仍为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43`，与原脚本相同。
- 简要证据：`verification/release-160/{apk-check,android,release,live-verification}.json`、两轮 suite 结果及必要截图。用户原手机覆盖安装与现场长聊天复测、iPhone 真机仍待验证。
- 隔离模拟器已关闭。已确认本次临时目录绝对路径与无进程占用；删除 **`D:\RP-Hub-tests\release-160-temp`** 被自动审批以 **`blocked by policy`** 拒绝，未返回更具体原因。没有重试或换方式绕过，因此这批约 73 KB 测试辅助文件与构建副本暂留；源码、签名材料、用户原数据未清理。

## 状态约定

- 已完成项只有在对应测试或设备验证实际通过后才划线，并写出修复提交、测试名或设备/版本。
- 任何待处理项目由一位维护者认领；其他人先在 Git 中确认状态再动手。
- 需要现场数据、密钥、原图或设备的项目，记录缺少的证据，不用推测代替验证。
- 已修项目复发时，保留旧修复记录，新增复发证据；不要直接覆盖旧结论或重复实现另一套逻辑。

## 2026-11-22 输入法遮挡修复（U39）

- 录像确认为预设页“批量调整分组”，不是预设正文编辑。原窗口独立使用整屏 `fixed inset-0`，没有通用弹窗的可用高度限制；人设页虽缩小了容器，却未把当前输入框滚回可见范围。浏览器另有只抬聊天栏而不缩表单的旧逻辑，本轮统一并移除该重复处理，没有增加依赖、存档字段或原生代码。
- 修复 **`1a9c92e`**。两份布局都复用 `ModalShell`，中间分组区可滚动、上下操作保留；设置页只滚动输入所在容器，不移动整份页面。首次浏览器复现的分组输入 y=717、人设底部约699，均超过键盘起点504；修复后通过。
- 最终 `node scripts/test-mobile-editors.cjs` **10/10**：默认/经典布局，Android 原生高度和浏览器视口两条路径，普通/高键盘、多分组、80行人设末尾继续输入、键盘收起保留内容、聊天输入栏、桌面分组和菜单焦点。新增测试的经典导航定位与关闭动画等待曾失败，已修正测试后完整重跑通过；未跳过断言。
- Android 15 隔离模拟器最终安装包实际验证：320×640，系统软键盘294px，可用346px。两皮肤的分组输入底部261px、确认按钮在346px以内，人设底部约335px，80行末尾继续输入成功，页面 `scrollY=0`。已实际查看包含系统键盘的整屏截图；不是仅模拟窗口缩放。首次启动的系统全屏提示曾截获触摸，关闭提示后通过；未改产品来绕过测试。原手机和原输入法仍未实测。
- 第二轮全量 **75/81**；其后新增输入专项校准测试步骤并单独重跑10/10。剩余五项：`test-competitions.cjs`、`test-release-notes.cjs`、`test-settings-resources.cjs` 的公告顺序与未关闭弹层、`test-ios-web.cjs` 的文件镜像等待、`test-ui-polish.cjs` 的旧配色断言，均在未修改 `8039700` 隔离副本复现。不是一次全量通过；未修改这些旧断言。首轮73/81和本轮修正过的桌面焦点回归也保留在测试记录中。
- `build-stream.cjs`、`compile-ui.cjs`、修改JS语法及 `git diff --check` 通过。`scripts/build.ps1 -Version 2.9.157` 与 `python -B scripts/check-apk.py --version 2.9.157` 通过：193个网页文件逐字节一致、5档图标、v2/v3原证书、无重复资源。包 `dist/RP-local-2.9.157.apk` **7,971,805字节**，SHA256 **`21142710c7c781f542f197516f56e079ccca1f063f0db5c7c32ee097300b94da`**。随后按用户授权完成合入主线、正式发布及自动更新验收，详见 R11；原手机现场复测仍待验证。
- 测试TEMP/TMP、缓存、Java临时目录、模拟器写入及基线副本均放D盘。个人视频仅只读抽帧、不提交；简要结果和四张系统键盘截图保存在 `verification/mobile-editors-2.9.157/`。收尾已确认临时目录完整路径；删除 `D:/RP-Hub-tests/20261122-keyboard` 被自动审批以 `blocked by policy` 拒绝，未给更具体原因，未绕过限制，本次测试辅助环境、基线和重复截图暂留。原视频、已有模拟器数据、源码和签名材料保留。

## 2026-11-20 2.9.152 发布验收（U19a/U19c/U20）

- 2.9.152 / versionCode `411` 包含旧角色卡迁移容量、名场面恢复上限和补录用量统计三项修复。GitHub 于 **2026-11-20 19:52:50（Asia/Shanghai）**公开为正式最新版；Actions verify-only `44731013077` 与 publish `44731135350` 均成功。
- 原签名 APK 核验通过：`python -B scripts/check-apk.py --version 2.9.152`；包名 `com.rphub.local`、193 个网页文件、五档图标、v2/v3 签名、原证书匹配、无重复资源。APK **7,967,709 字节**，SHA256 **`e245c28675d55dfaee2744ef72bf920ea5e2137dfa4a3a3485c830752510afcf`**。
- 专项通过：`test-legacy-large-card-migration.cjs`、`test-large-moments-restore.cjs`、`test-memory-system.cjs`（含补录后切换至“用量统计 - 记忆系统”可见模型记录）、`test-release-notes.cjs`。模拟接口未产生真实 API 计费请求。
- `node scripts/test-suite.cjs`：**63/77**。14 项失败日志归于 IndexedDB 关闭/旧对象表（5）、图库/图片旧入口断言（5）、缺 WebKit 与 FFmpeg（2）、云备份页面加载超时（1）、更新策略测试中文路径 Java 启动（1）。`test-update-policy.cjs` 设置 D 盘 ASCII `RP_BUILD_ALIAS` 后单独通过；不据此改写全量汇总。完整日志在 `D:\RP-Hub-tests\20261120-usage-backfill\suite`。
- 从 GitHub 正式附件重新下载的 APK 与本地大小和 SHA256 完全一致。发布后查询软件更新接口仍返回 `2.9.151 / 410`，因此反馈者尚不能通过应用内升级取得 152；由 2.9.153 完成更新源切换。
- 构建与测试临时目录在 `D:\RP-Hub-tests\20261120-usage-backfill`，Java `java.io.tmpdir` 也设在该盘。Android 真机覆盖升级及报告者复测尚未进行。

## 2026-11-20 2.9.153 发布验收（U21）

- 2.9.153 / versionCode `412` 基于 `d4f5eef`，补回快捷面板“输入混淆”开关在非 Gemini 下的可见性；开关仍只影响 Gemini 请求，抗截断设置仍仅 Gemini 显示。
- `test-input-obfuscation-toggle.cjs` 通过：非 Gemini 模型下开关可见且可切换；改为 Gemini 后两个 Gemini 选项都可见。`test-release-notes.cjs` 通过。此前 2.9.152 三项容量/用量专项仍适用。
- `node scripts/test-suite.cjs`：**65/78**。新混淆专项通过；`test-update-policy.cjs` 在本次 D 盘 ASCII `RP_BUILD_ALIAS` 环境通过。其余失败涉及 IndexedDB 关闭/缺旧对象表、图片入口旧断言、WebKit/FFmpeg 环境、云备份加载超时及其他历史范围，见 `D:\RP-Hub-tests\20261120-usage-backfill\suite-2.9.153`。
- 本地原签名 APK `2.9.153 / 412`：7,967,709 字节，SHA256 **`08d55e2a883954bb466d4146bd52a0b533a496b0191e67fbf32c866ebf20be6f`**；`check-apk.py` 确认包名、193 个网页文件、图标、v2/v3 签名、与 0.1 相同证书及无重复资源。GitHub 于 **2026-11-20 20:29:05（Asia/Shanghai）**正式发布；verify-only `44736003764` 与 publish `44736115959` 均成功，两个附件齐全。重新从 GitHub 下载的 APK 大小和摘要与本地一致。
- 更新服务器定时同步于 **2026-11-20 20:41（Asia/Shanghai）**切到 `2.9.153 / 412`，公网清单摘要、大小正确；从更新源完整下载的 APK 为 **7,967,709 字节**，SHA256 与本地/GitHub 一致。实际 `createUpdater` 读取公网清单确认安装序号 `411` 会发现 `412`，并给原生下载桥正确传递版本、URL、长度和摘要。没有实际在手机安装；报告者覆盖升级与现场复测仍待确认。

## 2026-11-20 2.9.154 发布与软件更新验收（U22 / R09）

- 修复提交 `ca555e5` 基于最新主线 `8de9e10`：补录等待当前对话回复结束时，阶段提示由笼统“等待中”改为“回复结束后继续”；对话空闲后清除等待状态并继续补录。仅处理第二张截图中的补录状态提示，第一张截图仅作运行环境背景。
- `scripts/test-memory-system.cjs` 实际启动补录并切换对话生成状态：等待提示出现、回复结束后继续，最终补录完成；共 1 次模拟总结请求，未调用真实 API。390/1280 宽度均通过，无页面错误。记忆读取恢复 7 个场景、记忆模式兼容及更新公告测试通过。
- `node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs` 和 `git diff --check` 通过。发布预检 **6/6**、更新同步测试 **7/7** 通过。
- 全量 `node scripts/test-suite.cjs` **64/78**。失败：IndexedDB 正在关闭（`test-character-storage.cjs`、`test-stream-character-library.cjs`）；旧对象表缺失（`test-cloud-long-chat.cjs`、`test-stream-import.cjs`、`test-stream-limits.cjs`）；图库入口断言超时（`test-gallery-materials.cjs`、`test-shell.cjs`、`test-workspace.cjs`）；旧生图接口入口断言（`test-image-providers.cjs`、`test-image-relays.cjs`）；云备份页面加载超时（`test-cloud-backup.cjs`）；本机未安装 WebKit（`test-ios-web.cjs`）及 FFmpeg（`test-ui-polish.cjs`）；更新策略测试子进程无法从中文路径读取 Java（`test-update-policy.cjs`）。补录相关专项在全量中通过；完整日志在 `D:\RP-Hub-tests\20261120-backfill-wait-display\suite`。
- 原签名 APK `2.9.154 / 413`：**7,967,709 字节**，SHA256 **`98598d91ad5b1794e1478bda6e163a1892fbad037d7f828aad7cb2ea67df1973`**；包名、193 个网页文件、五档图标、v2/v3 签名、原证书和无重复资源检查通过。GitHub Actions verify-only `44747388754`、正式发布 `44747466363` 均成功；GitHub 附件回读字节数与摘要匹配，已于 **2026-11-20 21:48（Asia/Shanghai）**公开。
- 历史排查纠正：此前只尝试默认 SSH 配置而登录失败，并在 `ab7c3e5` 错误记录“缺少本机私钥”；实际归档内已有专用密钥和主机记录。本轮复用既有授权连接成功登录，无需用户再次授权或登录。私钥与连接凭据不入库。
- 服务器现有定时同步在 **22:02:15**开始，检查时仍在持续下载，**22:12:05（Asia/Shanghai）**自行完成 `2.9.154 / 413` 发布；未中断下载、替换脚本或手改 `latest.json`。线上 `sync.py` SHA256 与仓库一致，为 `9a02a002c404199e58bbffd03964cac8d942fce7bf5b4b52c1b37484b35eca43`；同步服务 `Result=success` / `ExecMainStatus=0`，定时器 active。
- **22:13**实际公网完整下载 **7,967,709 字节**，SHA256 **`98598d91ad5b1794e1478bda6e163a1892fbad037d7f828aad7cb2ea67df1973`**，与 GitHub 和本地发布包一致。运行 `node D:/RP-Hub-tests/20261120-update-sync-154/verify-live.cjs`，实际 `createUpdater` 两次读取公网清单：安装序号 **412**发现 **413**，传给原生下载桥的版本、URL、大小和摘要均正确；**413**显示当前版本且不发起下载。仅截获下载桥参数，未代替手机安装；简要证据保留在该目录 `live-verification.json`。R09 发布项完成，U22 手机覆盖升级与反馈者现场复测仍待完成。
- 测试、浏览器和 Java 临时目录均在 `D:\RP-Hub-tests\20261120-backfill-wait-display`。

## 2026-11-21 全应用代码审计与修复（U30～U38）

- 修复认领：**`qq1049323397`**，分支 `hh/audit-fixes`，基线 `20542b5`（`2.9.155`），源码修复提交 **`52147f8`**。按用户要求**仅推送源码至 Git，未更改版本号/versionCode、未打 tag、未构建 APK、未创建 GitHub Release、未触碰公网更新源**，不向客户端推送更新弹窗。
- 修复范围：U30（存储内核、压缩存储并发/崩溃恢复、墓碑路由保护、体检扫描漏报与临时 `localStorage` 键隔离）、U31（流式导入大经典记忆豁免、旧快照清理、`resolveUrl` 懒申请、ZIP 导入 `onsuccess` 覆写修复）、U32（API 超时/SSE 保活过滤、副站余额查询防泄漏主站密钥与缓存命中跳过、向量缓存断网不双发与 LRU 刷新）、U33（`regenerateMessage`/`generateResponse` 状态机死锁、IME 组合输入、生图冻结时序、快捷站点/槽位记忆、记忆工具诊断与清理、Android `confirm` 弹窗缓解与 `pagehide` 保存）、U34（主应用原生钩子 iframe 隔离与 `character/`/`novel/` 子页面净化、`openDB` 泄漏/画廊风暴/错误兜底修复）、U35（补齐 4 个缺失图标、`chenyue-theme.css` `:where()` 权重隔离、`RPHubThemeKit` 切肤同步与双布局对齐）、U36（iOS `copyText`/协议大小写与隐藏 `.apk` 链接）、U37（`check-resources.mjs` 与 `build.ps1` 清理）；Android 原生 Smali 项单列 U38 交由打包维护者处理。
- 构建与静态验证：`node scripts/build-stream.cjs`、`node scripts/compile-ui.cjs`（58 个组件 / 1,667,804 字节）、`node scripts/check-resources.mjs`（193 网页文件、57 解析脚本、108 本地引用、0 错误）、`git diff --check` 全部通过。
- 自动化回归验证：
  - 新增专项 `node scripts/test-audit-repairs.cjs`：**4/4 通过**（覆盖存储与体检/墓碑/压缩、临时键隔离与大经典记忆流式暂存、API 超时/用量密钥隔离/向量缓存防双发、状态机防死锁/图标/皮肤隔离与子页面净化）。
  - 全量 `node scripts/test-suite.cjs`（临时目录与输出均指向 `D:\RP-Hub-tmp`）：首轮 **67/80**；识别并立即修复 3 处本次改动引入的回归（`stream-import-ui.js` 的 `resolveUrl` 入口判空、`cloud-backup.js` 恢复严格遵守用户档位上限、`web/index.html` 移除与 `#sakura-entry-search` 冲突的内联 `.worldinfo-search`），重跑 `test-cloud-long-chat.cjs`、`test-upstream-features.cjs`、`test-worldbook.cjs`、`test-classic-skin.cjs`、`test-audit-repairs.cjs` 均通过，**本机可执行桌面测试 71/71 全通过**。
  - 未通过的 9 项均属本机环境或外部私有夹具缺失，不计为通过也不遮掩：`test-ios-web.cjs`（未装 WebKit）、`test-ui-polish.cjs`（未装 FFmpeg）、`test-native-compat.cjs` / `test-native-recovery.cjs` / `test-update-policy.cjs`（缺 `.tools/java`）、`test-image-relays.cjs` 与 `test-stream-import.cjs:347`（U09 硬编码 `C:/Users/pzh/.../jszip`）、`test-stream-limits.cjs`（缺外部私有夹具 `../RP-流式导入实验/test-data/large-340mb.json`）、`test-original-backup.cjs`（缺外部私有目录 `reference/original-2.8.118`）。
- 本轮全部测试均为桌面隔离浏览器 + 模拟桥/模拟接口结果；未在 Android 真机/模拟器或 iOS 真机运行验证，相关条目继续保留在待处理表中等待实机回测。

## 2026-12-07 2.9.193 正式版源码同步与发布（R10）

- 基线 `origin/main` **`2620d3e`（2.9.178）**，独立分支 `release/2.9.193`。正常 193 的 web 从 `RP-local-2.9.193.apk` 包内 `assets/local-site` 还原，原生与脚本补齐到 193；**没有带入 S 版审卡页、双通看卡台、审核本子、`clearNotes` 或下载捕获开启**。
- 公开版边界：包内无 `review.html` / `review/index.html`；索引保留启动时 `setReviewCapture(false)`。178 已有的 `ReviewWindow` / `ReviewDownloads` 基础类和原生桥保留，仅不提供页面与入口。
- 回归：`test-webview-compat`（193/486）、`test-independent-image-count`（经典/玥玥获取模型与 1/2/4 张）、`test-release-notes`、`test-transfer-lifecycle` 通过；发布预检 6/6、更新同步测试 7/7；`git diff --check` 通过。
- 包：**`2.9.193 / 486`**，`com.rphub.local2`，**8,791,429 字节**，SHA256 **`c111202444813cc6771e083d655c4d02939a6a70778bee017ee63a216ac79d12`**。220 条目、198/198 网页一致、v1/v2/v3 签名、原证书与 ZIP 对齐通过。
- 发布：远端 main 提交 **`fddc39519ae746961f9cd267fb28334e71bf9b9d`**，树 **`63e75bfd0e93c0a242437b999ca81f8e10139d5d`**，与本地发布提交 `fe51832` 的树完全一致（原 Git 推送被代理打断，使用 GitHub Git Data API 按 Git blob 原文组装后更新 ref，效果等同 fast-forward）。标签与 Release **`v2.9.193`** 指向该提交，公开为非草稿、非预发布、最新正式版。
- Release 附件回读：`RP-local-2.9.193.apk` **8,791,429 字节**，digest `sha256:c111202444813cc6771e083d655c4d02939a6a70778bee017ee63a216ac79d12`；`SHA256SUMS-2.9.193.txt` 一并上传。用 `gh release download` 重新下载后本地 SHA256 与 Release digest 一致。
- 本轮不更新公网更新源；服务器仍为旧签名 2.9.178，待维护者提供 SSH 凭据后另行切换。未连接真机。

## 2026-12-07 2.9.194 保留楼层默认与上限统一为 80

- 需求口径：记忆设置「保留最近楼层」默认和最大可选值都改为官网的 **80**；区分默认值与上限，不能只改默认。
- 实现：`SUMMARY_KEEP_FLOORS_DEFAULT` 与 `SUMMARY_KEEP_FLOORS_MAX` 均改为 80；记忆工具 `keepFloors` 默认同步 80。滑块范围 10～80，步长 2。
- 一次性迁移：`rphub.memory.keep-floors-80-migrated` 只把旧默认 20 抬到 80；用户自定义 64 保留，迁移后手动设 20 保留；已有超过 80 的配置（如 300）在加载时由归一化压到 80。
- 回归：新增 `scripts/test-memory-keep-floors-default.cjs`，新装 80、滑块最大 80、旧 20→80、64 保留、300→80、标记后 20 保留全部通过，`pageErrors=[]`。正常 492 与 S 493 的旧 WebView、公告、独立配图、导入生命周期通过；S 双通审卡与本子通过。
- 正常包：**`2.9.194 / 492`**，8,791,429 字节，SHA256 **`23c48e49ecdc566b88b8edbf5d6a543041cc867a5f58cf9feb7e58f3124bd8f9`**。S 包：**`2.9.194-S / 493`**，9,143,841 字节，SHA256 **`963e3cf435c3bd863e2039c82bbf9386ee0779a8d314a23769c8886daf18a0b9`**。
- 差异面：正常相对 193 只改 Manifest、`app.js`、`release-notes.js`、`index.html` 与签名；S 相对 193-S 同样只改这四个文件与签名，原生 dex 未变。
- Git 与发布：正常 194 源码提交 `c5204179e56469747633f2b5cfe1767fc37541b6`，远端 main 与分支 `release/2.9.194` 同指向；标签 **`v2.9.194`** 指向该提交，GitHub Release 已发布为最新正式版。附件 `RP-local-2.9.194.apk` 8,791,429 字节，API digest `sha256:23c48e49ecdc566b88b8edbf5d6a543041cc867a5f58cf9feb7e58f3124bd8f9`，与本地一致。**S 源码与 S 包永不进入 Git/Release**，公网更新源未切换。未连接真机。

## 2026-12-07 2.9.195 修复带记忆引用消息的正则样式丢失

- 现象：新卡正常，导入旧聊天后正则标签还在但样式全丢，聊天像纯文本；正则开关实际仍为开启。
- 根因：`decorateHtml()` 处理带 `[M...]` 引用的消息时，`DOMParser` 把正文顶层 `<style>` 移到 `head`，函数只返回 `body.innerHTML`，样式被丢弃。新卡第一条是完整 HTML/iframe，不经过该路径，所以看起来正常。
- 修复：解析并加角标后，把 `documentNode.head.querySelectorAll('style')` 的 `outerHTML` 按原顺序拼回 `body.innerHTML` 前。只影响带引用的 assistant 消息，不改正则匹配、开关、存档或存储结构。
- 验证：真实卡 + 原始 230 条记录，210/229 消息恢复 `<style>.hjz-page`；DOM 纸卷背景为 gradient，`.hjz-dialog` 颜色 `rgb(18,58,94)`。旧 WebView 494、保留楼层 80 回归通过。
- 正常包：**`2.9.195 / 494`**，8,791,429 字节，SHA256 **`dc86e6473513159db23bdf3b3dd864e3ca1d221481854db60ac406bc7c26b25c`**；GitHub Release `v2.9.195`。
- S 包：**`2.9.195-S / 495`**，9,143,841 字节，SHA256 **`36c4e0cc1e87d36e4f9cd4853fd9afddf86a32f02fd2bf766dfd6109392cd806`**；双通审卡台/本子保留，只留本地，不进 Git/Release。
- 兼容记录：去掉正文 531 个 `[M...]` 标记，230 条 9.8MB；在未修复的 194 上验证样式正常。代价是内联引用角标消失。
- 已知未修：`思考气泡` 的 `$` + 3.4KB style 按文本片段重复，20.9KB 消息约 181 份样式、638KB DOM；属卡侧性能问题，本版未动。
- 服务器：stable 仍 `com.rphub.local / 2.9.178 / 456`，所有者尚未改目标包名；公网更新源未切换。未连接真机。


### 2026-12-12 · 227-import（未升版）
JSON 快速恢复一次确认、单趟读取；自定义清点后确认所选，合并相邻读取。手记默认不覆盖；保留暂存、提交标记、回滚诊断及提交后重启恢复。桌面合成数据：13 组重点回归、59 个协议请求、10 个面板场景通过。原版 2.8.80 测试页面缺失，未验证原版导出链；未测真机。
