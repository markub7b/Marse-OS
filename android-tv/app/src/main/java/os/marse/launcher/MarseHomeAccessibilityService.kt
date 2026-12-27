package os.marse.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import java.lang.ref.WeakReference

/**
 * Lightweight Home-button override & instant standby helper service for Android TV & Google TV
 * devices (e.g. TCL) where the manufacturer hides the native Default Home App setting.
 *
 * When enabled by the user in Android TV Accessibility Settings:
 * - Intercepts KEYCODE_HOME directly when delivered to Accessibility.
 * - Detects when the stock TV launcher enters foreground and redirects immediately to Marse OS.
 * - Provides a zero-ADB fallback to put the TV into instant Quick-Start Standby (screen sleep).
 */
class MarseHomeAccessibilityService : AccessibilityService() {

    private var lastRedirectElapsedMs: Long = 0L

    override fun onServiceConnected() {
        super.onServiceConnected()
        activeInstance = WeakReference(this)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        super.onDestroy()
    }

    override fun onKeyEvent(event: KeyEvent?): Boolean {
        if (event == null || event.keyCode != KeyEvent.KEYCODE_HOME) {
            return super.onKeyEvent(event)
        }

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)) {
            return super.onKeyEvent(event)
        }

        if (event.action == KeyEvent.ACTION_DOWN) {
            launchMarseHome(force = true)
        }
        return true
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val isWindowEvent = event.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED ||
            event.eventType == AccessibilityEvent.TYPE_WINDOWS_CHANGED
        if (!isWindowEvent) {
            return
        }

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)) {
            return
        }

        val eventPkg = event.packageName?.toString()?.trim().orEmpty()
        val activePkg = try {
            rootInActiveWindow?.packageName?.toString()?.trim().orEmpty()
        } catch (e: Exception) {
            ""
        }

        // Remember real running TV apps (e.g. Magio TV, YouTube, Netflix) for 1-click resume
        val candidateUserApp = when {
            eventPkg.isNotEmpty() && isTrackableUserApp(eventPkg) -> eventPkg
            activePkg.isNotEmpty() && isTrackableUserApp(activePkg) -> activePkg
            else -> ""
        }
        if (candidateUserApp.isNotEmpty()) {
            lastForegroundAppPackage = candidateUserApp
        }

        val pkg = when {
            eventPkg.isNotEmpty() && isStockLauncherPackage(eventPkg) -> eventPkg
            activePkg.isNotEmpty() && isStockLauncherPackage(activePkg) -> activePkg
            else -> ""
        }
        if (pkg.isEmpty() || pkg == packageName || IGNORED_PACKAGES.contains(pkg)) {
            return
        }

        // Never intercept system dialogs, permission prompts, or quick settings side drawers
        val cls = event.className?.toString()?.lowercase().orEmpty()
        if (cls.contains("dialog") || cls.contains("alert") || cls.contains("permission") || cls.contains("quicksettings")) {
            return
        }

        launchMarseHome(force = false)
    }

    private fun launchMarseHome(force: Boolean) {
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastRedirectElapsedMs < REDIRECT_COOLDOWN_MS) {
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

    private fun isTrackableUserApp(pkg: String): Boolean {
        if (pkg.isEmpty() || pkg == packageName || IGNORED_PACKAGES.contains(pkg)) {
            return false
        }
        if (KNOWN_STOCK_TV_LAUNCHERS.contains(pkg)) {
            return false
        }
        return !pkg.startsWith("com.android.inputmethod") &&
            !pkg.startsWith("com.google.android.inputmethod") &&
            !pkg.startsWith("com.google.android.katniss")
    }

    private fun isStockLauncherPackage(pkg: String): Boolean {
        if (pkg == packageName || IGNORED_PACKAGES.contains(pkg)) {
            return false
        }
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
        private const val REDIRECT_COOLDOWN_MS = 350L

        @Volatile
        private var activeInstance: WeakReference<MarseHomeAccessibilityService>? = null

        @Volatile
        var lastForegroundAppPackage: String = ""

        /**
         * Puts the TV/device into instant Quick-Start Standby (same as remote Power press,
         * never a cold power-off/reboot) on Android 9+ without requiring ADB.
         */
        fun sleepScreenNow(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false
            val service = activeInstance?.get() ?: return false
            return try {
                service.performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN)
            } catch (e: Exception) {
                false
            }
        }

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
