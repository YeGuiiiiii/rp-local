package com.rphub.app;

import android.content.Context;
import java.io.File;

/**
 * [2.9.165] 备份文件的读 / 删 / 改名只允许落在应用自己的备份目录里。
 *
 * 背景：AndroidBridge 通过 addJavascriptInterface 挂在主 WebView 上，Android 会把桥对象
 * 注入该 WebView 的**所有** frame（包括跨域的广场 iframe）。而这三个接口在 useFolder=false
 * 分支直接 new File(调用方给的绝对路径)，没有任何目录限制，等于把「读 / 删应用有权限的
 * 任意文件」交给了页面里的任意脚本。这里统一收口：只认 getExternalFilesDir(null)/backups
 * 之下的文件，路径先规范化再比较，符号链接与 .. 都越不出去。
 */
public final class BackupPaths {
    private BackupPaths() {}

    public static File base(Context context) {
        File root = context == null ? null : context.getExternalFilesDir(null);
        if (root == null && context != null) root = context.getFilesDir();
        return new File(root, "backups");
    }

    public static boolean isAllowed(Context context, String path) {
        if (path == null) return false;
        String trimmed = path.trim();
        if (trimmed.isEmpty()) return false;
        try {
            String basePath = base(context).getCanonicalPath();
            String targetPath = new File(trimmed).getCanonicalPath();
            // 必须是备份目录之下的文件；目录本身不算。
            return targetPath.startsWith(basePath + File.separator);
        } catch (Exception error) {
            return false;
        }
    }
}
