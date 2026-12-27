package os.marse.launcher

import android.annotation.SuppressLint
import android.app.UiModeManager
import android.app.role.RoleManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: MarseAndroidBridge
    private var isTvHardware: Boolean = false
    private var safeTopDp: Int = 0
    private var safeBottomDp: Int = 0
    private var safeLeftDp: Int = 0
    private var safeRightDp: Int = 0

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        isTvHardware = detectIsAndroidTv(this)
        configureSystemBars()

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#060709"))
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isFocusable = true
            isFocusableInTouchMode = true

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = false
                textZoom = 100
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    injectSafeAreaInsets()
                }
            }
        }

        bridge = MarseAndroidBridge(this, webView, isTvHardware)
        bridge.warmInstalledAppsCache()
        webView.addJavascriptInterface(bridge, "MarseAndroidBridge")

        if (!isTvHardware) {
            ViewCompat.setOnApplyWindowInsetsListener(webView) { _, windowInsets ->
                val bars = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
                )
                val density = resources.displayMetrics.density.coerceAtLeast(1f)
                safeTopDp = (bars.top / density).toInt()
                safeBottomDp = (bars.bottom / density).toInt()
                safeLeftDp = (bars.left / density).toInt()
                safeRightDp = (bars.right / density).toInt()
                injectSafeAreaInsets()
                windowInsets
            }
        }

        setContentView(webView)
        if (!isTvHardware) {
            ViewCompat.requestApplyInsets(webView)
        }
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
        webView.requestFocus()
    }

    override fun onResume() {
        super.onResume()
        configureSystemBars()
        if (::bridge.isInitialized) {
            bridge.warmInstalledAppsCache()
        }
        if (::webView.isInitialized) {
            injectSafeAreaInsets()
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('marse-launcher-status-changed'));",
                null
            )
            webView.requestFocus()
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_UP) {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));",
                    null
                )
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun injectSafeAreaInsets() {
        if (!::webView.isInitialized || isTvHardware) return
        val js = "(function(){var s=document.documentElement.style;" +
            "s.setProperty('--marse-safe-top','${safeTopDp}px');" +
            "s.setProperty('--marse-safe-bottom','${safeBottomDp}px');" +
            "s.setProperty('--marse-safe-left','${safeLeftDp}px');" +
            "s.setProperty('--marse-safe-right','${safeRightDp}px');" +
            "})();"
        runOnUiThread {
            webView.evaluateJavascript(js, null)
        }
    }

    @Suppress("DEPRECATION")
    private fun configureSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val lp = window.attributes
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            window.attributes = lp
        }

        if (isTvHardware) {
            enableFullscreenImmersive()
        } else {
            WindowCompat.setDecorFitsSystemWindows(window, false)
            window.statusBarColor = Color.TRANSPARENT
            window.navigationBarColor = Color.TRANSPARENT
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.isAppearanceLightStatusBars = false
            controller.isAppearanceLightNavigationBars = false
        }
    }

    @Suppress("DEPRECATION")
    private fun enableFullscreenImmersive() {
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            )
    }

    companion object {
        const val REQ_CODE_ROLE_HOME = 4102

        @Suppress("DEPRECATION")
        fun detectIsAndroidTv(context: Context): Boolean {
            val uiModeManager = context.getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
            if (uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) {
                return true
            }
            val pm = context.packageManager
            if (pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
                pm.hasSystemFeature(PackageManager.FEATURE_TELEVISION)
            ) {
                return true
            }
            if (!pm.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)) {
                return true
            }
            return false
        }
    }
}

class MarseAndroidBridge(
    private val activity: AppCompatActivity,
    private val webView: WebView,
    private val isTvHardware: Boolean
) {
    private val context: Context = activity.applicationContext
    private val executor = Executors.newSingleThreadExecutor()
    private val appCacheExecutor = Executors.newSingleThreadExecutor()
    @Volatile
    private var cachedAppsJson: String? = null
    private var torchEnabled: Boolean = false

    fun warmInstalledAppsCache() {
        appCacheExecutor.execute {
            try {
                cachedAppsJson = buildInstalledAppsJson()
            } catch (e: Exception) {
                // Keep existing cache if query fails
            }
        }
    }

    @JavascriptInterface
    fun isNativeLauncher(): Boolean = true

    @JavascriptInterface
    fun getDeviceType(): String = if (isTvHardware) "tv" else "phone"

    @JavascriptInterface
    fun getAppVersionName(): String = BuildConfig.VERSION_NAME

    @JavascriptInterface
    fun getAppVersionCode(): Int = BuildConfig.VERSION_CODE

    @JavascriptInterface
    fun getUpdateRepo(): String = BuildConfig.GITHUB_REPO

    @JavascriptInterface
    fun getBatteryStatusJson(): String {
        val obj = JSONObject()
        return try {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
            val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
            val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
            val pct = if (level >= 0 && scale > 0) ((level * 100f) / scale).toInt() else 100
            val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                status == BatteryManager.BATTERY_STATUS_FULL
            obj.put("level", pct.coerceIn(0, 100))
            obj.put("isCharging", isCharging)
            obj.toString()
        } catch (e: Exception) {
            obj.put("level", 100)
            obj.put("isCharging", false)
            obj.toString()
        }
    }

    @JavascriptInterface
    fun toggleFlashlight(): Boolean {
        return try {
            val cameraManager = context.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
                ?: return false
            val torchCameraId = cameraManager.cameraIdList.firstOrNull { id ->
                val chars = cameraManager.getCameraCharacteristics(id)
                chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
            } ?: return false
            val next = !torchEnabled
            cameraManager.setTorchMode(torchCameraId, next)
            torchEnabled = next
            torchEnabled
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun openDialer(): Boolean = startSafeIntent(Intent(Intent.ACTION_DIAL))

    @JavascriptInterface
    fun openMessages(): Boolean {
        val smsIntent = Intent.makeMainSelectorActivity(
            Intent.ACTION_MAIN,
            Intent.CATEGORY_APP_MESSAGING
        )
        if (startSafeIntent(smsIntent)) return true
        return startSafeIntent(Intent(Intent.ACTION_VIEW, Uri.parse("sms:")))
    }

    @JavascriptInterface
    fun openCamera(): Boolean {
        if (startSafeIntent(Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA))) return true
        return startSafeIntent(Intent(MediaStore.ACTION_IMAGE_CAPTURE))
    }

    @JavascriptInterface
    fun openBrowser(): Boolean {
        val browserIntent = Intent.makeMainSelectorActivity(
            Intent.ACTION_MAIN,
            Intent.CATEGORY_APP_BROWSER
        )
        if (startSafeIntent(browserIntent)) return true
        return startSafeIntent(Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com")))
    }

    @JavascriptInterface
    fun openAppInfo(packageId: String): Boolean {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:$packageId")
        }
        return startSafeIntent(intent)
    }

    @JavascriptInterface
    fun getDefaultLauncherStatusJson(): String {
        val obj = JSONObject()
        val currentHomePkg = resolveCurrentHomePackage()
        val isDefaultHome = currentHomePkg == context.packageName
        val isAccessibilityEnabled = isHomeAccessibilityServiceEnabled()
        val prefs = context.getSharedPreferences(
            MarseHomeAccessibilityService.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val homeOverrideEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED,
            true
        )

        obj.put("isDefaultHome", isDefaultHome)
        obj.put("isAccessibilityEnabled", isAccessibilityEnabled)
        obj.put("homeOverrideEnabled", homeOverrideEnabled)
        obj.put("isTv", isTvHardware)
        obj.put("currentHomePackage", currentHomePkg)
        return obj.toString()
    }

    @JavascriptInterface
    @Suppress("DEPRECATION")
    fun requestSetDefaultLauncher(): String {
        if (resolveCurrentHomePackage() == context.packageName) {
            // Still allow user to inspect/change default home settings if desired
            if (startSafeIntent(Intent(Settings.ACTION_HOME_SETTINGS))) {
                return "home_settings"
            }
            return "already_default"
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                val roleManager = context.getSystemService(RoleManager::class.java)
                if (roleManager != null &&
                    roleManager.isRoleAvailable(RoleManager.ROLE_HOME) &&
                    !roleManager.isRoleHeld(RoleManager.ROLE_HOME)
                ) {
                    val roleIntent = roleManager.createRequestRoleIntent(RoleManager.ROLE_HOME)
                    activity.runOnUiThread {
                        try {
                            activity.startActivityForResult(
                                roleIntent,
                                MainActivity.REQ_CODE_ROLE_HOME
                            )
                        } catch (e: Exception) {
                            // Handled if user falls back to settings
                        }
                    }
                    return "role_dialog"
                }
            } catch (e: Exception) {
                // Fall through to standard settings intents
            }
        }

        if (startSafeIntent(Intent(Settings.ACTION_HOME_SETTINGS))) {
            return "home_settings"
        }

        if (startSafeIntent(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))) {
            return "default_apps"
        }

        return "unavailable"
    }

    @JavascriptInterface
    fun openAccessibilitySettings(): Boolean {
        if (startSafeIntent(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))) {
            return true
        }
        return startSafeIntent(Intent(Settings.ACTION_SETTINGS))
    }

    @JavascriptInterface
    fun setHomeOverrideEnabled(enabled: Boolean): Boolean {
        return try {
            val prefs = context.getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.edit()
                .putBoolean(MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED, enabled)
                .apply()
            true
        } catch (e: Exception) {
            false
        }
    }

    private fun resolveCurrentHomePackage(): String {
        return try {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val resolved = context.packageManager.resolveActivity(
                intent,
                PackageManager.MATCH_DEFAULT_ONLY
            )
            resolved?.activityInfo?.packageName?.trim().orEmpty()
        } catch (e: Exception) {
            ""
        }
    }

    private fun isHomeAccessibilityServiceEnabled(): Boolean {
        return try {
            val expectedComponent = ComponentName(
                context,
                MarseHomeAccessibilityService::class.java
            )
            val expectedFlat = expectedComponent.flattenToString()
            val expectedShort = expectedComponent.flattenToShortString()
            val enabledServices = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: return false

            enabledServices
                .split(':')
                .any { entry ->
                    val trimmed = entry.trim()
                    trimmed.equals(expectedFlat, ignoreCase = true) ||
                        trimmed.equals(expectedShort, ignoreCase = true)
                }
        } catch (e: Exception) {
            false
        }
    }

    private fun startSafeIntent(intent: Intent): Boolean {
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun checkLatestRelease(repoSlug: String, requestId: String) {
        val cleanRepo = repoSlug.trim()
        val repoRegex = Regex("^[a-zA-Z0-9_.-]+/[a-zA-Z0-9_.-]+$")
        if (!repoRegex.matches(cleanRepo)) {
            emitUpdateCheckResult(
                requestId = requestId,
                ok = false,
                error = "Zadajte platný GitHub repozitár v tvare meno/repozitár.",
                release = null
            )
            return
        }

        executor.execute {
            try {
                val latestUrl = "https://github.com/$cleanRepo/releases/latest"
                val conn = (URL(latestUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    instanceFollowRedirects = false
                    connectTimeout = 15000
                    readTimeout = 15000
                    setRequestProperty("User-Agent", "MarseOS-Updater")
                }

                val code = conn.responseCode
                val location = conn.getHeaderField("Location")
                conn.disconnect()

                if (code in 300..399 && !location.isNullOrBlank()) {
                    val marker = "/releases/tag/"
                    val idx = location.indexOf(marker)
                    if (idx >= 0) {
                        val rawTag = location.substring(idx + marker.length)
                            .substringBefore('?')
                            .substringBefore('#')
                            .trim('/')
                        if (rawTag.isNotEmpty()) {
                            var version = rawTag.removePrefix("v").removePrefix("V")
                            var publishedAt = ""
                            var notes = ""
                            var apkName = "MarseOS-AndroidTV.apk"
                            var apkUrl = "https://github.com/$cleanRepo/releases/download/$rawTag/$apkName"
                            val releaseUrl = "https://github.com/$cleanRepo/releases/tag/$rawTag"

                            // Optional enrichment from marse-latest.json (also zero API rate limit)
                            val manifestUrl = "https://github.com/$cleanRepo/releases/download/$rawTag/marse-latest.json"
                            val manifestText = fetchTextFollowRedirects(manifestUrl)
                            if (!manifestText.isNullOrBlank()) {
                                try {
                                    val m = JSONObject(manifestText)
                                    val mVersion = m.optString("version", "").trim()
                                    if (mVersion.isNotEmpty()) version = mVersion
                                    val mPublished = m.optString("publishedAt", "").trim()
                                    if (mPublished.isNotEmpty()) publishedAt = mPublished
                                    val mNotes = m.optString("notes", "").trim()
                                    if (mNotes.isNotEmpty()) notes = mNotes
                                    val mApkName = m.optString("apkName", "").trim()
                                    if (mApkName.isNotEmpty()) apkName = mApkName
                                    val mApkUrl = m.optString("apkUrl", "").trim()
                                    if (mApkUrl.startsWith("https://")) apkUrl = mApkUrl
                                } catch (e: Exception) {
                                    // Keep redirect-derived defaults if manifest cannot be parsed
                                }
                            }

                            val releaseObj = JSONObject().apply {
                                put("version", version)
                                put("tagName", rawTag)
                                put("publishedAt", publishedAt)
                                put("notes", notes)
                                put("apkUrl", apkUrl)
                                put("apkName", apkName)
                                put("releaseUrl", releaseUrl)
                            }
                            emitUpdateCheckResult(requestId, true, "", releaseObj)
                            return@execute
                        }
                    }
                }

                if (code == 200) {
                    emitUpdateCheckResult(
                        requestId = requestId,
                        ok = false,
                        error = "V repozitári zatiaľ nie je publikované žiadne vydanie (Release). Po zosynchronizovaní počkajte ~2 minúty na dokončenie GitHub Actions buildu.",
                        release = null
                    )
                    return@execute
                }

                if (code == 404) {
                    emitUpdateCheckResult(
                        requestId = requestId,
                        ok = false,
                        error = "Repozitár $cleanRepo sa nenašiel alebo nie je verejný.",
                        release = null
                    )
                    return@execute
                }

                emitUpdateCheckResult(
                    requestId = requestId,
                    ok = false,
                    error = "Nepodarilo sa overiť aktualizácie (stav $code).",
                    release = null
                )
            } catch (e: Exception) {
                emitUpdateCheckResult(
                    requestId = requestId,
                    ok = false,
                    error = "Nepodarilo sa pripojiť k GitHubu. Skontrolujte internetové pripojenie.",
                    release = null
                )
            }
        }
    }

    private fun fetchTextFollowRedirects(startUrl: String): String? {
        return try {
            var currentUrl = startUrl
            var redirects = 0
            while (redirects < 6) {
                val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    instanceFollowRedirects = false
                    connectTimeout = 10000
                    readTimeout = 10000
                    setRequestProperty("User-Agent", "MarseOS-Updater")
                }
                val code = conn.responseCode
                if (code in 300..399) {
                    val location = conn.getHeaderField("Location")
                    conn.disconnect()
                    if (location.isNullOrBlank()) return null
                    currentUrl = URL(URL(currentUrl), location).toString()
                    redirects++
                } else if (code in 200..299) {
                    val text = conn.inputStream.bufferedReader().use { it.readText() }
                    conn.disconnect()
                    return text
                } else {
                    conn.disconnect()
                    return null
                }
            }
            null
        } catch (e: Exception) {
            null
        }
    }

    private fun emitUpdateCheckResult(
        requestId: String,
        ok: Boolean,
        error: String,
        release: JSONObject?
    ) {
        val payload = JSONObject().apply {
            put("requestId", requestId)
            put("ok", ok)
            put("error", error)
            if (release != null) {
                put("release", release)
            }
        }.toString()
        activity.runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('marse-update-check', { detail: $payload }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun downloadAndInstallUpdate(apkUrl: String): Boolean {
        if (!apkUrl.startsWith("https://")) {
            emitUpdateProgress("error", 0, "Neplatná adresa aktualizácie.")
            return false
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !context.packageManager.canRequestPackageInstalls()
        ) {
            emitUpdateProgress(
                "permission",
                0,
                "Povoľte inštaláciu aktualizácií pre Marse OS v nastaveniach TV a skúste znova."
            )
            activity.runOnUiThread {
                try {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${context.packageName}")
                    ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    activity.startActivity(intent)
                } catch (e: Exception) {
                    // Fallback ignored
                }
            }
            return false
        }

        emitUpdateProgress("downloading", 1, "")
        executor.execute {
            try {
                val updatesDir = File(context.cacheDir, "updates").apply { mkdirs() }
                val apkFile = File(updatesDir, "MarseOS-update.apk")
                if (apkFile.exists()) apkFile.delete()

                var currentUrl = apkUrl
                var connection: HttpURLConnection? = null
                var redirects = 0
                while (redirects < 6) {
                    val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 15000
                        readTimeout = 30000
                        setRequestProperty("User-Agent", "MarseOS-Updater")
                    }
                    val code = conn.responseCode
                    if (code in 300..399) {
                        val location = conn.getHeaderField("Location")
                        conn.disconnect()
                        if (location.isNullOrBlank()) {
                            throw IllegalStateException("Chýba presmerovanie pri sťahovaní.")
                        }
                        currentUrl = location
                        redirects++
                    } else {
                        connection = conn
                        break
                    }
                }

                val activeConn = connection
                    ?: throw IllegalStateException("Príliš veľa presmerovaní pri sťahovaní.")

                if (activeConn.responseCode !in 200..299) {
                    val code = activeConn.responseCode
                    activeConn.disconnect()
                    throw IllegalStateException("Sťahovanie zlyhalo (HTTP $code).")
                }

                val totalBytes = activeConn.contentLengthLong
                var downloaded = 0L
                var lastPct = -1

                activeConn.inputStream.use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            if (totalBytes > 0) {
                                val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(1, 99)
                                if (pct != lastPct && (pct - lastPct >= 3 || pct == 99)) {
                                    lastPct = pct
                                    emitUpdateProgress("downloading", pct, "")
                                }
                            }
                        }
                    }
                }
                activeConn.disconnect()

                if (!apkFile.exists() || apkFile.length() < 10_000L) {
                    throw IllegalStateException("Stiahnutý súbor aktualizácie je neúplný.")
                }

                if (totalBytes > 0L && downloaded < totalBytes) {
                    throw IllegalStateException("Sťahovanie aktualizácie bolo prerušené pred dokončením.")
                }

                val isValidApkZip = FileInputStream(apkFile).use { fis ->
                    val magic = ByteArray(2)
                    fis.read(magic) == 2 && magic[0] == 0x50.toByte() && magic[1] == 0x4B.toByte()
                }
                if (!isValidApkZip) {
                    throw IllegalStateException("Stiahnutý súbor nie je platný balík APK.")
                }

                emitUpdateProgress("installing", 100, "")

                val contentUri = FileProvider.getUriForFile(
                    context,
                    "${context.packageName}.fileprovider",
                    apkFile
                )

                val installIntent = Intent(Intent.ACTION_VIEW).apply {
                    setDataAndType(contentUri, "application/vnd.android.package-archive")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }

                activity.runOnUiThread {
                    try {
                        activity.startActivity(installIntent)
                    } catch (e: Exception) {
                        emitUpdateProgress(
                            "error",
                            0,
                            "Nepodarilo sa otvoriť inštalátor: ${e.localizedMessage ?: "neznáma chyba"}"
                        )
                    }
                }
            } catch (e: Exception) {
                emitUpdateProgress(
                    "error",
                    0,
                    e.localizedMessage ?: "Chyba pri sťahovaní aktualizácie."
                )
            }
        }
        return true
    }

    private fun emitUpdateProgress(status: String, percent: Int, error: String) {
        val payload = JSONObject().apply {
            put("status", status)
            put("percent", percent)
            put("error", error)
        }.toString()
        activity.runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('marse-update-progress', { detail: $payload }));",
                null
            )
        }
    }

    @JavascriptInterface
    fun getInstalledAppsJson(): String {
        val cached = cachedAppsJson
        if (cached != null) return cached
        val fresh = buildInstalledAppsJson()
        cachedAppsJson = fresh
        return fresh
    }

    private fun buildInstalledAppsJson(): String {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val seen = LinkedHashMap<String, JSONObject>()

        val intents = listOf(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER),
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER)
        )

        for (intent in intents) {
            val resolved = pm.queryIntentActivities(intent, PackageManager.MATCH_ALL)
            for (info in resolved) {
                val pkg = info.activityInfo?.packageName ?: continue
                if (pkg == selfPkg || seen.containsKey(pkg)) continue

                val label = info.loadLabel(pm)?.toString()?.trim().orEmpty()
                if (label.isEmpty()) continue

                val appInfo = info.activityInfo.applicationInfo
                val category = guessCategory(appInfo, pkg)
                val iconDataUrl = encodeDrawableToDataUrl(info.loadIcon(pm))

                val obj = JSONObject().apply {
                    put("packageId", pkg)
                    put("name", label)
                    put("category", category)
                    if (iconDataUrl != null) {
                        put("iconDataUrl", iconDataUrl)
                    }
                }
                seen[pkg] = obj
            }
        }

        val sorted = seen.values.sortedBy { it.optString("name").lowercase() }
        val arr = JSONArray()
        for (item in sorted) {
            arr.put(item)
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun launchApp(packageId: String): Boolean {
        val pm = context.packageManager
        val intent = pm.getLeanbackLaunchIntentForPackage(packageId)
            ?: pm.getLaunchIntentForPackage(packageId)
            ?: return false

        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun openSystemSettings(): Boolean {
        val intent = Intent(Settings.ACTION_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        return try {
            context.startActivity(intent)
            true
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getVolumePercent(): Int {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return 50
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val current = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        return ((current * 100f) / max).toInt().coerceIn(0, 100)
    }

    @JavascriptInterface
    fun setVolumePercent(percent: Int) {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
        val clamped = percent.coerceIn(0, 100)
        val target = ((clamped / 100f) * max).toInt()
        audio.setStreamVolume(AudioManager.STREAM_MUSIC, target, 0)
    }

    @JavascriptInterface
    fun toggleMute(): Boolean {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
        val current = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
        return if (current > 0) {
            audio.setStreamVolume(AudioManager.STREAM_MUSIC, 0, 0)
            true
        } else {
            val max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
            audio.setStreamVolume(AudioManager.STREAM_MUSIC, (max * 0.4f).toInt().coerceAtLeast(1), 0)
            false
        }
    }

    private fun guessCategory(appInfo: ApplicationInfo?, pkg: String): String {
        val lower = pkg.lowercase()
        if (lower.contains("spotify") || lower.contains("music") || lower.contains("tidal") || lower.contains("radio")) {
            return "hudba"
        }
        if (lower.contains("youtube") || lower.contains("netflix") || lower.contains("plex") ||
            lower.contains("kodi") || lower.contains("disney") || lower.contains("video") ||
            lower.contains("tv") || lower.contains("stremio") || lower.contains("voyo") ||
            lower.contains("jellyfin")
        ) {
            return "video"
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && appInfo != null) {
            return when (appInfo.category) {
                ApplicationInfo.CATEGORY_GAME -> "hry"
                ApplicationInfo.CATEGORY_AUDIO -> "hudba"
                ApplicationInfo.CATEGORY_VIDEO -> "video"
                else -> "nastroje"
            }
        }
        return "nastroje"
    }

    private fun encodeDrawableToDataUrl(drawable: Drawable?): String? {
        if (drawable == null) return null
        return try {
            val size = 64
            val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
                Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
            } else {
                val bmp = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(bmp)
                drawable.setBounds(0, 0, size, size)
                drawable.draw(canvas)
                bmp
            }
            val stream = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.PNG, 80, stream)
            val b64 = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            "data:image/png;base64,$b64"
        } catch (e: Exception) {
            null
        }
    }
}
