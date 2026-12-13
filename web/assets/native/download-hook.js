/* RP-Hub 下载钩子（2.8.56）
 *
 * 问题：万相广场（rphforum）的下载实现是
 *   fetch('/api/cards/{id}/download', {method:'POST'}) → blob
 *   → URL.createObjectURL(blob) → 造 <a download href="blob:…"> → a.click()
 * → 站点随后自己弹「已发起下载，请查看浏览器下载列表」。
 *
 * 为什么在 App 里必然失败（两层机制，缺一层都存不住）：
 *   ① `DownloadListener.onDownloadStart` 收到的是 blob: URL。blob 的字节活在**渲染进程**
 *      里，原生侧拿到的是一个网页内部句柄，DownloadManager / 系统浏览器都取不到内容
 *      ⇒ 请求要么排队后失败，要么根本没有外部程序认领。
 *   ② WebView 对 `<a download>` 的默认动作是「在本帧内导航到该 URL」，不触发下载委托。
 *      blob: 既不能导航也不能下载，于是只剩站点自己那句成功提示。
 *
 * 结论：App 侧没有任何办法从原生层拿到这个 blob 的字节，只能在**页面上下文**里
 * 把 Blob 读成 base64，再经 JS 桥交给原生写进系统下载目录（MediaStore）。
 *
 * 这个脚本因此做三件事，全部是旁路，不改站点任何代码：
 *   1. 在地址有效期间记住 Blob，点击后由读取任务持有，revoke 时清理缓存；
 *   2. 捕获阶段拦截 <a download href="blob:…|data:…"> 的点击，preventDefault 掉原始导航；
 *   3. FileReader → base64 → 桥 saveFile(base64, fileName, mimeType)。
 *
 * 2.8.80 补的第 4 件：**没挂到文档上的 <a>**。
 * 站点（灯塔审核面板、创作中心导出）的写法是
 *   const a = document.createElement('a'); a.href = url; a.download = name; a.click();
 * 全程没有 appendChild。分离节点的事件传播路径只有它自己，document 不在路径上 ⇒
 * 上面第 2 条挂的 document 捕获监听收到 0 次（无头 Edge 实测），导出只剩站点自己那句
 * 「已导出」。这里改写 HTMLAnchorElement.prototype.click 补上这条缝，只接管
 * 「未入文档 + 带 download + blob:/data:」，入文档的仍走 document 监听（不重复处理）。
 *
 * 桥的名称：灯塔独立窗口注入的桥叫 RPHubLighthouse（只暴露 saveFile / logJsError），
 * 主 WebView 的桥叫 AndroidBridge。两者都试，都没有就静默放弃（桌面端即此情形）。
 */
(function () {
  if (window.__rphubDownloadHook) return;
  window.__rphubDownloadHook = 1;

  var blobs = {};

  function bridge() {
    try {
      var b = window.RPHubLighthouse || window.AndroidBridge;
      if (b && typeof b.saveFile === 'function') return b;
    } catch (e) {
    }
    return null;
  }

  function log(message) {
    try {
      var b = window.RPHubLighthouse || window.AndroidBridge;
      if (b && b.logJsError) {
        b.logJsError('download', String(message).slice(0, 300), String(location.href).slice(0, 200), 0);
      }
    } catch (e) {
    }
  }

  // 1. 记住 Blob。站点是「createObjectURL → 立刻 click → 3 秒后 revoke」，
  //    我们在 click 时同步取对象，比再去 fetch 一次更可靠（尤其是大文件）。
  try {
    var originalCreate = URL.createObjectURL;
    if (typeof originalCreate === 'function') {
      URL.createObjectURL = function (object) {
        var url = originalCreate.call(URL, object);
        try {
          if (object && typeof object.size === 'number') blobs[url] = object;
        } catch (e) {
        }
        return url;
      };
    }
    var originalRevoke = URL.revokeObjectURL;
    if (typeof originalRevoke === 'function') {
      URL.revokeObjectURL = function (url) {
        delete blobs[url];
        return originalRevoke.call(URL, url);
      };
    }
  } catch (e) {
  }

  function guessMime(name, type) {
    if (type && type !== 'application/octet-stream') return type;
    var lower = String(name || '').toLowerCase();
    if (/\.json$/.test(lower)) return 'application/json';
    if (/\.txt$/.test(lower)) return 'text/plain';
    if (/\.png$/.test(lower)) return 'image/png';
    if (/\.jpe?g$/.test(lower)) return 'image/jpeg';
    if (/\.webp$/.test(lower)) return 'image/webp';
    if (/\.gif$/.test(lower)) return 'image/gif';
    if (/\.zip$/.test(lower)) return 'application/zip';
    if (/\.pdf$/.test(lower)) return 'application/pdf';
    return type || 'application/octet-stream';
  }

  function toBase64(blob, onDone, onFail) {
    try {
      var reader = new FileReader();
      reader.onload = function () {
        var text = String(reader.result || '');
        var at = text.indexOf('base64,');
        if (at < 0) {
          onFail('data url without base64');
          return;
        }
        onDone(text.slice(at + 7), blob.size, blob.type);
      };
      reader.onerror = function () {
        onFail('reader error');
      };
      reader.readAsDataURL(blob);
    } catch (e) {
      onFail(e && e.message ? e.message : String(e));
    }
  }

  function extFor(mime) {
    var m = String(mime || '').toLowerCase();
    if (m.indexOf('json') >= 0) return '.json';
    if (m.indexOf('zip') >= 0) return '.zip';
    if (m.indexOf('plain') >= 0) return '.txt';
    if (m.indexOf('png') >= 0) return '.png';
    if (m.indexOf('jpeg') >= 0) return '.jpg';
    if (m.indexOf('pdf') >= 0) return '.pdf';
    return '';
  }

  function deliver(blob, name) {
    var api = bridge();
    if (!api) return;
    var finalName = name || ('rphub-download' + extFor(blob.type));
    // base64 会把体积放大 1.33 倍，再进 Java 侧解码又是同样大小的一份字节数组。
    // 超过 48MB 硬跳过：与其把渲染进程撑到 OOM（表现为整页白屏），不如什么都不做。
    if (blob.size > 48 * 1024 * 1024) {
      log('blob too large, skipped: ' + blob.size + ' ' + finalName);
      return;
    }
    toBase64(blob, function (base64) {
      try {
        api.saveFile(base64, finalName, guessMime(finalName, blob.type));
      } catch (e) {
        log('saveFile threw: ' + (e && e.message ? e.message : String(e)));
      }
    }, function (reason) {
      log('read failed: ' + reason);
    });
  }

  function fromBlobUrl(url, name) {
    var hit = blobs[url];
    if (hit) {
      deliver(hit, name);
      return;
    }
    // 兜底：Blob 没被记录到（例如跨页创建、或我们注入晚于创建）时重新取一次。
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.responseType = 'blob';
      xhr.onload = function () {
        if (xhr.status === 200 || xhr.status === 0) deliver(xhr.response, name);
        else log('blob xhr status ' + xhr.status);
      };
      xhr.onerror = function () {
        log('blob xhr error');
      };
      xhr.send();
    } catch (e) {
      log('blob xhr threw: ' + (e && e.message ? e.message : String(e)));
    }
  }

  function fromDataUrl(url, name) {
    var comma = url.indexOf(',');
    if (comma < 0) return;
    var head = url.slice(0, comma);
    var body = url.slice(comma + 1);
    var mime = (head.match(/data:([^;,]+)/) || [])[1] || 'application/octet-stream';
    var api = bridge();
    if (!api) return;
    if (head.indexOf('base64') < 0) {
      try {
        var decoded = decodeURIComponent(body);
        if (typeof TextEncoder === 'function') {
          var bytes = new TextEncoder().encode(decoded);
          var bin = '';
          for (var i = 0; i < bytes.length; i += 0x8000) {
            bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
          }
          body = btoa(bin);
        } else {
          body = btoa(unescape(encodeURIComponent(decoded)));
        }
      } catch (e) {
        log('data url decode failed');
        return;
      }
    }
    try {
      api.saveFile(body, name, guessMime(name, mime));
    } catch (e) {
      log('saveFile threw: ' + (e && e.message ? e.message : String(e)));
    }
  }

  // 2. 判定一个 <a> 是否属于「我们该接管的下载」。
  //    返回 null 表示放行（交给容器原有行为），否则返回命中信息。
  function anchorTarget(node) {
    if (!node || node.tagName !== 'A') return null;

    // node.href 把相对地址展开成绝对地址，才能和原生 onDownloadStart 收到的 URL 对齐。
    var href = node.href || node.getAttribute('href') || '';
    var name = node.getAttribute('download') || '';
    var lower = href.toLowerCase();
    var isBlob = lower.indexOf('blob:') === 0;
    var isData = lower.indexOf('data:') === 0;
    var isHttp = lower.indexOf('http:') === 0 || lower.indexOf('https:') === 0;
    if (!isBlob && !isData) {
      // [2.9.198] 广场卡片下载改成 http(s) 链接 + download 属性。
      // WebView 的 DownloadListener 不传 download 属性，原生只能拿 URL 尾段，
      // 通用尾段 file 就变成 file.png / file (2).png。这里只把名字递过去，
      // 不拦默认行为：下载仍由 DownloadManager 流式完成，不占渲染进程内存。
      if (!isHttp || !name) return null;
      if (!bridge()) return null;
      return { href: href, name: name, isBlob: false, isHttp: true };
    }
    if (!name && !isBlob) return null;
    if (!name && isBlob) {
      // 没有 download 属性的 blob 链接可能是站内的图片/PDF 预览，不去抢它。
      var recorded = blobs[href];
      if (!recorded) return null;
      var type = String(recorded.type || '').toLowerCase();
      if (/^image\//.test(type) || /^text\/html/.test(type) || type.indexOf('pdf') >= 0) return null;
    }

    // 没有桥就不要抢这次点击 —— 交给容器原有行为，至少不改变现状。
    // （桌面端根本不注入本脚本；灯塔窗口的桥是随 WebView 建的，正常不会走到这里。）
    if (!bridge()) return null;

    return { href: href, name: name, isBlob: isBlob, isHttp: false };
  }

  // 把 <a download> 的名字同步交给原生，供 onDownloadStart 取用。
  function rememberName(href, name) {
    var api = bridge();
    if (!api || typeof api.setDownloadName !== 'function') return false;
    try {
      api.setDownloadName(href, name);
      return true;
    } catch (e) {
      log('setDownloadName threw: ' + (e && e.message ? e.message : String(e)));
      return false;
    }
  }

  function handleAnchor(node) {
    var hit = anchorTarget(node);
    if (!hit) return false;
    if (hit.isHttp) return rememberName(hit.href, hit.name);
    if (hit.isBlob) fromBlobUrl(hit.href, hit.name);
    else fromDataUrl(hit.href, hit.name);
    return true;
  }

  // 3. 捕获阶段拦截。挂在 document 上 ⇒ 站点把 <a> 追加到 body 后调 a.click()
  //    触发的事件也一样会先经过这里（capture 是从 document 往下走的）。
  document.addEventListener('click', function (event) {
    var node = event.target;
    while (node && node !== document && (!node.tagName || node.tagName !== 'A')) {
      node = node.parentNode;
    }
    if (!node || node === document) return;
    var hit = anchorTarget(node);
    if (!hit) return;

    // http(s) 只递名字，不拦点击 —— 拦下来就得自己 fetch + base64，大卡会撑内存。
    if (hit.isHttp) {
      rememberName(hit.href, hit.name);
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    handleAnchor(node);
  }, true);

  // 4. 分离节点（createElement 后从未入文档）的 a.click()。
  //    上面的 document 监听看不到这类调用：分离节点派发事件时，传播路径只有节点自己。
  //    改写 prototype 而不是拦具体元素，是因为站点在点击那一刻才现造 <a>。
  function isDetached(node) {
    var root = node;
    while (root.parentNode) root = root.parentNode;
    // 不用 node.isConnected：老 WebView（Chrome < 51）上它是 undefined，
    // !undefined 会把已入文档的节点误判成分离，导致同一份文件被接两次。
    return root !== document;
  }

  try {
    var proto = window.HTMLAnchorElement && HTMLAnchorElement.prototype;
    var rawClick = proto && proto.click;
    if (typeof rawClick === 'function' && !proto.__rphubClickPatched) {
      proto.__rphubClickPatched = 1;
      proto.click = function () {
        try {
          if (isDetached(this)) {
            var hit = anchorTarget(this);
            if (hit) {
              log('detached anchor: ' + (hit.name || '(no name)'));
              if (hit.isHttp) {
                rememberName(hit.href, hit.name);
                return rawClick.apply(this, arguments);
              }
              handleAnchor(this);
              return;
            }
          }
        } catch (e) {
        }
        return rawClick.apply(this, arguments);
      };
    }
  } catch (e) {
  }

  // The main WebView cannot save a blob URL through DownloadManager. Read it
  // from its own message frame, then reuse the existing Android save bridge.
  if (window.AndroidBridge && typeof window.AndroidBridge.saveFile === 'function') {
    var frameDocs = new WeakMap();
    var frameBusy = false;
    var frameLimit = 8 * 1024 * 1024;
    var frameNoticeTimer;

    function frameDownloadError(message) {
      log('message frame download: ' + message);
      var notice = document.getElementById('rp-frame-download-error');
      if (!notice) {
        notice = document.createElement('div');
        notice.id = 'rp-frame-download-error';
        notice.setAttribute('role', 'alert');
        notice.style.cssText = 'position:fixed;z-index:2147483647;left:50%;bottom:64px;transform:translateX(-50%);width:max-content;max-width:90vw;padding:8px 12px;border:1px solid var(--c-border);border-radius:8px;background:var(--c-raised,Canvas);color:var(--c-text,CanvasText);pointer-events:none';
        document.body.appendChild(notice);
      }
      notice.textContent = '卡内导出失败：' + message;
      clearTimeout(frameNoticeTimer);
      frameNoticeTimer = setTimeout(function () { notice.remove(); }, 4500);
    }

    function allowedMessageFrame(frame, parentDoc) {
      return frame && frame.tagName === 'IFRAME' && frame.isConnected && frame.hasAttribute('srcdoc') &&
        (parentDoc !== document || frame.closest('.message-content-wrapper')) &&
        (!frame.hasAttribute('sandbox') || frame.sandbox.contains('allow-downloads'));
    }

    function bindMessageFrame(frame, parentDoc) {
      if (!allowedMessageFrame(frame, parentDoc)) return;
      var doc = frame.contentDocument;
      if (!doc || doc.URL !== 'about:srcdoc') return;
      var state = frameDocs.get(doc);
      if (!state) {
        var view = doc.defaultView;
        function take(node) {
          if (!allowedMessageFrame(frame, parentDoc) || frame.contentDocument !== doc ||
              !node || node.ownerDocument !== doc || node.tagName !== 'A' ||
              !node.hasAttribute('download') || !/^blob:/i.test(node.href) ||
              !view.navigator.userActivation || !view.navigator.userActivation.isActive) return false;
          if (frameBusy) {
            frameDownloadError('另一个文件正在保存，请稍后再试。');
            return true;
          }
          frameBusy = true;
          var name = node.getAttribute('download');
          function fail(message) {
            frameBusy = false;
            frameDownloadError(message);
          }
          // Start the read before handing control back to the card: it may
          // remove the anchor and revoke the URL immediately after click().
          try {
            view.fetch(node.href).then(function (response) {
              if (!response.ok) throw new Error('Blob unavailable');
              return response.blob();
            }).then(function (blob) {
              if (blob.size > frameLimit) return fail('文件超过 8 MiB。');
              var finalName = name || ('rphub-download' + extFor(blob.type));
              toBase64(blob, function (base64) {
                try {
                  window.AndroidBridge.saveFile(base64, finalName, guessMime(finalName, blob.type));
                  frameBusy = false;
                } catch (e) {
                  fail('未能交给系统保存。');
                }
              }, function () { fail('无法读取文件内容。'); });
            }).catch(function () { fail('无法读取下载内容。'); });
          } catch (e) {
            fail('无法读取下载内容。');
          }
          return true;
        }
        state = {
          click: function (event) {
            var node = event.target;
            var link = node && node.closest ? node.closest('a[download]') : null;
            if (!event.defaultPrevented && take(link)) event.preventDefault();
          },
          load: function (event) { bindMessageFrame(event.target, doc); }
        };
        frameDocs.set(doc, state);
        var proto = view.HTMLAnchorElement.prototype;
        var click = proto.click;
        proto.click = function () {
          if (!this.isConnected && take(this)) return;
          return click.apply(this, arguments);
        };
      }
      // document.open()/write() can clear the listeners without replacing
      // the document object (the simulator rewrites its own srcdoc this way).
      doc.removeEventListener('click', state.click, true);
      doc.addEventListener('click', state.click, true);
      doc.removeEventListener('load', state.load, true);
      doc.addEventListener('load', state.load, true);
      doc.querySelectorAll('iframe[srcdoc]').forEach(function (child) { bindMessageFrame(child, doc); });
    }

    document.addEventListener('load', function (event) { bindMessageFrame(event.target, document); }, true);
    document.querySelectorAll('.message-content-wrapper iframe[srcdoc]').forEach(function (frame) {
      bindMessageFrame(frame, document);
    });
  }
})();
