package os.marse.launcher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build

/**
 * Automatically launches Marse OS after a TV reboot, Quick-Start power-on, or APK update
 * while keeping the stock Google TV / TCL launcher 100% enabled (zero black-screen risk).
 *
 * Works together with:
 * - SYSTEM_ALERT_WINDOW (exempts boot launch from Android 10+ background activity limits)
 * - MarseHomeAccessibilityService (re-asserts Marse OS if Google TV takes foreground seconds later)
 */
class MarseBootReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (!SUPPORTED_ACTIONS.contains(action)) return

        val prefs = context.getSharedPreferences(
            MarseHomeAccessibilityService.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val bootEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
            true
        )
        if (!bootEnabled) return

        // Only auto-start on boot on TV devices (never hijack a phone's lock screen)
        if (!MainActivity.detectIsAndroidTv(context)) return

        // Mark pending takeover so AccessibilityService brings Marse OS to front if Google TV loads later
        MarseHomeAccessibilityService.markPendingBootLaunch(context)

        // Direct launch works immediately when SYSTEM_ALERT_WINDOW is granted via safe ADB setup
        try {
            val launchIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK
                        or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                        or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                        or Intent.FLAG_ACTIVITY_SINGLE_TOP
                )
            }
            context.startActivity(launchIntent)
        } catch (e: Exception) {
            // If Android blocks BAL on this firmware, AccessibilityService.onServiceConnected() handles takeover
        }
    }

    companion object {
        private val SUPPORTED_ACTIONS: Set<String> = buildSet {
            add(Intent.ACTION_BOOT_COMPLETED)
            add(Intent.ACTION_MY_PACKAGE_REPLACED)
            add("android.intent.action.QUICKBOOT_POWERON")
            add("com.htc.intent.action.QUICKBOOT_POWERON")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                add(Intent.ACTION_LOCKED_BOOT_COMPLETED)
            }
        }
    }
}
