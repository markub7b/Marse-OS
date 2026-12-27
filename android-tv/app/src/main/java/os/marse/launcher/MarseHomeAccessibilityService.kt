package os.marse.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent

/**
 * Lightweight Home-button override service for Android TV & Google TV devices (e.g. TCL)
 * where the manufacturer hides the native Default Home App setting.
 *
 * When enabled by the user in Android TV Accessibility Settings, detects when the stock TV
 * launcher enters foreground and redirects immediately to Marse OS.
 */
class MarseHomeAccessibilityService : AccessibilityService() {

    private var lastRedirectElapsedMs: Long = 0L

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)) {
            return
        }

        val pkg = event.packageName?.toString()?.trim().orEmpty()
        if (pkg.isEmpty() || pkg == packageName || IGNORED_PACKAGES.contains(pkg)) {
            return
        }

        // Never intercept system dialogs, permission prompts, or overlay screens
        val cls = event.className?.toString()?.lowercase().orEmpty()
        if (cls.contains("dialog") || cls.contains("alert") || cls.contains("permission") || cls.contains("settings")) {
            return
        }

        if (!isStockLauncherPackage(pkg)) {
            return
        }

        val now = SystemClock.elapsedRealtime()
        if (now - lastRedirectElapsedMs < REDIRECT_COOLDOWN_MS) {
            return
        }
        lastRedirectElapsedMs = now

        try {
            val homeIntent = Intent(this, MainActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                        or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                        or Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
            }
            startActivity(homeIntent)
        } catch (e: Exception) {
            // Ignore transient start failures
        }
    }

    override fun onInterrupt() {
        // Nothing to clean up
    }

    private fun isStockLauncherPackage(pkg: String): Boolean {
        if (KNOWN_STOCK_TV_LAUNCHERS.contains(pkg)) {
            return true
        }
        return try {
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = packageManager.resolveActivity(homeIntent, PackageManager.MATCH_DEFAULT_ONLY)
            val currentHomePkg = resolved?.activityInfo?.packageName
            !currentHomePkg.isNullOrBlank() &&
                currentHomePkg != packageName &&
                currentHomePkg != "android" &&
                !IGNORED_PACKAGES.contains(currentHomePkg) &&
                currentHomePkg == pkg
        } catch (e: Exception) {
            false
        }
    }

    companion object {
        const val PREFS_NAME = "marse_launcher_prefs"
        const val KEY_HOME_OVERRIDE_ENABLED = "home_override_enabled"
        private const val REDIRECT_COOLDOWN_MS = 650L

        private val KNOWN_STOCK_TV_LAUNCHERS = setOf(
            "com.google.android.tvlauncher",
            "com.google.android.apps.tv.launcherx",
            "com.google.android.leanbacklauncher",
            "com.tcl.tv.launcher",
            "com.tcl.home",
            "com.tcl.cyberui",
            "com.tcl.launcher",
            "com.xiaomi.tv.mitvlauncher",
            "com.mitv.tvhome",
            "com.amazon.tv.launcher",
            "com.sony.dtv.homelauncher",
            "com.hisense.tv.launcher",
            "com.philips.tv.launcher"
        )

        private val IGNORED_PACKAGES = setOf(
            "android",
            "com.android.systemui",
            "com.android.settings",
            "com.android.tv.settings",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller"
        )
    }
}
