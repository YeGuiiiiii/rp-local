# RP-local 2.9.197（versionCode 498）

补齐 Android WebView 的 HTML5 全屏宿主，修复角色卡内「全屏」按钮点了没反应。

## 修复

角色卡 UI 里的全屏按钮调用 `element.requestFullscreen()`。RP-Hub 网站在浏览器里可用，但 Android WebView 的 `WebChromeClient` 之前没有实现 `onShowCustomView` / `onHideCustomView`，请求没有宿主承接。

本版在 `MainActivity$8`（主 WebView）补：

- `onShowCustomView`：把 WebView 提供的 custom view 铺到 `rootLayout`，隐藏 WebView，进入沉浸全屏。
- `onHideCustomView`：移除 custom view，恢复 WebView，并调用 `CustomViewCallback.onCustomViewHidden()`。
- 返回键优先退出 HTML5 全屏，再走原有 `rphubHandleBack`。

灯塔 WebView 未改，只覆盖主聊天 WebView。网页层、正则、存档和记忆逻辑都没有改动。

## 验证

- `classes.dex` 实际包含 `onShowCustomView`、`onHideCustomView`、`enterFullscreenView`、`exitFullscreenView`、`customViewShowing`。
- 旧 WebView 498、保留楼层 80 回归通过。
- 包级：v1/v2/v3 签名、ZIP 对齐、包名与证书通过。
- 未连接真机；进入/退出、返回键、旋转、软键盘需设备端确认。

## 已知边界

- 全屏内容是卡自身的 DOM 容器；如果该容器固定高度且 `overflow:hidden`，全屏后仍可能不可滚动，需要卡侧改成可滚动容器。
- 本次只补主 WebView；灯塔内嵌页的 HTML5 全屏不在此包范围。

## 安装包

- `RP-local-2.9.197.apk`，8,795,525 字节
- SHA-256：`8224d830e2f327488ac86753b54a6fac23419f514c59aa614d0aabbce144ac58`

包名 `com.rphub.local2`，可直接覆盖 196/496。
