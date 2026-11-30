package com.rphub.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.widget.Toast;

public final class RenderRecovery {
    private static final long NO_AUTOMATIC_RECOVERY = -1;

    private RenderRecovery() {}

    public static void recreate(final Activity activity) {
        long delay = RecoveryWindow.nextDelay(SystemClock.elapsedRealtime());
        if (activity.isFinishing() || activity.isDestroyed()) return;
        if (delay == NO_AUTOMATIC_RECOVERY) {
            new AlertDialog.Builder(activity)
                .setTitle("网页内核连续崩溃")
                .setMessage("已暂停自动重载。本机存档没有被清除；崩溃前尚未保存的内容可能未写入。请检查系统网页组件或系统更新，也可以手动重试。")
                .setPositiveButton("重试", (dialog, which) -> {
                    RecoveryWindow.reset();
                    if (!activity.isFinishing() && !activity.isDestroyed()) activity.recreate();
                })
                .setNegativeButton("退出", (dialog, which) -> activity.finish())
                .setCancelable(false)
                .show();
            return;
        }
        if (delay > 0) Toast.makeText(activity, "网页内核正在恢复", Toast.LENGTH_LONG).show();
        new Handler(Looper.getMainLooper()).postDelayed(new Runnable() {
            @Override public void run() {
                if (!activity.isFinishing() && !activity.isDestroyed()) activity.recreate();
            }
        }, delay);
    }
}

final class RecoveryWindow {
    private static final long STABLE_WINDOW_MS = 60000;
    private static final int MAX_AUTOMATIC_RECOVERIES = 1;
    private static long lastCrash;
    private static int crashCount;

    static synchronized long nextDelay(long now) {
        if (now - lastCrash >= STABLE_WINDOW_MS) reset();
        lastCrash = now;
        return ++crashCount > MAX_AUTOMATIC_RECOVERIES ? -1 : 0;
    }

    static synchronized void reset() {
        lastCrash = 0;
        crashCount = 0;
    }
}
