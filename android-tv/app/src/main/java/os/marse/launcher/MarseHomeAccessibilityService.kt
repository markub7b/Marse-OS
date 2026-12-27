package os.marse.launcher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import java.lang.ref.WeakReference

/**
 * Safe Home-button override & boot auto-start helper for Android TV & Google TV.
 *
 * Keeps the stock Google TV / TCL launcher 100% ENABLED (eliminating black-screen risks on reboot):
 * - Intercepts KEYCODE_HOME immediately when delivered by Android Accessibility.
 * - Watches foreground window changes and returns immediately to Marse OS whenever the stock TV launcher opens.
 * - Launches Marse OS automatically after a reboot/Quick-Start power-on (including delayed takeover if
 *   Google TV finishes initializing a few seconds later).
 * - Provides a zero-ADB fallback to put the TV into instant Quick-Start Standby (screen sleep).
 */
class MarseHomeAccessibilityService : AccessibilityService() {

    private var lastRedirectElapsedMs: Long = 0L
    private val mainHandler = Handler(Looper.getMainLooper())
    private val bootFollowupRunnables = ArrayList<Runnable>()

    override fun onServiceConnected() {
        super.onServiceConnected()
        activeInstance = WeakReference(this)
        maybeLaunchAfterBoot()
    }

    override fun onUnbind(intent: Intent?): Boolean {
        clearBootFollowups()
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        clearBootFollowups()
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        super.onDestroy()
    }

    private fun clearBootFollowups() {
        for (r in bootFollowupRunnables) {
            mainHandler.removeCallbacks(r)
        }
        bootFollowupRunnables.clear()
    }

    private fun maybeLaunchAfterBoot() {
        if (!MainActivity.detectIsAndroidTv(this)) return

        val prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val bootEnabled = prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)
        if (!bootEnabled) return

        val pendingBoot = prefs.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)
        val inBootWindow = SystemClock.elapsedRealtime() < BOOT_WINDOW_MS
        if (!pendingBoot && !inBootWindow) return

        clearPendingBootLaunch(this)
        launchMarseHome(force = true)

        // Google TV / TCL launcher often finishes booting 2-6s after Accessibility connects.
        // Re-check gently so Marse OS cleanly stays on top after restart without disabling Google TV.
        clearBootFollowups()
        val delaysMs = longArrayOf(2200L, 5500L)
        for (delay in delaysMs) {
            val task = Runnable {
                val latestPrefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                if (!latestPrefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)) return@Runnable
                val activePkg = try {
                    rootInActiveWindow?.packageName?.toString()?.trim().orEmpty()
                } catch (e: Exception) {
                    ""
                }
                if (activePkg.isEmpty() || isStockLauncherPackage(activePkg)) {
                    launchMarseHome(force = true)
                }
            }
            bootFollowupRunnables.add(task)
            mainHandler.postDelayed(task, delay)
        }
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
        val homeOverrideEnabled = prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)
        val bootEnabled = prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)

        // Handle delayed boot takeover if BootReceiver flagged a fresh restart
        if (bootEnabled && prefs.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)) {
            clearPendingBootLaunch(this)
            launchMarseHome(force = true)
            return
        }

        if (!homeOverrideEnabled) {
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
                        or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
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
        clearBootFollowups()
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
        const val KEY_BOOT_AUTO_START_ENABLED = "boot_auto_start_enabled"
        const val KEY_PENDING_BOOT_LAUNCH = "pending_boot_launch"
        private const val REDIRECT_COOLDOWN_MS = 180L
        private const val BOOT_WINDOW_MS = 180_000L

        @Volatile
        private var activeInstance: WeakReference<MarseHomeAccessibilityService>? = null

        @Volatile
        var lastForegroundAppPackage: String = ""

        fun markPendingBootLaunch(context: Context) {
            try {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_PENDING_BOOT_LAUNCH, true)
                    .apply()
            } catch (e: Exception) {
                // Ignore pref failure
            }
        }

        fun clearPendingBootLaunch(context: Context) {
            try {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean(KEY_PENDING_BOOT_LAUNCH, false)
                    .apply()
            } catch (e: Exception) {
                // Ignore pref failure
            }
        }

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
