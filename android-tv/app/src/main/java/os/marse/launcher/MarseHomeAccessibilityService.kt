package os.marse.launcher

import android.accessibilityservice.AccessibilityService
import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.os.UserManager
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent
import org.json.JSONObject
import java.lang.ref.WeakReference

/**
 * Safe Home-button override, Direct-Boot-safe auto-start, and standby wake monitor
 * for Android TV, Google TV, and Android phones.
 *
 * Keeps stock launchers (including Google TV) 100% ENABLED (zero black-screen risk on reboot):
 * - Uses Device Protected Storage so boot flags never crash during LOCKED_BOOT_COMPLETED.
 * - Intercepts KEYCODE_HOME immediately when delivered by Android Accessibility.
 * - Runs extended staged checks (1.5s, 3.5s, 6.5s, 11s, 18s) after restart or Quick-Start wake,
 *   stopping immediately if the user opens another app (e.g. Magio TV, YouTube, Settings).
 * - Respects phone lock screen (waits for ACTION_USER_PRESENT before opening after wake/boot).
 * - Records the last auto-launch trigger and result for in-app diagnostics.
 */
class MarseHomeAccessibilityService : AccessibilityService() {

    private var lastRedirectElapsedMs: Long = 0L
    private val mainHandler = Handler(Looper.getMainLooper())
    private val bootFollowupRunnables = ArrayList<Runnable>()
    private var wakeReceiverRegistered = false

    private val wakeReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent?) {
            val action = intent?.action ?: return
            handleWakeOrUnlock(action)
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        activeInstance = WeakReference(this)
        if (isUserUnlockedSafe(this)) {
            syncPrefsToDeviceProtectedStorage(this)
        }
        registerWakeReceiver()
        maybeLaunchAfterBoot(sourceOverride = null)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        unregisterWakeReceiver()
        clearBootFollowups()
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        unregisterWakeReceiver()
        clearBootFollowups()
        if (activeInstance?.get() === this) {
            activeInstance = null
        }
        super.onDestroy()
    }

    private fun registerWakeReceiver() {
        if (wakeReceiverRegistered) return
        try {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_USER_PRESENT)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(wakeReceiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(wakeReceiver, filter)
            }
            wakeReceiverRegistered = true
        } catch (e: Exception) {
            wakeReceiverRegistered = false
        }
    }

    private fun unregisterWakeReceiver() {
        if (!wakeReceiverRegistered) return
        try {
            unregisterReceiver(wakeReceiver)
        } catch (e: Exception) {
            // Ignore if already unregistered
        } finally {
            wakeReceiverRegistered = false
        }
    }

    private fun clearBootFollowups() {
        for (r in bootFollowupRunnables) {
            mainHandler.removeCallbacks(r)
        }
        bootFollowupRunnables.clear()
    }

    private fun handleWakeOrUnlock(action: String) {
        val isTv = MainActivity.detectIsAndroidTv(this)
        val prefs = getBootPrefs(this)
        val bootEnabled = prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)
        val wakeEnabled = prefs.getBoolean(KEY_WAKE_AUTO_START_ENABLED, true)
        val pendingBoot = prefs.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)

        if (isTv) {
            if (action == Intent.ACTION_SCREEN_ON) {
                if (!wakeEnabled && !(pendingBoot && bootEnabled)) return
                val source = if (pendingBoot) "BOOT_WAKE" else "SCREEN_ON"
                if (pendingBoot) clearPendingBootLaunch(this)
                launchMarseHome(force = true, source = source)
                scheduleStagedFollowups(
                    delaysMs = WAKE_FOLLOWUP_DELAYS_MS,
                    source = source,
                    requireBootFlag = false
                )
            } else if (action == Intent.ACTION_USER_PRESENT && pendingBoot && bootEnabled) {
                clearPendingBootLaunch(this)
                launchMarseHome(force = true, source = "USER_PRESENT")
                scheduleStagedFollowups(
                    delaysMs = BOOT_FOLLOWUP_DELAYS_MS,
                    source = "BOOT_FOLLOWUP",
                    requireBootFlag = true
                )
            }
            return
        }

        // Phone: never fight the lock screen; only act after ACTION_USER_PRESENT (unlock)
        if (action != Intent.ACTION_USER_PRESENT) return

        if (pendingBoot && bootEnabled) {
            clearPendingBootLaunch(this)
            launchMarseHome(force = true, source = "USER_PRESENT")
            return
        }

        if (!wakeEnabled) return

        val activePkg = readActivePackageName()
        if (activePkg.isEmpty() || isStockLauncherPackage(activePkg)) {
            launchMarseHome(force = true, source = "PHONE_WAKE")
        }
    }

    fun triggerBootFollowupWindow(source: String) {
        if (!MainActivity.detectIsAndroidTv(this)) return
        val prefs = getBootPrefs(this)
        if (!prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)) return
        mainHandler.post {
            scheduleStagedFollowups(
                delaysMs = BOOT_FOLLOWUP_DELAYS_MS,
                source = source,
                requireBootFlag = true
            )
        }
    }

    private fun maybeLaunchAfterBoot(sourceOverride: String?) {
        val isTv = MainActivity.detectIsAndroidTv(this)
        val prefs = getBootPrefs(this)
        val bootEnabled = prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)
        if (!bootEnabled) return

        val pendingBoot = prefs.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)
        val inBootWindow = SystemClock.elapsedRealtime() < BOOT_WINDOW_MS
        if (!pendingBoot && !inBootWindow) return

        // On phones wait until lock screen is cleared before opening Marse OS
        if (!isTv && isDeviceLocked(this)) {
            markPendingBootLaunch(this)
            recordAutoLaunchEvent(this, sourceOverride ?: "SERVICE_BOOT", "WAITING_UNLOCK", "Čaká na odomknutie obrazovky")
            return
        }

        val source = sourceOverride ?: if (pendingBoot) "BOOT_SERVICE" else "EARLY_BOOT"
        clearPendingBootLaunch(this)
        launchMarseHome(force = true, source = source)

        if (isTv) {
            scheduleStagedFollowups(
                delaysMs = BOOT_FOLLOWUP_DELAYS_MS,
                source = "BOOT_FOLLOWUP",
                requireBootFlag = true
            )
        }
    }

    private fun scheduleStagedFollowups(
        delaysMs: LongArray,
        source: String,
        requireBootFlag: Boolean
    ) {
        clearBootFollowups()
        for (delay in delaysMs) {
            val task = Runnable {
                val latestPrefs = getBootPrefs(this)
                val stillEnabled = if (requireBootFlag) {
                    latestPrefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)
                } else {
                    latestPrefs.getBoolean(KEY_WAKE_AUTO_START_ENABLED, true) ||
                        latestPrefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)
                }
                if (!stillEnabled) {
                    clearBootFollowups()
                    return@Runnable
                }
                val activePkg = readActivePackageName()
                // If user deliberately opened another real app (Magio TV, YouTube, Settings...), stop nagging.
                if (activePkg.isNotEmpty() && activePkg != packageName && !isStockLauncherPackage(activePkg)) {
                    if (!IGNORED_PACKAGES.contains(activePkg)) {
                        clearBootFollowups()
                    }
                    return@Runnable
                }
                if (activePkg.isEmpty() || isStockLauncherPackage(activePkg)) {
                    launchMarseHome(force = true, source = source)
                }
            }
            bootFollowupRunnables.add(task)
            mainHandler.postDelayed(task, delay)
        }
    }

    private fun readActivePackageName(): String {
        return try {
            rootInActiveWindow?.packageName?.toString()?.trim().orEmpty()
        } catch (e: Exception) {
            ""
        }
    }

    override fun onKeyEvent(event: KeyEvent?): Boolean {
        if (event == null) {
            return super.onKeyEvent(event)
        }

        // Handle 1-click remote Settings button learning mode (ignores nav/back/home/volume/power)
        if (isCaptureModeActive() && !isReservedNavKey(event.keyCode)) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                saveCapturedSettingsKey(this, event.keyCode, event.scanCode)
                notifyMainActivityCaptureEvent(event.keyCode, event.scanCode)
            }
            return true
        }

        // Record last pressed non-navigation key for troubleshooting remote button codes
        if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 && !isReservedNavKey(event.keyCode)) {
            recordLastRemoteKey(this, event.keyCode, event.scanCode)
        }

        // Intercept TV remote Settings / Gear / Quick-Settings Dashboard button globally (even inside YouTube!)
        if (isSettingsTriggerKey(this, event.keyCode, event.scanCode)) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                openMarseQuickSettings(this)
            }
            return true
        }

        if (event.keyCode != KeyEvent.KEYCODE_HOME) {
            return super.onKeyEvent(event)
        }

        val prefs = getBootPrefs(this)
        if (!prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)) {
            return super.onKeyEvent(event)
        }

        if (event.action == KeyEvent.ACTION_DOWN) {
            launchMarseHome(force = true, source = null)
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

        val prefs = getBootPrefs(this)
        val homeOverrideEnabled = prefs.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true)
        val bootEnabled = prefs.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true)

        // Handle delayed boot takeover if BootReceiver flagged a fresh restart
        if (bootEnabled && prefs.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)) {
            if (!MainActivity.detectIsAndroidTv(this) && isDeviceLocked(this)) {
                return
            }
            clearPendingBootLaunch(this)
            launchMarseHome(force = true, source = "BOOT_PENDING")
            if (MainActivity.detectIsAndroidTv(this)) {
                scheduleStagedFollowups(
                    delaysMs = BOOT_FOLLOWUP_DELAYS_MS,
                    source = "BOOT_FOLLOWUP",
                    requireBootFlag = true
                )
            }
            return
        }

        val eventPkg = event.packageName?.toString()?.trim().orEmpty()
        val activePkg = readActivePackageName()

        // Remember real running apps (e.g. Magio TV, YouTube, Netflix) for 1-click resume
        val candidateUserApp = when {
            eventPkg.isNotEmpty() && isTrackableUserApp(eventPkg) -> eventPkg
            activePkg.isNotEmpty() && isTrackableUserApp(activePkg) -> activePkg
            else -> ""
        }
        if (candidateUserApp.isNotEmpty()) {
            lastForegroundAppPackage = candidateUserApp
            // User opened an app explicitly; stop any pending boot takeover checks.
            if (bootFollowupRunnables.isNotEmpty()) {
                clearBootFollowups()
            }
        }

        if (!homeOverrideEnabled) {
            return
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

        launchMarseHome(force = false, source = null)
    }

    private fun launchMarseHome(force: Boolean, source: String?) {
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastRedirectElapsedMs < REDIRECT_COOLDOWN_MS) {
            return
        }
        lastRedirectElapsedMs = now

        val ok = launchMainActivityWithLogging(
            context = this,
            source = source,
            recordOnSuccess = source != null
        )
        if (!ok && source == null) {
            // Keep silent for normal rapid Home redirects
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
            !pkg.startsWith("com.google.android.katniss") &&
            !pkg.startsWith("com.android.launcher") &&
            !pkg.startsWith("com.google.android.apps.nexuslauncher") &&
            !pkg.startsWith("com.sec.android.app.launcher") &&
            !pkg.startsWith("com.miui.home")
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
        const val DP_PREFS_NAME = "marse_launcher_dp_prefs"
        const val KEY_HOME_OVERRIDE_ENABLED = "home_override_enabled"
        const val KEY_BOOT_AUTO_START_ENABLED = "boot_auto_start_enabled"
        const val KEY_WAKE_AUTO_START_ENABLED = "wake_auto_start_enabled"
        const val KEY_PENDING_BOOT_LAUNCH = "pending_boot_launch"
        const val KEY_LAST_AUTO_LAUNCH_AT_MS = "last_auto_launch_at_ms"
        const val KEY_LAST_AUTO_LAUNCH_SOURCE = "last_auto_launch_source"
        const val KEY_LAST_AUTO_LAUNCH_RESULT = "last_auto_launch_result"
        const val KEY_LAST_AUTO_LAUNCH_DETAIL = "last_auto_launch_detail"
        const val KEY_CUSTOM_SETTINGS_KEYCODE = "custom_settings_keycode"
        const val KEY_CUSTOM_SETTINGS_SCANCODE = "custom_settings_scancode"
        const val KEY_LAST_REMOTE_KEYCODE = "last_remote_keycode"
        const val KEY_LAST_REMOTE_SCANCODE = "last_remote_scancode"
        const val KEY_LAST_REMOTE_KEYNAME = "last_remote_keyname"
        const val KEY_LAST_REMOTE_AT_MS = "last_remote_at_ms"
        const val EXTRA_OPEN_QUICK_SETTINGS = "marse_open_quick_settings"

        private const val REDIRECT_COOLDOWN_MS = 180L
        private const val BOOT_WINDOW_MS = 180_000L
        private val BOOT_FOLLOWUP_DELAYS_MS = longArrayOf(1500L, 3500L, 6500L, 11000L, 18000L)
        private val WAKE_FOLLOWUP_DELAYS_MS = longArrayOf(1200L, 3000L, 6000L)

        @Volatile
        private var activeInstance: WeakReference<MarseHomeAccessibilityService>? = null

        @Volatile
        var lastForegroundAppPackage: String = ""

        @Volatile
        private var settingsCaptureUntilElapsedMs: Long = 0L

        @Volatile
        var onSettingsKeyCapturedListener: ((Int, Int) -> Unit)? = null

        fun startSettingsKeyCaptureWindow(durationMs: Long = 12_000L) {
            settingsCaptureUntilElapsedMs = SystemClock.elapsedRealtime() + durationMs.coerceIn(3_000L, 30_000L)
        }

        fun cancelSettingsKeyCaptureWindow() {
            settingsCaptureUntilElapsedMs = 0L
        }

        fun isCaptureModeActive(): Boolean {
            return settingsCaptureUntilElapsedMs > 0L &&
                SystemClock.elapsedRealtime() < settingsCaptureUntilElapsedMs
        }

        fun isReservedNavKey(keyCode: Int): Boolean {
            return when (keyCode) {
                KeyEvent.KEYCODE_DPAD_UP,
                KeyEvent.KEYCODE_DPAD_DOWN,
                KeyEvent.KEYCODE_DPAD_LEFT,
                KeyEvent.KEYCODE_DPAD_RIGHT,
                KeyEvent.KEYCODE_DPAD_CENTER,
                KeyEvent.KEYCODE_ENTER,
                KeyEvent.KEYCODE_NUMPAD_ENTER,
                KeyEvent.KEYCODE_BACK,
                KeyEvent.KEYCODE_HOME,
                KeyEvent.KEYCODE_POWER,
                KeyEvent.KEYCODE_SLEEP,
                KeyEvent.KEYCODE_WAKEUP,
                KeyEvent.KEYCODE_VOLUME_UP,
                KeyEvent.KEYCODE_VOLUME_DOWN,
                KeyEvent.KEYCODE_VOLUME_MUTE,
                KeyEvent.KEYCODE_UNKNOWN -> true
                else -> false
            }
        }

        fun formatKeyName(keyCode: Int): String {
            return try {
                KeyEvent.keyCodeToString(keyCode).removePrefix("KEYCODE_")
            } catch (e: Exception) {
                "KEY_$keyCode"
            }
        }

        fun recordLastRemoteKey(context: Context, keyCode: Int, scanCode: Int) {
            try {
                getBootPrefs(context).edit()
                    .putInt(KEY_LAST_REMOTE_KEYCODE, keyCode)
                    .putInt(KEY_LAST_REMOTE_SCANCODE, scanCode)
                    .putString(KEY_LAST_REMOTE_KEYNAME, formatKeyName(keyCode))
                    .putLong(KEY_LAST_REMOTE_AT_MS, System.currentTimeMillis())
                    .apply()
            } catch (e: Exception) {
                // Ignore prefs errors
            }
        }

        fun saveCapturedSettingsKey(context: Context, keyCode: Int, scanCode: Int) {
            settingsCaptureUntilElapsedMs = 0L
            recordLastRemoteKey(context, keyCode, scanCode)
            try {
                getBootPrefs(context).edit()
                    .putInt(KEY_CUSTOM_SETTINGS_KEYCODE, keyCode)
                    .putInt(KEY_CUSTOM_SETTINGS_SCANCODE, scanCode)
                    .apply()
            } catch (e: Exception) {
                // Ignore prefs errors
            }
        }

        fun clearCapturedSettingsKey(context: Context) {
            settingsCaptureUntilElapsedMs = 0L
            try {
                getBootPrefs(context).edit()
                    .remove(KEY_CUSTOM_SETTINGS_KEYCODE)
                    .remove(KEY_CUSTOM_SETTINGS_SCANCODE)
                    .apply()
            } catch (e: Exception) {
                // Ignore prefs errors
            }
        }

        fun notifyMainActivityCaptureEvent(keyCode: Int, scanCode: Int) {
            onSettingsKeyCapturedListener?.invoke(keyCode, scanCode)
        }

        fun isSettingsTriggerKey(context: Context, keyCode: Int, scanCode: Int): Boolean {
            if (isReservedNavKey(keyCode)) return false
            val prefs = try {
                getBootPrefs(context)
            } catch (e: Exception) {
                null
            }
            if (prefs != null) {
                val customKey = prefs.getInt(KEY_CUSTOM_SETTINGS_KEYCODE, 0)
                val customScan = prefs.getInt(KEY_CUSTOM_SETTINGS_SCANCODE, 0)
                if (customKey > 0 && keyCode == customKey) return true
                if (customScan > 0 && scanCode == customScan) return true
            }
            if (keyCode == KeyEvent.KEYCODE_SETTINGS || keyCode == KeyEvent.KEYCODE_NOTIFICATION) {
                return true
            }
            val keyName = formatKeyName(keyCode).uppercase()
            return keyName.contains("SETTING") || keyName.contains("DASHBOARD") || keyName.contains("QUICK_SETTING")
        }

        fun openMarseQuickSettings(context: Context): Boolean {
            return try {
                val intent = Intent(context, MainActivity::class.java).apply {
                    putExtra(EXTRA_OPEN_QUICK_SETTINGS, true)
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                            or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                            or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
                }
                context.startActivity(intent)
                true
            } catch (e: Exception) {
                MainActivity.openTvSystemSettings(context)
            }
        }

        fun isUserUnlockedSafe(context: Context): Boolean {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    val um = context.getSystemService(Context.USER_SERVICE) as? UserManager
                    um?.isUserUnlocked ?: true
                } catch (e: Exception) {
                    true
                }
            } else {
                true
            }
        }

        fun isDeviceLocked(context: Context): Boolean {
            return try {
                val km = context.getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
                km?.isKeyguardLocked == true
            } catch (e: Exception) {
                false
            }
        }

        /**
         * Returns Device Protected SharedPreferences on Android 7+ so boot receivers
         * and Direct-Boot-aware services NEVER crash before user unlock.
         */
        fun getBootPrefs(context: Context): SharedPreferences {
            return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    val dpCtx = context.createDeviceProtectedStorageContext()
                    dpCtx.getSharedPreferences(DP_PREFS_NAME, Context.MODE_PRIVATE)
                } catch (e: Exception) {
                    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                }
            } else {
                context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            }
        }

        /**
         * Mirrors credential-encrypted preferences into Device Protected Storage once unlocked.
         */
        fun syncPrefsToDeviceProtectedStorage(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.N) return
            if (!isUserUnlockedSafe(context)) return
            try {
                val ce = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                val dp = getBootPrefs(context)
                val editor = dp.edit()
                if (!dp.contains(KEY_HOME_OVERRIDE_ENABLED) && ce.contains(KEY_HOME_OVERRIDE_ENABLED)) {
                    editor.putBoolean(KEY_HOME_OVERRIDE_ENABLED, ce.getBoolean(KEY_HOME_OVERRIDE_ENABLED, true))
                }
                if (!dp.contains(KEY_BOOT_AUTO_START_ENABLED) && ce.contains(KEY_BOOT_AUTO_START_ENABLED)) {
                    editor.putBoolean(KEY_BOOT_AUTO_START_ENABLED, ce.getBoolean(KEY_BOOT_AUTO_START_ENABLED, true))
                }
                if (!dp.contains(KEY_WAKE_AUTO_START_ENABLED) && ce.contains(KEY_WAKE_AUTO_START_ENABLED)) {
                    editor.putBoolean(KEY_WAKE_AUTO_START_ENABLED, ce.getBoolean(KEY_WAKE_AUTO_START_ENABLED, true))
                }
                if (ce.contains(KEY_PENDING_BOOT_LAUNCH) && ce.getBoolean(KEY_PENDING_BOOT_LAUNCH, false)) {
                    editor.putBoolean(KEY_PENDING_BOOT_LAUNCH, true)
                }
                editor.apply()
            } catch (e: Exception) {
                // Ignore sync failure
            }
        }

        fun setBooleanPrefDual(context: Context, key: String, value: Boolean): Boolean {
            var ok = false
            try {
                getBootPrefs(context).edit().putBoolean(key, value).apply()
                ok = true
            } catch (e: Exception) {
                // Fall through
            }
            if (isUserUnlockedSafe(context)) {
                try {
                    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putBoolean(key, value)
                        .apply()
                    ok = true
                } catch (e: Exception) {
                    // Ignore CE write failure
                }
            }
            return ok
        }

        fun markPendingBootLaunch(context: Context) {
            try {
                getBootPrefs(context).edit()
                    .putBoolean(KEY_PENDING_BOOT_LAUNCH, true)
                    .apply()
            } catch (e: Exception) {
                // Ignore pref failure
            }
        }

        fun clearPendingBootLaunch(context: Context) {
            try {
                getBootPrefs(context).edit()
                    .putBoolean(KEY_PENDING_BOOT_LAUNCH, false)
                    .apply()
            } catch (e: Exception) {
                // Ignore pref failure
            }
            if (isUserUnlockedSafe(context)) {
                try {
                    context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                        .edit()
                        .putBoolean(KEY_PENDING_BOOT_LAUNCH, false)
                        .apply()
                } catch (e: Exception) {
                    // Ignore CE failure
                }
            }
        }

        fun recordAutoLaunchEvent(
            context: Context,
            source: String,
            result: String,
            detail: String
        ) {
            try {
                getBootPrefs(context).edit()
                    .putLong(KEY_LAST_AUTO_LAUNCH_AT_MS, System.currentTimeMillis())
                    .putString(KEY_LAST_AUTO_LAUNCH_SOURCE, source)
                    .putString(KEY_LAST_AUTO_LAUNCH_RESULT, result)
                    .putString(KEY_LAST_AUTO_LAUNCH_DETAIL, detail.take(180))
                    .apply()
            } catch (e: Exception) {
                // Ignore diagnostic write error
            }
        }

        fun getLastAutoLaunchJson(context: Context): JSONObject {
            val prefs = getBootPrefs(context)
            return JSONObject().apply {
                put("atMs", prefs.getLong(KEY_LAST_AUTO_LAUNCH_AT_MS, 0L))
                put("source", prefs.getString(KEY_LAST_AUTO_LAUNCH_SOURCE, "").orEmpty())
                put("result", prefs.getString(KEY_LAST_AUTO_LAUNCH_RESULT, "").orEmpty())
                put("detail", prefs.getString(KEY_LAST_AUTO_LAUNCH_DETAIL, "").orEmpty())
            }
        }

        fun launchMainActivityWithLogging(
            context: Context,
            source: String?,
            recordOnSuccess: Boolean
        ): Boolean {
            return try {
                val launchIntent = Intent(context, MainActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK
                            or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                            or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                            or Intent.FLAG_ACTIVITY_SINGLE_TOP
                    )
                }
                context.startActivity(launchIntent)
                if (recordOnSuccess && source != null) {
                    recordAutoLaunchEvent(context, source, "OK", "Marse OS sa úspešne otvoril")
                }
                true
            } catch (e: SecurityException) {
                if (source != null) {
                    recordAutoLaunchEvent(
                        context,
                        source,
                        "BAL_BLOCKED",
                        "Systém zablokoval štart na pozadí (${e.javaClass.simpleName})"
                    )
                }
                false
            } catch (e: Exception) {
                if (source != null) {
                    recordAutoLaunchEvent(
                        context,
                        source,
                        "ERROR",
                        e.message?.take(140) ?: e.javaClass.simpleName
                    )
                }
                false
            }
        }

        fun notifyBootBroadcast(source: String) {
            activeInstance?.get()?.triggerBootFollowupWindow(source)
        }

        fun isServiceCurrentlyBound(): Boolean {
            return activeInstance?.get() != null
        }

        /**
         * Triggers a real delayed launch using the exact same path as boot/wake auto-start.
         */
        fun runAutoStartTest(context: Context, delayMs: Long = 1200L, onComplete: ((Boolean) -> Unit)? = null) {
            val handler = Handler(Looper.getMainLooper())
            val service = activeInstance?.get()
            val targetContext = service ?: context.applicationContext
            handler.postDelayed({
                val ok = launchMainActivityWithLogging(
                    context = targetContext,
                    source = "TEST",
                    recordOnSuccess = true
                )
                onComplete?.invoke(ok)
            }, delayMs.coerceIn(200L, 5000L))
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
