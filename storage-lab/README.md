# RP 存储实验室（U64）

独立的离线 Android 应用，包名 `com.rphub.local.storage_lab`，Android 8.0 起。调试签名，不需要网络、图库或外部存储权限，不覆盖 RP-local。只在隔离设备上使用合成数据。此工程不进入正式版打包流程。

## 如何体验

1. 打开「RP 存储实验室」，生成测试存档。包含岚、360 楼、分支、记忆、封面及扩展字段。此时主库为当前测试应用的 IndexedDB。
2. 打开角色库查看，系统返回先按 245 的规则关闭弹窗、从聊天回角色库。再返回时等待聊天、记忆队列和设置、卡片保存。回到实验首页，选「复制并切换到原生库」。
3. 看到「原生副本」后打开角色，编辑旧楼并保存；返回首页，检查当前副本，重启后核对。
4. 选「回迁到新的网页副本」。看到「回迁副本」后再核对改动。一个实验安装只做一轮完整来回，源库保留，回迁并不覆盖原始样本。只能使用实验包自己的数据，不会自动发现其他应用的旧档。

## 边界与实现

- `../web` 作为 Gradle 资产直接打入。原 `RPHubStorage` 仍处理 245 分块、旧数组、卡体、编辑基线、冲突、分支、记忆协议与 v8 导出。只有离线实验域 `https://storage-lab.invalid` 使用 `lab-bridge.js`，主库选择失败时不建空库兜底，旧库压缩和旧原生镜像不在实验中启用。
- `lab-store.js` 仅实现实际主表所需的请求、队列与事务子集，不全局修改 IndexedDB。主库外的暂存、偏好、图库、独立插件数据库留在同一 WebView 环境，媒体引用原样保留。没有接正式版下载、联网服务、完整原生文件接口或设备间搬家。
- `MainActivity` 只给两个指定顶层页面发送消息端口，数据库操作在同一后台线程按序执行。U64 延用 U63 的落盘格式，数据库每片最多 48 KiB。桥接读写窗口最多 192 KiB 原始内容，不含控制头和 Base64 膨胀；大值分窗续传，写入核对偏移，收发双方核对 SHA-256。优先传 UTF-8 文本，拆开多字节字符时用 Base64 保留原始字节。跨窗口 SQL 记录在首包前核对实际片数和总长度。网页端仍会完整组装单条记录，大记录有内存峰值。常规 JSON 外用额外信息表示二进制、日期、稀疏数组、特殊数字等。未知普通字段原样保留；不支持的类型如 Map 明确拒绝，不静默转成空对象。
- 仅合并同一只读事务中已经排队的连续 `get` 和按键 `count`，一批最多 32 项，按原顺序通知；回调追加或键分页时核对连接标识、本连接写入代次和 SQLite `data_version`，中途改变就中止。读写事务和迁移保留明确的开始、提交和回滚。原生端在缓存命中时也会读盘并核对摘要；网页只缓存校验过的编码字节（最多 128 项、总计 4 MiB、单项 3 MiB），每次重新解码，不复用可变对象，写入时清空缓存。
- `Store` 用平台 SQLite 存目录、分块与摘要，独立 UUID 文件存封面、超过 48 KiB 的卡体与全局模板。新文件和目录落盘后才提交引用，旧文件保留到提交完成；启动检查库身份、核心表与目录，身份不符时不清理。SQL 分片避免整条超出 CursorWindow。未做 SQLite/Room 性能等价假设。
- 迁移只在独占的实验首页进行，按原始键复制（含私有块及封面）。复用写入回执和已验证的原生读取结果；仍对源和目标各自重新编码、逐键复核摘要。回读时同时检查分块、记忆版本、卡体与封面对应关系；空块、缺项、同类目录共用分块版本都会阻止切换。主库选择与 SQLite 记录同事务提交。回迁先落独立、按实验库 ID 命名的 IndexedDB，多次取消复用同一暂存区。只有仍在原生状态的未发布暂存区允许清空。中断不会启用半份副本。选择指针仍由实验 SQLite 持有，回迁用于测试兼容性，不能代替可带走的备份。
- Android SQLite 库使用 `synchronous=FULL`。进程强停实验不等于设备突然断电。未验证大图独立库、自定义目录权限、真机 2 GB 剩余空间、所有旧档、跨应用迁移、长时间峰值与温升。新旧副本并存需要额外空间，不能据此承诺减少占用。

## 复核命令

从仓库根目录启动；按主仓库要求在 D 盘设置 TEMP、TMP、Java `-Djava.io.tmpdir`、Android 用户目录和工具缓存。JDK 17、Gradle 8.7、Android Gradle Plugin 8.5.2、Android SDK 33、Build Tools 34.0.0。签名使用独立 Android 调试环境自动生成的证书。无需正式签名。

```powershell
node scripts/build-stream.cjs
node scripts/compile-ui.cjs
node scripts/check-resources.mjs
gradle -p storage-lab --no-daemon --max-workers 3 assembleDebug
```

桌面测试用 Node 24、Edge、仓库 Playwright 和四个单独的测试 JAR：`org.xerial:sqlite-jdbc:3.47.1.0`、`org.json:json:20240303`、`org.slf4j:slf4j-api:1.7.36`、`org.slf4j:slf4j-nop:1.7.36`。这些 JAR 不进入 APK。把 JAR 放到 `$labRoot\jars`，`$labRoot` 设为独立 D 盘测试目录。

```powershell
New-Item -ItemType Directory -Force "$labRoot\classes" | Out-Null
$env:RPLAB_CLASSPATH = "$labRoot\classes;$labRoot\jars\*"
javac -encoding UTF-8 -cp "$labRoot\jars\*" -d "$labRoot\classes" storage-lab/src/main/java/com/rphub/local/storage_lab/Store.java storage-lab/test/SqliteHarness.java
node storage-lab/test/test-crash.cjs
node storage-lab/test/test-bridge.cjs
node storage-lab/test/test-migration.cjs
node storage-lab/test/test-runtime.cjs
```

`test-crash` 通过进程强杀、事务锁、限制 `max_page_count` 和破坏新建样本库测试失败保护，不填满系统磁盘。还检查旧读取版本、伪造的超大长度、续传中止与缓存命中时的坏片。`test-bridge` 检查按序回调、分页、跨帧中文和 emoji、取消、回滚、缓存淘汰。`test-migration` 检查缺块、缺图、记忆版本错配、源变化、未知类型、解码失真、双向取消与重试。`test-runtime` 用真实 Edge、IndexedDB、Java 存储核心和 JDBC SQLite 对照原网页；计时包含进程管道与测试调度。

Android 回放仅支持专用模拟器和该调试包。指定 `RP_TEST_EMULATOR=emulator-<端口>`，必要时指定 `RPLAB_ADB` 为 adb 路径。初装后执行 `node storage-lab/test/test-android.cjs`。默认只接受实验首页的初始状态，使用 WebView 调试通道执行 245 原数据服务和备份导出，文件目标由内存收集器替代。检查提交前强停、切库后重启、旧楼编辑、冲突、系统返回和回迁重启。测试没有联网或读取真实用户档案。

对照时使用同一脚本。先在 U63 上将输出存成 JSON，保留副本并覆盖安装 U64 后执行 `node storage-lab/test/test-android.cjs --check-upgrade <U63结果.json>`，核对旧库、回迁选择和再次导出的数据。再用空白的 U64 测试环境跑默认回放。分别列出各项第一次操作和连续五次复读的中位数。首次只清实验室的读缓存，不清系统磁盘或 WebView 缓存。四次 v8 导出、独立 2 MiB 图片的写入和两次读回各自计时一次。桥接统计只包括消息往返次数与应用层 UTF-8 字节量，不含系统封装。`debug` 只统计主表事务的桥接等待和自动只读路径的哈希、解码与命中，不代表整个应用的 CPU 时间。
