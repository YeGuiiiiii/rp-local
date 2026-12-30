package com.rphub.app;

import android.Manifest;
import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.util.UUID;

/** Posts a generic system notification when the saved chat reply is ready in the background. */
public final class ReplyNotifications {
    private static final String CHANNEL_ID = "rplocal_reply_complete";
    private static final String QUIET_CHANNEL_ID = "rplocal_reply_complete_quiet";
    private static final int NOTIFICATION_ID = 0x52504c01;
    private static final int REQUEST_PERMISSION = 0x5250;
    private static final String ENABLED = "enabled";
    private static final String BANNER = "banner";
    private static final String PERMISSION_ANSWERED = "permission_answered";
    private static final String BRIDGE = "RPReplyNotificationsBridge";
    private static final String CHANGE_EVENT = "window.dispatchEvent(new Event('rplocal-reply-notifications-change'))";
    private static ReplyNotifications instance;

    private final Activity activity;
    private final WebView webView;
    private final SharedPreferences preferences;
    private volatile String pageToken;
    // Main thread only: recheck visibility when the WebView callback is delivered.
    private boolean visible;
    private boolean permissionPending;
    private boolean legacyNovelPending;
    private long lastPostedAt = -1000;

    private ReplyNotifications(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
        this.preferences = activity.getSharedPreferences("reply_notifications", Context.MODE_PRIVATE);
    }

    public static void install(Activity activity, WebView webView) {
        instance = new ReplyNotifications(activity, webView);
        webView.addJavascriptInterface(instance, BRIDGE);
    }

    public static void pageStarted(WebView webView) {
        if (instance != null && instance.webView == webView) instance.pageToken = null;
    }

    public static void pageFinished(WebView webView, String url) {
        ReplyNotifications current = instance;
        if (current == null || current.webView != webView || !isLocalEntry(url) || !isLocalEntry(webView.getUrl())) return;
        String token = UUID.randomUUID().toString();
        current.pageToken = token;
        // addJavascriptInterface is injected into every frame. Give only the locally served
        // top page the capability, and rotate it whenever the document is loaded again.
        webView.evaluateJavascript("(function(){"
            + "if(window!==window.top||location.origin!=='https://sta1n156.github.io'"
            + "||!['/RP-Hub','/RP-Hub/','/RP-Hub/index.html'].includes(location.pathname))return;"
            + "var bridge=window.RPReplyNotificationsBridge; if(!bridge)return;"
            + "var token='" + token + "';"
            + "window.RPReplyNotifications=Object.freeze({"
            + "getReplyNotificationState:function(){return bridge.state(token);},"
            + "setReplyNotificationsEnabled:function(value){bridge.setEnabled(token,!!value);},"
            + "setReplyNotificationBanner:function(value){bridge.setBanner(token,!!value);},"
            + "openReplyNotificationSettings:function(){bridge.openSettings(token,false);},"
            + "openReplyNotificationChannelSettings:function(){bridge.openSettings(token,true);},"
            + "notifyReplyComplete:function(){bridge.notifyComplete(token);}});"
            + "window.RPLocalMoyun=Object.freeze({open:function(){return bridge.openMoyun(token);}});"
            + CHANGE_EVENT + ";})();", null);
    }

    private static boolean isLocalEntry(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        if (!"https".equals(uri.getScheme()) || !"sta1n156.github.io".equals(uri.getEncodedAuthority())) return false;
        String path = uri.getEncodedPath();
        return "/RP-Hub".equals(path) || "/RP-Hub/".equals(path) || "/RP-Hub/index.html".equals(path);
    }

    public static void setVisible(Activity activity, boolean visible) {
        if (instance != null && instance.activity == activity) instance.visible = visible;
    }

    public static void resume(Activity activity) {
        ReplyNotifications current = instance;
        if (current == null || current.activity != activity) return;
        current.dispatchChange();
        if (current.legacyNovelPending && isLocalEntry(current.webView.getUrl())) {
            current.legacyNovelPending = false;
            current.webView.evaluateJavascript("window.rphubOpenLegacyNovel?.()", null);
        }
    }

    public static void destroy(Activity activity) {
        if (instance != null && instance.activity == activity) {
            instance.pageToken = null;
            instance = null;
        }
    }

    public static void permissionResult(Activity activity, int requestCode, int[] results) {
        ReplyNotifications current = instance;
        if (current == null || current.activity != activity || requestCode != REQUEST_PERMISSION) return;
        current.permissionPending = false;
        if (results.length > 0) current.preferences.edit().putBoolean(PERMISSION_ANSWERED, true).apply();
        current.dispatchChange();
    }

    @JavascriptInterface public boolean openMoyun(String token) {
        if (!accepts(token)) return false;
        activity.runOnUiThread(() -> {
            if (isActive(token)) MoyunActivity.open(activity);
        });
        return true;
    }

    static void openLegacyNovel() {
        ReplyNotifications current = instance;
        if (current != null) current.legacyNovelPending = true;
    }

    private boolean accepts(String token) {
        String expected = pageToken;
        return expected != null && expected.equals(token);
    }

    private boolean isActive(String token) {
        return accepts(token) && !activity.isFinishing() && !activity.isDestroyed() && isLocalEntry(webView.getUrl());
    }

    private void dispatchChange() {
        if (pageToken != null && isLocalEntry(webView.getUrl())) webView.evaluateJavascript(CHANGE_EVENT, null);
    }

    private NotificationManager manager() {
        return (NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
    }

    private boolean bannerEnabled() {
        // Existing installations already use a high priority channel.
        return preferences.getBoolean(BANNER, true);
    }

    private String channelId(boolean banner) {
        return banner ? CHANNEL_ID : QUIET_CHANNEL_ID;
    }

    private String access(NotificationManager manager, String channelId) {
        if (manager == null) return "blocked";
        if (Build.VERSION.SDK_INT >= 33
                && activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            boolean canRequest = !preferences.getBoolean(PERMISSION_ANSWERED, false)
                || activity.shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS);
            return canRequest ? "permission" : "blocked";
        }
        if (Build.VERSION.SDK_INT >= 24 && !manager.areNotificationsEnabled()) return "blocked";
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = manager.getNotificationChannel(channelId);
            if (channel != null && channel.getImportance() == NotificationManager.IMPORTANCE_NONE) return "blocked";
        }
        return "ready";
    }

    private void createChannel(NotificationManager manager, boolean banner) {
        String id = channelId(banner);
        if (manager != null && Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(id) == null) {
            NotificationChannel channel = new NotificationChannel(id, banner ? "回复完成提醒" : "回复完成提醒（静默）",
                banner ? NotificationManager.IMPORTANCE_HIGH : NotificationManager.IMPORTANCE_LOW);
            channel.setDescription(banner ? "回复保存后显示系统横幅" : "回复保存后只在通知栏显示");
            if (!banner) {
                channel.setSound(null, null);
                channel.enableVibration(false);
            }
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
    }

    @JavascriptInterface
    public String state(String token) {
        if (!accepts(token)) return "";
        boolean banner = bannerEnabled();
        return "{\"enabled\":" + preferences.getBoolean(ENABLED, false) + ",\"banner\":" + banner
            + ",\"access\":\"" + access(manager(), channelId(banner)) + "\"}";
    }

    @JavascriptInterface
    public void setEnabled(String token, boolean enabled) {
        if (!accepts(token)) return;
        activity.runOnUiThread(() -> {
            if (!isActive(token) || !visible) return;
            preferences.edit().putBoolean(ENABLED, enabled).apply();
            NotificationManager manager = manager();
            if (enabled) {
                boolean banner = bannerEnabled();
                createChannel(manager, banner);
                if (Build.VERSION.SDK_INT >= 33 && !permissionPending && "permission".equals(access(manager, channelId(banner)))) {
                    permissionPending = true;
                    try {
                        activity.requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQUEST_PERMISSION);
                    } catch (RuntimeException failure) {
                        permissionPending = false;
                        Log.w("ReplyNotifications", "Could not request notification permission", failure);
                    }
                }
            } else if (manager != null) {
                manager.cancel(NOTIFICATION_ID);
            }
            dispatchChange();
        });
    }

    @JavascriptInterface
    public void setBanner(String token, boolean banner) {
        if (!accepts(token)) return;
        activity.runOnUiThread(() -> {
            if (!isActive(token) || !visible || !preferences.getBoolean(ENABLED, false)) return;
            createChannel(manager(), banner);
            preferences.edit().putBoolean(BANNER, banner).apply();
            dispatchChange();
        });
    }

    @JavascriptInterface
    public void openSettings(String token, boolean channelOnly) {
        if (!accepts(token)) return;
        activity.runOnUiThread(() -> {
            if (!isActive(token) || !visible || !preferences.getBoolean(ENABLED, false)) return;
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager manager = manager();
                String id = channelId(bannerEnabled());
                NotificationChannel channel = manager == null ? null : manager.getNotificationChannel(id);
                if (channel != null && manager.areNotificationsEnabled()
                        && (channelOnly || channel.getImportance() == NotificationManager.IMPORTANCE_NONE)) {
                    Intent settings = new Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName()).putExtra(Settings.EXTRA_CHANNEL_ID, id);
                    if (open(settings)) return;
                }
                if (open(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, activity.getPackageName()))) return;
            }
            open(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", activity.getPackageName(), null)));
        });
    }

    private boolean open(Intent intent) {
        try {
            activity.startActivity(intent);
            return true;
        } catch (RuntimeException failure) {
            return false;
        }
    }

    @JavascriptInterface
    public void notifyComplete(String token) {
        if (!accepts(token)) return;
        activity.runOnUiThread(() -> {
            if (!isActive(token) || visible || !preferences.getBoolean(ENABLED, false)) return;
            NotificationManager manager = manager();
            boolean banner = bannerEnabled();
            String id = channelId(banner);
            if (!"ready".equals(access(manager, id))) return;
            long now = SystemClock.elapsedRealtime();
            if (now - lastPostedAt < 1000) return;
            try {
                createChannel(manager, banner);
                Intent launch = new Intent(activity, activity.getClass()).setAction(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_LAUNCHER)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
                PendingIntent tap = PendingIntent.getActivity(activity, 0, launch, flags);
                Notification.Builder builder;
                if (Build.VERSION.SDK_INT >= 26) builder = new Notification.Builder(activity, id);
                else builder = new Notification.Builder(activity).setPriority(banner ? Notification.PRIORITY_HIGH : Notification.PRIORITY_LOW)
                    .setDefaults(banner ? Notification.DEFAULT_ALL : 0);
                manager.notify(NOTIFICATION_ID, builder.setSmallIcon(android.R.drawable.stat_notify_chat)
                    .setContentTitle("回复已生成").setContentText("点此返回 RP-local 查看。")
                    .setCategory(Notification.CATEGORY_MESSAGE).setVisibility(Notification.VISIBILITY_PRIVATE)
                    .setContentIntent(tap).setAutoCancel(true).build());
                lastPostedAt = now;
            } catch (RuntimeException failure) {
                // Notification permission or the channel can change after the state check.
                Log.w("ReplyNotifications", "Could not post reply notification", failure);
            }
        });
    }
}
