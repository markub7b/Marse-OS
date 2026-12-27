package os.marse.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Direct-Boot-safe receiver that automatically launches Marse OS after a reboot,
 * Quick-Start power-on, unlock, or APK update on both Android TV and Android phones
 * while keeping the stock Google TV / TCL launcher 100% enabled (zero black-screen risk).
 */
class MarseBootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (!SUPPORTED_ACTIONS.contains(action)) return

        val prefs = MarseHomeAccessibilityService.getBootPrefs(context)
        if (MarseHomeAccessibilityService.isUserUnlockedSafe(context)) {
            MarseHomeAccessibilityService.syncPrefsToDeviceProtectedStorage(context)
        }

        val bootEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
            true
        )
        if (!bootEnabled) return

        val isTv = MainActivity.detectIsAndroidTv(context)
        val source = when (action) {
            Intent.ACTION_LOCKED_BOOT_COMPLETED -> "LOCKED_BOOT"
            Intent.ACTION_BOOT_COMPLETED -> "BOOT_COMPLETED"
            Intent.ACTION_USER_UNLOCKED -> "USER_UNLOCKED"
            Intent.ACTION_MY_PACKAGE_REPLACED -> "PACKAGE_REPLACED"
            else -> "QUICKBOOT"
        }

        // Always mark pending takeover in Direct Boot storage first
        MarseHomeAccessibilityService.markPendingBootLaunch(context)

        // On phones, never attempt to draw over the lock screen during early locked boot
        if (!isTv && (action == Intent.ACTION_LOCKED_BOOT_COMPLETED || MarseHomeAccessibilityService.isDeviceLocked(context))) {
            MarseHomeAccessibilityService.recordAutoLaunchEvent(
                context,
                source,
                "WAITING_UNLOCK",
                "Čaká na odomknutie telefónu"
            )
            return
        }

        // On Android TV during LOCKED_BOOT_COMPLETED, try early start AND keep pending flag until
        // BOOT_COMPLETED / Accessibility follow-up finishes in case Google TV loads later.
        val launched = MarseHomeAccessibilityService.launchMainActivityWithLogging(
            context = context,
            source = source,
            recordOnSuccess = true
        )

        if (!launched) {
            MarseHomeAccessibilityService.recordAutoLaunchEvent(
                context,
                source,
                "WAITING_ACCESSIBILITY",
                "Priame spustenie blokované, preberá Prístupnosť"
            )
        } else if (action != Intent.ACTION_LOCKED_BOOT_COMPLETED && !isTv) {
            // On phones once unlocked and opened cleanly, clear pending flag so it won't re-fire
            MarseHomeAccessibilityService.clearPendingBootLaunch(context)
        }

        // Ask bound AccessibilityService to run extended staged follow-ups on TV
        if (isTv) {
            MarseHomeAccessibilityService.notifyBootBroadcast(source)
        }
    }

    companion object {
        private val SUPPORTED_ACTIONS: Set<String> = buildSet {
            add(Intent.ACTION_BOOT_COMPLETED)
            add(Intent.ACTION_USER_UNLOCKED)
            add(Intent.ACTION_MY_PACKAGE_REPLACED)
            add("android.intent.action.QUICKBOOT_POWERON")
            add("com.htc.intent.action.QUICKBOOT_POWERON")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                add(Intent.ACTION_LOCKED_BOOT_COMPLETED)
            }
        }
    }
}
