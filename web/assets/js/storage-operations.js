(function () {
    'use strict';
    const MiB = 1048576;
    const labels = Object.freeze({ export: '导出备份', backup: '每日备份', import: '导入备份',
        health: '数据体检', compact: '压缩存储', recovery: '恢复数据', 'conversation-save': '会话保存' });
    const volumeNames = ['database', 'mirror', 'downloads', 'appBackups'];
    const recordKinds = new Set(['card', 'chat', 'memory', 'settings', 'store', 'output', 'quota', 'bridge', 'unknown']);
    let active = null, serial = 0;
    const failures = [];
    const operationOf = value => Object.prototype.hasOwnProperty.call(labels, value) ? value : 'unknown';
    const byteCount = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
    const outputTargets = new Set(['downloads', 'appBackups', 'folder', 'picker']);
    const sanitizeOutput = value => outputTargets.has(value?.target)
        ? { target: value.target, availableBytes: byteCount(value.availableBytes) } : null;
    const readOutput = session => {
        try {
            if (!session?.token || typeof session.bridge?.backupOutputInfo !== 'function') return null;
            const info = session.bridge.backupOutputInfo(session.token);
            return info ? sanitizeOutput(JSON.parse(info)) : null;
        } catch (_) { return null; }
    };
    const addBytes = (...values) => {
        const sum = values.reduce((total, value) => total + value, 0);
        return Number.isSafeInteger(sum) && sum >= 0 ? sum : null;
    };
    const tryAcquire = kind => {
        if (operationOf(kind) === 'unknown') throw new TypeError('Unknown storage operation');
        if (active) return null;
        active = Object.freeze({ id: ++serial, kind, startedAt: Date.now() });
        return active;
    };
    const release = token => {
        if (!active || active !== token) return false;
        active = null;
        return true;
    };
    const current = () => active ? { kind: active.kind, label: labels[active.kind], startedAt: active.startedAt } : null;
    const busyMessage = () => active ? `正在${labels[active.kind]}，请完成后再试` : '';
    const sanitizeVolume = value => {
        const availableBytes = byteCount(value?.availableBytes), totalBytes = byteCount(value?.totalBytes);
        return value?.known === true && availableBytes !== null && totalBytes !== null && totalBytes > 0 && availableBytes <= totalBytes
            ? { known: true, availableBytes, totalBytes } : { known: false };
    };
    const sanitizeNative = value => {
        if (!value || value.schema !== 1) return null;
        const volumes = Object.fromEntries(volumeNames.map(name => [name, sanitizeVolume(value.volumes?.[name])]));
        // The directory picker and SAF providers may refer to SD cards or cloud providers.
        // Only fixed local destinations may inherit a filesystem's capacity.
        return { schema: 1, volumes, targets: {
            downloads: value.targets?.downloads === 'downloads' ? 'downloads' : null,
            appBackups: value.targets?.appBackups === 'appBackups' ? 'appBackups' : null,
            folder: null, picker: null
        } };
    };
    const sanitizeQuota = value => {
        const quotaBytes = byteCount(value?.quotaBytes ?? value?.quota);
        const usageBytes = byteCount(value?.usageBytes ?? value?.usage);
        return quotaBytes !== null && quotaBytes > 0 && usageBytes !== null
            ? { quotaBytes, usageBytes, availableBytes: Math.max(0, quotaBytes - usageBytes) } : null;
    };
    const sanitizeRuntime = value => {
        if (!value || typeof value !== 'object') return null;
        const app = String(value.appVersion ?? value.version ?? '');
        const android = String(value.android ?? '');
        const webView = String(value.webViewVersion ?? value.webView ?? '');
        const result = {
            appVersion: /^\d{1,4}(?:\.\d{1,4}){1,3}(?:-S)?$/.test(app) ? app : '',
            android: /^\d{1,3}(?:\.\d{1,3}){0,3}$/.test(android) ? android : '',
            webViewVersion: webView.match(/(?:^|\s)(\d{1,4}(?:\.\d{1,5}){1,4})$/)?.[1] || ''
        };
        return Object.values(result).some(Boolean) ? result : null;
    };
    const readSpace = async session => {
        const measuredAt = Date.now(), output = readOutput(session);
        let native = null, quota = null, runtime = null;
        try {
            const bridge = window.RPLocalFiles;
            if (typeof bridge?.storageInfo === 'function') {
                const result = JSON.parse(bridge.storageInfo());
                if (result?.ok) native = sanitizeNative(result.value);
            }
        } catch (_) { /* Old/unavailable bridges never block a readable backup. */ }
        try {
            if (typeof window.RPLocalFiles?.runtimeInfo === 'function') {
                const result = JSON.parse(window.RPLocalFiles.runtimeInfo());
                if (result?.ok) runtime = sanitizeRuntime(result.value);
            }
        } catch (_) { /* Runtime metadata is optional and never part of a write. */ }
        let timer;
        try {
            // A stalled quota service must not indefinitely hold the backup or recovery lock.
            if (typeof navigator !== 'undefined' && typeof navigator.storage?.estimate === 'function') {
                quota = sanitizeQuota(await Promise.race([navigator.storage.estimate(),
                    new Promise(resolve => { timer = setTimeout(() => resolve(null), 1500); })]));
            }
        } catch (_) { /* Browser quota is supplementary, not physical disk capacity. */ }
        finally { if (timer !== undefined) clearTimeout(timer); }
        return { native, quota, runtime, measuredAt, output };
    };
    const formatBytes = value => {
        if (value === null) return '未知';
        if (value >= 1024 ** 3) return (value / 1024 ** 3).toFixed(2) + ' GB';
        return Math.ceil(value / MiB) + ' MB';
    };
    const assessSpace = ({ operation, target = 'downloads', inputBytes, outputBytes, temporaryBytes,
        reserveBytes = 16 * MiB, snapshot } = {}) => {
        const kind = operationOf(operation);
        const input = byteCount(inputBytes), output = byteCount(outputBytes), temporary = byteCount(temporaryBytes);
        const reserve = byteCount(reserveBytes) ?? 16 * MiB;
        const native = sanitizeNative(snapshot?.native);
        const quota = sanitizeQuota(snapshot?.quota);
        const checks = [];
        let additional = null;
        // Existing live data already consumes the reported filesystem usage. Budget only new
        // output/staging/mirror copies. These estimates warn; they never authorize data deletion.
        if (kind === 'export' || kind === 'backup') {
            additional = output;
            const opened = sanitizeOutput(snapshot?.output);
            if (opened) target = opened.target;
            const volume = (target === 'downloads' || target === 'appBackups') && native?.targets[target] === target
                ? native.volumes[target] : null;
            // An open document can be on another volume, including a fallback chosen by Android.
            const availableBytes = opened ? opened.availableBytes : volume?.known ? volume.availableBytes : null;
            if (availableBytes !== null && additional !== null) checks.push({ source: 'target', availableBytes,
                neededBytes: addBytes(additional, temporary ?? 0, reserve) });
            else if (availableBytes !== null && availableBytes < reserve) checks.push({ source: 'target', availableBytes, neededBytes: reserve });
        } else if (kind === 'import' || kind === 'recovery') {
            // JSON input is an estimate of the extra staging + main + mirror writes, not the
            // compressed/media-expanded size. Caller-provided extra bytes take precedence.
            additional = temporary !== null ? temporary : input === null ? null : addBytes(input, input, input);
            for (const name of ['database', 'mirror']) if (native?.volumes[name]?.known && additional !== null)
                checks.push({ source: name, availableBytes: native.volumes[name].availableBytes,
                    neededBytes: addBytes(additional, reserve) });
            if (quota && input !== null) checks.push({ source: 'quota', availableBytes: quota.availableBytes,
                neededBytes: addBytes(input, input, reserve) });
        } else if (kind === 'compact') {
            // The temporary copy coexists with the main database. No credit for space that
            // might be reclaimed only after successful completion.
            additional = temporary !== null ? temporary : input;
            if (native?.volumes.database?.known && additional !== null) checks.push({ source: 'database',
                availableBytes: native.volumes.database.availableBytes, neededBytes: addBytes(additional, reserve) });
            if (quota && additional !== null) checks.push({ source: 'quota', availableBytes: quota.availableBytes,
                neededBytes: addBytes(additional, reserve) });
        }
        const usable = checks.filter(check => check.neededBytes !== null);
        const low = usable.find(check => check.availableBytes < check.neededBytes);
        const selected = low || usable[0];
        const status = low ? 'low' : usable.length ? 'ok' : 'unknown';
        let message = '';
        if (low?.source === 'target' && output === null) message = '备份目标可用空间约 ' + formatBytes(low.availableBytes)
            + '，低于建议预留的 ' + formatBytes(reserve) + '。可继续尝试，或换个位置保存。';
        else if (low) message = `${low.source === 'quota' ? '浏览器存储配额余量' : low.source === 'target' ? '备份目标可用空间' : '应用存储卷可用空间'}约 ${formatBytes(low.availableBytes)}，`
            + `本次额外写入与预留空间估算为 ${formatBytes(low.neededBytes)}，可能不足；请先释放空间或分批处理。`;
        else if ((kind === 'export' || kind === 'backup') && (target === 'picker' || target === 'folder') && snapshot?.output?.availableBytes == null)
            message = '所选目录的可用容量无法可靠查询；写入时仍可能因空间或授权问题失败。';
        else if ((kind === 'export' || kind === 'backup') && target === 'downloads' && native && native.targets.downloads === null && snapshot?.output?.availableBytes == null)
            message = '当前系统下载通道的目标容量无法可靠查询；写入时仍可能因空间或授权问题失败。';
        return { status, neededBytes: selected?.neededBytes ?? (additional === null ? null : addBytes(additional, reserve)),
            availableBytes: selected?.availableBytes ?? null, source: selected?.source || 'unknown',
            estimated: true, message, checks: usable };
    };
    const diskFull = /ENOSPC|SQLITE_FULL|disk.?full|no space left|磁盘已满/i;
    const classifyError = error => {
        const name = typeof error?.name === 'string' ? error.name : '';
        const raw = String(error?.message || error || '');
        if (name === 'BackupReadinessError') return 'integrity';
        if (diskFull.test(name + ' ' + raw)) return 'space';
        if (/QuotaExceededError|quota (?:has been )?exceeded|配额不足/i.test(name + ' ' + raw)) return 'quota';
        if (/NotAllowedError|SecurityError|EACCES|EPERM|permission|权限|授权.*撤销/i.test(name + ' ' + raw)) return 'permission';
        if (/StorageConflictError/.test(name)) return 'conflict';
        if (/StorageDataError|IntegrityError/.test(name) || /分块不完整|条数不完整|数据缺失|校验失败/.test(raw)) return 'integrity';
        if (/AbortError/.test(name) || /transaction was aborted|事务.*中止/i.test(raw)) return 'abort';
        if (/InvalidStateError|DatabaseClosedError/.test(name) || /connection is closing|database.*closed|backing store|leveldb|ioerror|数据库底层无法打开|无法打开导入暂存数据库/i.test(raw)) return 'database';
        if (/存储空间不足|存储已满/.test(raw) && !/可能|或浏览器/.test(raw)) return 'space';
        return 'unknown';
    };
    const formatError = (error, { operation } = {}) => {
        const label = labels[operationOf(operation)] || '操作';
        const category = classifyError(error);
        const messages = {
            space: (diskFull.test(String(error?.message || error)) ? '磁盘已满' : '可用存储空间不足')
                + '，无法完成本次写入。请保留已有完整备份，释放空间或更换保存位置后重试。',
            quota: '浏览器存储配额不足。请保留已有备份，检查可用空间后重试，或分批导入。',
            permission: '无法访问目标目录，请检查文件授权或重新选择保存位置。',
            conflict: '数据在操作期间发生变化，请暂停其他操作后重试。',
            integrity: '数据完整性检查未通过，已停止本次操作。请保留现有数据和备份，并查看诊断信息。',
            abort: '数据库事务已中止，请暂停其他操作后重试；反复发生时请查看诊断信息。',
            database: '数据库暂时无法访问，请先关闭并重开软件；反复发生时请查看诊断信息。',
            unknown: `${label}未完成，请重试；反复发生时请查看诊断信息。`
        };
        return messages[category];
    };
    const errorNames = new Set(['Error', 'TypeError', 'RangeError', 'DOMException', 'QuotaExceededError', 'AbortError',
        'InvalidStateError', 'NotAllowedError', 'SecurityError', 'UnknownError', 'StorageConflictError',
        'StorageDataError', 'StoragePausedError', 'DatabaseClosedError', 'IntegrityError', 'BackupReadinessError', 'IOException']);
    const errorName = error => errorNames.has(error?.name) ? error.name : 'Error';
    const safeCode = value => typeof value === 'string' && /^[a-z][a-z0-9-]{0,47}$/.test(value) ? value : 'unknown';
    const cleanSpace = snapshot => ({ native: sanitizeNative(snapshot?.native), quota: sanitizeQuota(snapshot?.quota),
        output: sanitizeOutput(snapshot?.output), measuredAt: byteCount(snapshot?.measuredAt) });
    const rememberFailure = (error, { operation, stage, kind, part, snapshot, target, progressBytes, totalBytes } = {}) => {
        const item = { at: Date.now(), operation: operationOf(operation), stage: safeCode(stage),
            kind: recordKinds.has(kind) ? kind : 'unknown', name: errorName(error),
            category: classifyError(error), cause: error?.cause ? errorName(error.cause) : '',
            part: byteCount(part), progressBytes: byteCount(progressBytes), totalBytes: byteCount(totalBytes),
            target: outputTargets.has(target) || target === 'database' || target === 'browser' ? target : 'unknown',
            active: active ? active.kind : null,
            runtime: sanitizeRuntime(snapshot?.runtime),
            space: cleanSpace(snapshot) };
        // Deliberately no error.message, paths, logical keys, card names, content or secrets.
        failures.push(item);
        if (failures.length > 20) failures.shift();
        return item;
    };
    const recordFailure = (error, context) => JSON.parse(JSON.stringify(rememberFailure(error, context)));
    // Capture ownership and the open file synchronously, before cleanup can remove the partial file.
    // A slow quota service must never delay abort, unlock or retry, or overwrite a later failure.
    const captureFailure = async (error, context, session) => {
        try {
            const item = rememberFailure(error, context);
            item.beforeSpace = context?.snapshot ? item.space : null;
            item.space = cleanSpace(null);
            const latest = await readSpace(session);
            item.space = cleanSpace(latest);
            item.runtime = latest.runtime || item.runtime;
        } catch (_) { /* Diagnostics must not hide the original failure. */ }
    };
    const diagnostics = () => JSON.parse(JSON.stringify(failures));
    window.RPStorageOperations = Object.freeze({ tryAcquire, release, current, busyMessage, readSpace,
        readOutput, assessSpace, classifyError, formatError, recordFailure, captureFailure, diagnostics });
})();
