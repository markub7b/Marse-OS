package os.marse.launcher

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.UiModeManager
import android.app.role.RoleManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ApplicationInfo
import android.content.pm.LauncherApps
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.tv.TvContract
import android.media.tv.TvInputInfo
import android.media.tv.TvInputManager
import android.net.Uri
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.Process
import android.os.StatFs
import android.os.SystemClock
import android.os.UserHandle
import android.os.UserManager
import android.provider.MediaStore
import android.provider.Settings
import android.util.Base64
import android.util.LruCache
import android.util.TypedValue
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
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
import java.util.concurrent.ScheduledFuture
import java.util.concurrent.TimeUnit

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var rootContainer: FrameLayout
    private lateinit var bridge: MarseAndroidBridge
    private var isTvHardware: Boolean = false
    private var safeTopDp: Int = 0
    private var safeBottomDp: Int = 0
    private var safeLeftDp: Int = 0
    private var safeRightDp: Int = 0
    private var webViewInitialized: Boolean = false
    private var unlockReceiver: BroadcastReceiver? = null
    private var screenWakeReceiver: BroadcastReceiver? = null
    private var wasScreenOffForWakeSplash: Boolean = false
    private var pendingTvSplash: Boolean = false
    private val splashHandler = Handler(Looper.getMainLooper())
    private var introOverlayView: FrameLayout? = null
    private var introMediaPlayer: MediaPlayer? = null
    private var introSurface: Surface? = null
    private var introDismissRunnable: Runnable? = null
    private var introPlaying: Boolean = false
    private var lastIntroStartedAtMs: Long = 0L
    private var lastInjectedInsetsKey: String = ""
    @Volatile
    private var uiHealthyConfirmed: Boolean = false
    private var recoveryOverlayView: FrameLayout? = null
    private var recoveryStatusText: TextView? = null
    private var rendererCrashCount: Int = 0
    private var lastRendererCrashAtMs: Long = 0L
    private var healthWatchdogRunnable: Runnable? = null
    private var quickSettingsFallbackRunnable: Runnable? = null
    private var assetLoader: WebViewAssetLoader? = null
    private val resumeEventRunnable = Runnable {
        if (!isFinishing && !isDestroyed && ::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('marse-launcher-status-changed'));",
                null
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)

        isTvHardware = detectIsAndroidTv(this)
        configureSystemBars()

        // MainActivity is directBootAware=true so Android TV can resolve it during reboot.
        // If credential-encrypted storage is still locked, show pure Obsidian background
        // and initialize WebView the exact moment ACTION_USER_UNLOCKED arrives (zero crash).
        if (!MarseHomeAccessibilityService.isUserUnlockedSafe(this)) {
            val splash = View(this).apply {
                setBackgroundColor(Color.parseColor("#060709"))
            }
            setContentView(splash)
            registerUnlockAndInitReceiver()
            return
        }

        initializeLauncherUi()
    }

    private fun registerUnlockAndInitReceiver() {
        if (unlockReceiver != null) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                if (intent?.action == Intent.ACTION_USER_UNLOCKED && !webViewInitialized) {
                    unregisterUnlockReceiver()
                    runOnUiThread {
                        if (!isFinishing && !isDestroyed && !webViewInitialized) {
                            initializeLauncherUi()
                        }
                    }
                }
            }
        }
        unlockReceiver = receiver
        try {
            val filter = IntentFilter(Intent.ACTION_USER_UNLOCKED)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(receiver, filter)
            }
        } catch (e: Exception) {
            // Fall back cleanly if receiver cannot register
        }
    }

    private fun unregisterUnlockReceiver() {
        val receiver = unlockReceiver ?: return
        unlockReceiver = null
        try {
            unregisterReceiver(receiver)
        } catch (e: Exception) {
            // Ignore if already unregistered
        }
    }

    private fun recordTvSeenUptime() {
        if (!isTvHardware) return
        try {
            val prefs = getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.edit().putLong(KEY_LAST_TV_SEEN_UPTIME_MS, SystemClock.elapsedRealtime()).apply()
        } catch (e: Exception) {
            // Ignore preference write errors
        }
    }

    private fun readAndClearPendingWakePref(): Boolean {
        return try {
            val prefs = getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val value = prefs.getBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, false)
            if (value) {
                prefs.edit().putBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, false).apply()
            }
            val dpPrefs = MarseHomeAccessibilityService.getBootPrefs(this)
            val dpValue = dpPrefs.getBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, false)
            if (dpValue) {
                dpPrefs.edit().putBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, false).apply()
            }
            value || dpValue
        } catch (e: Exception) {
            false
        }
    }

    private fun markPendingWakePref(pending: Boolean) {
        try {
            val prefs = getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.edit().putBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, pending).apply()
            val dpPrefs = MarseHomeAccessibilityService.getBootPrefs(this)
            dpPrefs.edit().putBoolean(MarseHomeAccessibilityService.KEY_PENDING_TV_WAKE_SPLASH, pending).apply()
        } catch (e: Exception) {
            // Ignore preference write errors
        }
    }

    private fun evaluateColdBootOrStandbySplash() {
        if (!isTvHardware) {
            pendingTvSplash = false
            return
        }
        val nowUptime = SystemClock.elapsedRealtime()
        val lastUptime = try {
            val prefs = getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.getLong(KEY_LAST_TV_SEEN_UPTIME_MS, -1L)
        } catch (e: Exception) {
            -1L
        }
        val wakeIntentExtra = intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH, false) == true
        if (wakeIntentExtra) {
            intent?.removeExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH)
        }
        val wakePref = readAndClearPendingWakePref()
        // Play splash ONLY after a real TV power-off/reboot (uptime reset) or standby wake,
        // NOT when pressing Home from YouTube/Magio TV.
        pendingTvSplash = lastUptime < 0L || nowUptime < lastUptime || wasScreenOffForWakeSplash || wakeIntentExtra || wakePref
        wasScreenOffForWakeSplash = false
        recordTvSeenUptime()
    }

    private fun registerScreenWakeReceiver() {
        if (!isTvHardware || screenWakeReceiver != null) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                when (intent?.action) {
                    Intent.ACTION_SCREEN_OFF -> {
                        wasScreenOffForWakeSplash = true
                        markPendingWakePref(true)
                    }
                    Intent.ACTION_SCREEN_ON -> {
                        if (wasScreenOffForWakeSplash) {
                            dispatchWakeSplashDelayed()
                        }
                    }
                }
            }
        }
        screenWakeReceiver = receiver
        try {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_SCREEN_ON)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
            } else {
                registerReceiver(receiver, filter)
            }
        } catch (e: Exception) {
            // Ignore registration failures on restricted builds
        }
    }

    private fun unregisterScreenWakeReceiver() {
        val receiver = screenWakeReceiver ?: return
        screenWakeReceiver = null
        try {
            unregisterReceiver(receiver)
        } catch (e: Exception) {
            // Ignore if already unregistered
        }
    }

    private fun dispatchWakeSplashDelayed() {
        if (!isTvHardware || !::rootContainer.isInitialized) return
        wasScreenOffForWakeSplash = false
        pendingTvSplash = false
        readAndClearPendingWakePref()
        recordTvSeenUptime()
        splashHandler.postDelayed({
            if (!isFinishing && !isDestroyed && ::rootContainer.isInitialized) {
                playNativeTvIntroVideo()
            }
        }, 60L)
    }

    private fun applyCenterCropTransform(textureView: TextureView, videoWidth: Int, videoHeight: Int) {
        val viewWidth = textureView.width
        val viewHeight = textureView.height
        if (viewWidth <= 0 || viewHeight <= 0 || videoWidth <= 0 || videoHeight <= 0) return
        val scaleX = viewWidth.toFloat() / videoWidth.toFloat()
        val scaleY = viewHeight.toFloat() / videoHeight.toFloat()
        val scale = maxOf(scaleX, scaleY)
        val scaledWidth = videoWidth * scale
        val scaledHeight = videoHeight * scale
        val dx = (viewWidth - scaledWidth) / 2f
        val dy = (viewHeight - scaledHeight) / 2f
        val matrix = Matrix()
        matrix.setScale(scaledWidth / viewWidth, scaledHeight / viewHeight)
        matrix.postTranslate(dx, dy)
        textureView.setTransform(matrix)
    }

    private fun releaseIntroPlayerOnly() {
        introDismissRunnable?.let { splashHandler.removeCallbacks(it) }
        introDismissRunnable = null
        try {
            introMediaPlayer?.setOnCompletionListener(null)
            introMediaPlayer?.setOnErrorListener(null)
            introMediaPlayer?.setOnPreparedListener(null)
            introMediaPlayer?.setOnVideoSizeChangedListener(null)
            if (introMediaPlayer?.isPlaying == true) {
                introMediaPlayer?.stop()
            }
        } catch (e: Exception) {
            // Ignore player stop errors
        }
        try {
            introMediaPlayer?.release()
        } catch (e: Exception) {
            // Ignore release errors
        }
        introMediaPlayer = null
        try {
            introSurface?.release()
        } catch (e: Exception) {
            // Ignore surface release errors
        }
        introSurface = null
    }

    private fun dismissNativeTvIntroVideo(immediate: Boolean = false) {
        val overlay = introOverlayView
        if (overlay == null) {
            releaseIntroPlayerOnly()
            introPlaying = false
            return
        }
        if (!introPlaying && !immediate) return
        introPlaying = false
        introDismissRunnable?.let { splashHandler.removeCallbacks(it) }
        introDismissRunnable = null
        if (immediate) {
            releaseIntroPlayerOnly()
            try {
                rootContainer.removeView(overlay)
            } catch (e: Exception) {
                // Ignore detach errors
            }
            introOverlayView = null
            if (::webView.isInitialized) webView.requestFocus()
            return
        }
        overlay.animate()
            .alpha(0f)
            .setDuration(260L)
            .withEndAction {
                releaseIntroPlayerOnly()
                try {
                    rootContainer.removeView(overlay)
                } catch (e: Exception) {
                    // Ignore detach errors
                }
                if (introOverlayView === overlay) {
                    introOverlayView = null
                }
                if (::webView.isInitialized) webView.requestFocus()
            }
            .start()
    }

    private fun showPosterFallback(overlay: FrameLayout) {
        try {
            val bitmap = assets.open("marse-intro-poster.jpg").use { stream ->
                BitmapFactory.decodeStream(stream)
            }
            if (bitmap != null) {
                val posterView = ImageView(this).apply {
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    setImageBitmap(bitmap)
                    setBackgroundColor(Color.parseColor("#040508"))
                }
                overlay.removeAllViews()
                overlay.addView(
                    posterView,
                    FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                )
            }
        } catch (e: Exception) {
            // Keep obsidian screen if poster missing
        }
        introDismissRunnable?.let { splashHandler.removeCallbacks(it) }
        val r = Runnable { dismissNativeTvIntroVideo(immediate = false) }
        introDismissRunnable = r
        splashHandler.postDelayed(r, 1700L)
    }

    fun previewWakeVideo() = runOnUiThread { playNativeTvIntroVideo(preview = true) }

    private fun playNativeTvIntroVideo(preview: Boolean = false) {
        if (!preview && !getSharedPreferences("nova", MODE_PRIVATE).getBoolean("wakeVideo", true)) return
        if (!isTvHardware || !::rootContainer.isInitialized) return
        val nowMs = SystemClock.elapsedRealtime()
        // Prevent double-triggering from back-to-back wake + onResume events
        if (introPlaying || (!preview && lastIntroStartedAtMs > 0L && nowMs - lastIntroStartedAtMs < 6000L)) {
            return
        }
        lastIntroStartedAtMs = nowMs
        dismissNativeTvIntroVideo(immediate = true)
        introPlaying = true

        val overlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#040508"))
            isClickable = true
            isFocusable = false
            alpha = 1f
            setOnClickListener { dismissNativeTvIntroVideo(immediate = false) }
        }
        val textureView = TextureView(this).apply {
            isOpaque = true
        }
        overlay.addView(
            textureView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        introOverlayView = overlay
        rootContainer.addView(
            overlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        overlay.bringToFront()

        // Hard safety auto-dismiss in case hardware decoder stalls
        val safety = Runnable { dismissNativeTvIntroVideo(immediate = false) }
        introDismissRunnable = safety
        splashHandler.postDelayed(safety, 5200L)

        textureView.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
            override fun onSurfaceTextureAvailable(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
                if (!introPlaying || introOverlayView !== overlay) return
                try {
                    val surface = Surface(surfaceTexture)
                    introSurface = surface
                    val player = MediaPlayer()
                    introMediaPlayer = player
                    val afd = assets.openFd("marse-intro.mp4")
                    afd.use { descriptor ->
                        player.setDataSource(
                            descriptor.fileDescriptor,
                            descriptor.startOffset,
                            descriptor.length
                        )
                    }
                    player.setSurface(surface)
                    player.setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
                    )
                    // Gentle, non-intrusive volume following the TV's current media level
                    player.setVolume(0.75f, 0.75f)
                    player.isLooping = false
                    player.setOnVideoSizeChangedListener { _, vw, vh ->
                        runOnUiThread {
                            if (vw > 0 && vh > 0) {
                                applyCenterCropTransform(textureView, vw, vh)
                            }
                        }
                    }
                    player.setOnPreparedListener { mp ->
                        if (!introPlaying || introOverlayView !== overlay) {
                            releaseIntroPlayerOnly()
                            return@setOnPreparedListener
                        }
                        if (mp.videoWidth > 0 && mp.videoHeight > 0) {
                            applyCenterCropTransform(textureView, mp.videoWidth, mp.videoHeight)
                        }
                        mp.start()
                    }
                    player.setOnCompletionListener {
                        runOnUiThread { dismissNativeTvIntroVideo(immediate = false) }
                    }
                    player.setOnErrorListener { _, _, _ ->
                        runOnUiThread {
                            releaseIntroPlayerOnly()
                            if (introPlaying && introOverlayView === overlay) {
                                showPosterFallback(overlay)
                            }
                        }
                        true
                    }
                    player.prepareAsync()
                } catch (e: Exception) {
                    releaseIntroPlayerOnly()
                    if (introPlaying && introOverlayView === overlay) {
                        showPosterFallback(overlay)
                    }
                }
            }

            override fun onSurfaceTextureSizeChanged(surfaceTexture: SurfaceTexture, width: Int, height: Int) {
                val mp = introMediaPlayer ?: return
                if (mp.videoWidth > 0 && mp.videoHeight > 0) {
                    applyCenterCropTransform(textureView, mp.videoWidth, mp.videoHeight)
                }
            }

            override fun onSurfaceTextureDestroyed(surfaceTexture: SurfaceTexture): Boolean {
                releaseIntroPlayerOnly()
                return true
            }

            override fun onSurfaceTextureUpdated(surfaceTexture: SurfaceTexture) {
                // No-op
            }
        }
    }

    fun consumePendingTvSplash(): Boolean {
        // Native Android TV overlay handles intro video playback directly (zero WebView <video> lag)
        return false
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (::bridge.isInitialized) {
            bridge.trimMemoryCaches(level)
        }
    }

    override fun onDestroy() {
        splashHandler.removeCallbacks(resumeEventRunnable)
        cancelHealthWatchdog()
        cancelQuickSettingsFallback()
        if (::bridge.isInitialized) {
            bridge.unregisterAppsChangedCallback()
        }
        dismissNativeTvIntroVideo(immediate = true)
        MarseHomeAccessibilityService.onSettingsKeyCapturedListener = null
        unregisterUnlockReceiver()
        unregisterScreenWakeReceiver()
        if (::webView.isInitialized) {
            try {
                (webView.parent as? ViewGroup)?.removeView(webView)
                webView.destroy()
            } catch (_: Exception) {
                // Ignore WebView cleanup errors
            }
        }
        super.onDestroy()
    }

    private fun cancelHealthWatchdog() {
        healthWatchdogRunnable?.let { splashHandler.removeCallbacks(it) }
        healthWatchdogRunnable = null
    }

    private fun cancelQuickSettingsFallback() {
        quickSettingsFallbackRunnable?.let { splashHandler.removeCallbacks(it) }
        quickSettingsFallbackRunnable = null
    }

    fun markUiHealthy() {
        uiHealthyConfirmed = true
        rendererCrashCount = 0
        runOnUiThread {
            cancelHealthWatchdog()
            dismissNativeRecoveryOverlay()
        }
        MarseHomeAccessibilityService.recordHealthyBoot(this)
    }

    fun acknowledgeQuickSettingsHandled() {
        runOnUiThread {
            cancelQuickSettingsFallback()
        }
    }

    private fun armHealthWatchdog(timeoutMs: Long = STARTUP_HEALTH_TIMEOUT_MS, extendedForIntro: Boolean = false) {
        cancelHealthWatchdog()
        val task = Runnable {
            if (isFinishing || isDestroyed || uiHealthyConfirmed) return@Runnable
            if (introPlaying && !extendedForIntro) {
                armHealthWatchdog(timeoutMs = 3500L, extendedForIntro = true)
                return@Runnable
            }
            val reason = "Rozhranie Marse OS nepotvrdilo štart včas. TV zostáva plne ovládateľný — môžete ho znova načítať alebo prejsť do Nastavení."
            showNativeRecoveryOverlay(reason)
            if (isTvHardware && ::bridge.isInitialized && !bridge.isAnyStockLauncherEnabledNow()) {
                bridge.emergencyReenableStockLauncherAsync { statusMsg ->
                    runOnUiThread {
                        recoveryStatusText?.text = statusMsg
                    }
                }
            }
        }
        healthWatchdogRunnable = task
        splashHandler.postDelayed(task, timeoutMs)
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(): WebView {
        val loader = assetLoader ?: WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
            .also { assetLoader = it }

        return WebView(this).apply {
            setBackgroundColor(Color.parseColor("#060709"))
            // Let Chromium render directly on its own GPU surface (extra LAYER_TYPE_HARDWARE doubles VRAM & delays Home resume)
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isFocusable = true
            isFocusableInTouchMode = true

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                mediaPlaybackRequiresUserGesture = false
                cacheMode = WebSettings.LOAD_DEFAULT
                allowFileAccess = false
                allowContentAccess = false
                textZoom = 100
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    offscreenPreRaster = true
                }
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val rawPath = request.url.path.orEmpty()
                    val path = rawPath.lowercase()
                    if (path.startsWith("/app-icon/") && ::bridge.isInitialized) {
                        val iconResponse = bridge.buildAppIconResponse(rawPath)
                        if (iconResponse != null) return iconResponse
                    }
                    if (path.startsWith("/app-banner/") && ::bridge.isInitialized) {
                        val bannerResponse = bridge.buildAppBannerResponse(rawPath)
                        if (bannerResponse != null) return bannerResponse
                    }
                    if (path.endsWith(".mp4")) {
                        val rangeResponse = buildMp4RangeResponse(path, request.requestHeaders)
                        if (rangeResponse != null) return rangeResponse
                    }
                    val response = loader.shouldInterceptRequest(request.url)
                    if (response != null) {
                        if (path.endsWith(".mp4")) {
                            response.mimeType = "video/mp4"
                        } else if (path.endsWith(".jpg") || path.endsWith(".jpeg")) {
                            response.mimeType = "image/jpeg"
                        } else if (path.endsWith(".webp")) {
                            response.mimeType = "image/webp"
                        }
                    }
                    return response
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    // Drop redundant window background once WebView covers the screen (cuts GPU overdraw)
                    window.setBackgroundDrawable(null)
                    injectSafeAreaInsets()
                    if (intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS, false) == true) {
                        intent.removeExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS)
                        dispatchOpenQuickSettings()
                    }
                    if (intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE, false) == true) {
                        intent.removeExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE)
                        dispatchOpenQuickOptimize()
                    }
                }

                override fun onRenderProcessGone(
                    view: WebView?,
                    detail: RenderProcessGoneDetail?
                ): Boolean {
                    // Never let an Android TV Low-Memory-Killer WebView renderer kill crash MainActivity.
                    val didCrash = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        detail?.didCrash() == true
                    } else {
                        false
                    }
                    runOnUiThread {
                        handleWebViewRenderProcessGone(view, didCrash)
                    }
                    return true
                }
            }
        }
    }

    private fun handleWebViewRenderProcessGone(deadView: WebView?, didCrash: Boolean) {
        if (isFinishing || isDestroyed) return
        uiHealthyConfirmed = false
        cancelQuickSettingsFallback()
        try {
            if (deadView != null) {
                (deadView.parent as? ViewGroup)?.removeView(deadView)
                deadView.destroy()
            }
        } catch (_: Exception) {
            // Ignore errors while tearing down dead renderer
        }

        val nowMs = SystemClock.elapsedRealtime()
        if (nowMs - lastRendererCrashAtMs > 30_000L) {
            rendererCrashCount = 0
        }
        lastRendererCrashAtMs = nowMs
        rendererCrashCount++

        if (rendererCrashCount <= 2) {
            rebuildWebViewAfterCrash()
        } else {
            val detailText = if (didCrash) {
                "WebView renderer opakovane havaroval. Použite bezpečnú obnovu nižšie."
            } else {
                "Systém opakovane ukončil WebView kvôli nízkej pamäti RAM. Použite bezpečnú obnovu nižšie."
            }
            showNativeRecoveryOverlay(detailText)
            if (isTvHardware && ::bridge.isInitialized && !bridge.isAnyStockLauncherEnabledNow()) {
                bridge.emergencyReenableStockLauncherAsync { statusMsg ->
                    runOnUiThread {
                        recoveryStatusText?.text = statusMsg
                    }
                }
            }
        }
    }

    private fun rebuildWebViewAfterCrash() {
        if (isFinishing || isDestroyed || !::rootContainer.isInitialized) return
        dismissNativeRecoveryOverlay()
        uiHealthyConfirmed = false
        try {
            if (::webView.isInitialized) {
                (webView.parent as? ViewGroup)?.removeView(webView)
                webView.destroy()
            }
        } catch (_: Exception) {
            // Already detached or destroyed
        }
        val fresh = createConfiguredWebView()
        webView = fresh
        if (::bridge.isInitialized) {
            bridge.attachWebView(fresh)
            fresh.addJavascriptInterface(bridge, "MarseAndroidBridge")
        }
        if (!isTvHardware) {
            attachPhoneWindowInsets(fresh)
        }
        rootContainer.addView(
            fresh,
            0,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        if (!isTvHardware) {
            ViewCompat.requestApplyInsets(fresh)
        }
        armHealthWatchdog()
        fresh.loadUrl("https://appassets.androidplatform.net/index.html")
        fresh.requestFocus()
    }

    private fun attachPhoneWindowInsets(targetWebView: WebView) {
        ViewCompat.setOnApplyWindowInsetsListener(targetWebView) { _, windowInsets ->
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

    private fun dpToPx(dp: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            dp.toFloat(),
            resources.displayMetrics
        ).toInt()
    }

    private fun createRecoveryButtonBg(primary: Boolean): StateListDrawable {
        val focused = GradientDrawable().apply {
            cornerRadius = dpToPx(14).toFloat()
            setColor(if (primary) Color.WHITE else Color.parseColor("#264958"))
            setStroke(dpToPx(3), Color.parseColor("#99E7FF"))
        }
        val normal = GradientDrawable().apply {
            cornerRadius = dpToPx(14).toFloat()
            setColor(if (primary) Color.parseColor("#DCEEFF") else Color.parseColor("#182A44"))
            setStroke(dpToPx(1), Color.parseColor("#54729B"))
        }
        return StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), focused)
            addState(intArrayOf(android.R.attr.state_pressed), focused)
            addState(intArrayOf(), normal)
        }
    }

    private fun dismissNativeRecoveryOverlay() {
        val overlay = recoveryOverlayView ?: return
        recoveryOverlayView = null
        recoveryStatusText = null
        try {
            rootContainer.removeView(overlay)
        } catch (_: Exception) {
            // Ignore detach error
        }
        if (::webView.isInitialized) {
            webView.requestFocus()
        }
    }

    private fun showNativeRecoveryOverlay(reason: String) {
        if (isFinishing || isDestroyed || !::rootContainer.isInitialized) return
        dismissNativeTvIntroVideo(immediate = true)
        if (recoveryOverlayView != null) {
            recoveryStatusText?.text = reason
            return
        }

        val overlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#F2070D1A"))
            isClickable = true
        }

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = GradientDrawable().apply {
                cornerRadius = dpToPx(22).toFloat()
                setColor(Color.parseColor("#111D34"))
                setStroke(dpToPx(2), Color.parseColor("#4D6E9E"))
            }
            setPadding(dpToPx(28), dpToPx(26), dpToPx(28), dpToPx(26))
            layoutParams = FrameLayout.LayoutParams(
                dpToPx(if (isTvHardware) 540 else 340),
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }

        val badge = TextView(this).apply {
            text = "MARSE OS · BEZPEČNÁ OBNOVA"
            setTextColor(Color.parseColor("#99E7FF"))
            textSize = 12f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
        }
        val title = TextView(this).apply {
            text = "Ochrana proti čiernej obrazovke"
            setTextColor(Color.WHITE)
            textSize = 22f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            setPadding(0, dpToPx(6), 0, dpToPx(10))
        }
        val statusView = TextView(this).apply {
            text = reason
            setTextColor(Color.parseColor("#D4E1F5"))
            textSize = 14f
            setPadding(0, 0, 0, dpToPx(18))
        }
        recoveryStatusText = statusView

        fun makeActionButton(label: String, primary: Boolean, onActivate: () -> Unit): TextView {
            return TextView(this).apply {
                text = label
                setTextColor(if (primary) Color.parseColor("#081224") else Color.WHITE)
                textSize = 15f
                typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
                gravity = Gravity.CENTER
                isFocusable = true
                isFocusableInTouchMode = true
                isClickable = true
                background = createRecoveryButtonBg(primary)
                setPadding(dpToPx(18), dpToPx(14), dpToPx(18), dpToPx(14))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    bottomMargin = dpToPx(10)
                }
                setOnClickListener { onActivate() }
                setOnKeyListener { _, keyCode, ev ->
                    if (ev.action == KeyEvent.ACTION_DOWN &&
                        (keyCode == KeyEvent.KEYCODE_DPAD_CENTER || keyCode == KeyEvent.KEYCODE_ENTER)
                    ) {
                        onActivate()
                        true
                    } else {
                        false
                    }
                }
            }
        }

        val reloadBtn = makeActionButton("Znova načítať Marse OS", primary = true) {
            rendererCrashCount = 0
            MarseHomeAccessibilityService.recordHealthyBoot(this)
            rebuildWebViewAfterCrash()
        }
        val settingsBtn = makeActionButton(
            if (isTvHardware) "Otvoriť Nastavenia TV" else "Otvoriť Nastavenia telefónu",
            primary = false
        ) {
            openTvSystemSettings(this)
        }
        val restoreBtn = makeActionButton(
            if (isTvHardware) "Obnoviť pôvodný Google TV launcher" else "Zmeniť predvolený launcher",
            primary = false
        ) {
            if (isTvHardware) {
                statusView.text = "Obnovujem Google TV launcher a vypínam presmerovanie..."
                if (::bridge.isInitialized) {
                    bridge.emergencyReenableStockLauncherAsync { msg ->
                        runOnUiThread {
                            statusView.text = msg
                        }
                    }
                } else {
                    MarseHomeAccessibilityService.disableAllOverridesForSafety(this)
                    openTvSystemSettings(this)
                }
            } else {
                try {
                    startActivity(
                        Intent(Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    )
                } catch (_: Exception) {
                    openTvSystemSettings(this)
                }
            }
        }

        card.addView(badge)
        card.addView(title)
        card.addView(statusView)
        card.addView(reloadBtn)
        card.addView(settingsBtn)
        card.addView(restoreBtn)
        overlay.addView(card)

        recoveryOverlayView = overlay
        rootContainer.addView(
            overlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        overlay.bringToFront()
        reloadBtn.requestFocus()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initializeLauncherUi() {
        if (webViewInitialized) return
        webViewInitialized = true

        val failedBootCount = MarseHomeAccessibilityService.incrementPendingBootFailures(this)
        uiHealthyConfirmed = false
        webView = createConfiguredWebView()

        if (isTvHardware) {
            MarseHomeAccessibilityService.syncPrefsToDeviceProtectedStorage(this)
        }
        evaluateColdBootOrStandbySplash()
        bridge = MarseAndroidBridge(this, webView, isTvHardware)
        bridge.registerAppsChangedCallback()
        bridge.warmInstalledAppsCache()
        if (isTvHardware) {
            bridge.ensureSelfAccessibilityEnabledIfPermitted()
            bridge.autoConnectAdbInBackground(force = true)
        }
        MarseHomeAccessibilityService.onSettingsKeyCapturedListener = { keyCode, scanCode ->
            runOnUiThread {
                if (::webView.isInitialized) {
                    val keyName = MarseHomeAccessibilityService.formatKeyName(keyCode)
                    val safeName = keyName.replace("'", "")
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('marse-settings-key-captured', { detail: { keyCode: $keyCode, scanCode: $scanCode, keyName: '$safeName' } }));",
                        null
                    )
                }
            }
        }
        webView.addJavascriptInterface(bridge, "MarseAndroidBridge")

        if (!isTvHardware) {
            attachPhoneWindowInsets(webView)
        }

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#040508"))
            addView(
                webView,
                FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
            )
        }
        setContentView(rootContainer)
        registerScreenWakeReceiver()
        if (!isTvHardware) {
            ViewCompat.requestApplyInsets(webView)
        }
        if (isTvHardware && failedBootCount >= 3) {
            // Boot-loop protection: 3 consecutive unconfirmed startups trigger automatic safe recovery
            MarseHomeAccessibilityService.disableAllOverridesForSafety(this)
            showNativeRecoveryOverlay(
                "Zaznamenané 3 neúspešné štarty za sebou. Watchdog vypol presmerovanie a chráni TV pred čiernou obrazovkou."
            )
            if (!bridge.isAnyStockLauncherEnabledNow()) {
                bridge.emergencyReenableStockLauncherAsync { statusMsg ->
                    runOnUiThread {
                        recoveryStatusText?.text = statusMsg
                    }
                }
            }
            return
        }
        if (isTvHardware && pendingTvSplash) {
            pendingTvSplash = false
            playNativeTvIntroVideo()
        }
        armHealthWatchdog()
        webView.loadUrl("https://appassets.androidplatform.net/index.html")
        webView.requestFocus()
    }

    private fun buildMp4RangeResponse(
        rawPath: String,
        headers: Map<String, String>?
    ): WebResourceResponse? {
        val assetPath = rawPath.trimStart('/')
        return try {
            val afd = assets.openFd(assetPath)
            val totalLength = afd.length
            if (totalLength <= 0L) {
                afd.close()
                return null
            }
            val rangeHeader = headers?.entries?.firstOrNull {
                it.key.equals("Range", ignoreCase = true)
            }?.value?.trim()

            var start = 0L
            var end = totalLength - 1L
            var isPartial = false
            if (!rangeHeader.isNullOrEmpty() && rangeHeader.startsWith("bytes=")) {
                val spec = rangeHeader.removePrefix("bytes=").substringBefore(',').trim()
                val dash = spec.indexOf('-')
                if (dash >= 0) {
                    val startPart = spec.substring(0, dash).trim()
                    val endPart = spec.substring(dash + 1).trim()
                    start = startPart.toLongOrNull()?.coerceIn(0L, totalLength - 1L) ?: 0L
                    end = if (endPart.isNotEmpty()) {
                        endPart.toLongOrNull()?.coerceIn(start, totalLength - 1L) ?: (totalLength - 1L)
                    } else {
                        totalLength - 1L
                    }
                    isPartial = true
                }
            }
            val contentLength = (end - start + 1L).coerceAtLeast(0L)
            val rawStream = afd.createInputStream()
            var remainingToSkip = start
            while (remainingToSkip > 0L) {
                val skipped = rawStream.skip(remainingToSkip)
                if (skipped <= 0L) break
                remainingToSkip -= skipped
            }
            val boundedStream = object : java.io.FilterInputStream(rawStream) {
                private var remaining = contentLength
                override fun read(): Int {
                    if (remaining <= 0L) return -1
                    val b = super.read()
                    if (b >= 0) remaining--
                    return b
                }
                override fun read(b: ByteArray, off: Int, len: Int): Int {
                    if (remaining <= 0L) return -1
                    val toRead = minOf(len.toLong(), remaining).toInt()
                    val count = super.read(b, off, toRead)
                    if (count > 0) remaining -= count
                    return count
                }
                override fun close() {
                    try {
                        super.close()
                    } finally {
                        try {
                            afd.close()
                        } catch (e: Exception) {
                            // Ignore descriptor close errors
                        }
                    }
                }
            }
            val responseHeaders = HashMap<String, String>().apply {
                put("Accept-Ranges", "bytes")
                put("Content-Length", contentLength.toString())
                put("Cache-Control", "no-cache")
                if (isPartial) {
                    put("Content-Range", "bytes $start-$end/$totalLength")
                }
            }
            WebResourceResponse(
                "video/mp4",
                null,
                if (isPartial) 206 else 200,
                if (isPartial) "Partial Content" else "OK",
                responseHeaders,
                boundedStream
            )
        } catch (e: Exception) {
            null
        }
    }

    private fun dispatchOpenQuickSettings(onFallback: (() -> Unit)? = null) {
        if (!::webView.isInitialized || !uiHealthyConfirmed || recoveryOverlayView != null) {
            onFallback?.invoke()
            return
        }
        cancelQuickSettingsFallback()
        if (onFallback != null) {
            val fallbackTask = Runnable {
                quickSettingsFallbackRunnable = null
                if (!isFinishing && !isDestroyed) {
                    onFallback()
                }
            }
            quickSettingsFallbackRunnable = fallbackTask
            splashHandler.postDelayed(fallbackTask, QUICK_SETTINGS_ACK_TIMEOUT_MS)
        }
        webView.post {
            if (!isFinishing && !isDestroyed && ::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('marse-open-quick-settings'));",
                    null
                )
            } else {
                cancelQuickSettingsFallback()
                onFallback?.invoke()
            }
        }
    }

    private fun dispatchOpenQuickOptimize() {
        if (!::webView.isInitialized) return
        webView.post {
            if (!isFinishing && !isDestroyed && ::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('marse-open-quick-optimize'));",
                    null
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (intent.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS, false)) {
            intent.removeExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS)
            dispatchOpenQuickSettings()
        }
        if (intent.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE, false)) {
            intent.removeExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE)
            dispatchOpenQuickOptimize()
        }
        if (intent.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH, false)) {
            intent.removeExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH)
            if (isTvHardware) {
                dispatchWakeSplashDelayed()
            }
        }
    }

    override fun onPause() {
        if (resumedHome?.get() === this) resumedHome = null
        if (::webView.isInitialized) {
            try {
                webView.onPause()
            } catch (_: Exception) {
                // Ignore WebView pause errors
            }
        }
        recordTvSeenUptime()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        resumedHome = java.lang.ref.WeakReference(this)
        if (::webView.isInitialized) {
            try {
                webView.onResume()
            } catch (_: Exception) {
                // Ignore WebView resume errors
            }
        }
        if (isTvHardware) {
            configureSystemBars()
            recordTvSeenUptime()
        }
        if (!webViewInitialized && MarseHomeAccessibilityService.isUserUnlockedSafe(this)) {
            unregisterUnlockReceiver()
            initializeLauncherUi()
            return
        }
        if (::bridge.isInitialized) {
            if (isTvHardware) {
                MarseHomeAccessibilityService.syncPrefsToDeviceProtectedStorage(this)
                bridge.ensureSelfAccessibilityEnabledIfPermitted()
                bridge.autoConnectAdbInBackground(force = false)
            }
            // Only warm cache if empty; LauncherApps.Callback refreshes on real installs/Work Profile changes
            bridge.warmInstalledAppsCacheIfEmpty()
        }
        if (::webView.isInitialized) {
            injectSafeAreaInsets(force = false)
            // Defer non-critical JS event until after the Home window transition finishes
            splashHandler.removeCallbacks(resumeEventRunnable)
            splashHandler.postDelayed(resumeEventRunnable, if (isTvHardware) 60L else 180L)
            if (intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS, false) == true) {
                intent.removeExtra(MarseHomeAccessibilityService.EXTRA_OPEN_QUICK_SETTINGS)
                dispatchOpenQuickSettings()
            }
            if (intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE, false) == true) {
                intent.removeExtra(MarseHomeAccessibilityService.EXTRA_RUN_QUICK_OPTIMIZE)
                dispatchOpenQuickOptimize()
            }
            if (isTvHardware) {
                val wakeExtra = intent?.getBooleanExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH, false) == true
                if (wakeExtra) {
                    intent.removeExtra(MarseHomeAccessibilityService.EXTRA_PLAY_WAKE_SPLASH)
                }
                val wakePref = readAndClearPendingWakePref()
                if (wasScreenOffForWakeSplash || wakeExtra || wakePref) {
                    dispatchWakeSplashDelayed()
                }
            }
            webView.requestFocus()
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (recoveryOverlayView != null) {
            return super.dispatchKeyEvent(event)
        }
        if (introPlaying) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0 &&
                (event.keyCode == KeyEvent.KEYCODE_DPAD_CENTER ||
                    event.keyCode == KeyEvent.KEYCODE_ENTER ||
                    event.keyCode == KeyEvent.KEYCODE_BACK)
            ) {
                dismissNativeTvIntroVideo(immediate = false)
            }
            return true
        }
        if (isTvHardware &&
            MarseHomeAccessibilityService.isCaptureModeActive() &&
            !MarseHomeAccessibilityService.isReservedNavKey(event.keyCode)
        ) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                MarseHomeAccessibilityService.saveCapturedSettingsKey(this, event.keyCode, event.scanCode)
                MarseHomeAccessibilityService.notifyMainActivityCaptureEvent(event.keyCode, event.scanCode)
            }
            return true
        }
        if (isTvHardware &&
            event.action == KeyEvent.ACTION_DOWN &&
            event.repeatCount == 0 &&
            !MarseHomeAccessibilityService.isReservedNavKey(event.keyCode)
        ) {
            MarseHomeAccessibilityService.recordLastRemoteKey(this, event.keyCode, event.scanCode)
        }
        if (isTvHardware && (event.keyCode == KeyEvent.KEYCODE_MENU ||
                MarseHomeAccessibilityService.isSettingsTriggerKey(this, event.keyCode, event.scanCode))) {
            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                dispatchOpenQuickSettings(onFallback = { openTvSystemSettings(this) })
            }
            return true
        }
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

    private fun injectSafeAreaInsets(force: Boolean = true) {
        if (!::webView.isInitialized || isTvHardware) return
        val key = "$safeTopDp:$safeBottomDp:$safeLeftDp:$safeRightDp"
        if (!force && key == lastInjectedInsetsKey) return
        lastInjectedInsetsKey = key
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
        private var resumedHome: java.lang.ref.WeakReference<MainActivity>? = null

        fun showHomeControls(onFallback: (() -> Unit)? = null): Boolean {
            val home = resumedHome?.get() ?: return false
            if (!home.hasWindowFocus() || home.introPlaying || !home.uiHealthyConfirmed || home.recoveryOverlayView != null) {
                return false
            }
            home.dispatchOpenQuickSettings(onFallback)
            return true
        }

        const val REQ_CODE_ROLE_HOME = 4102
        const val KEY_LAST_TV_SEEN_UPTIME_MS = "marse_last_tv_seen_uptime_ms"
        private const val STARTUP_HEALTH_TIMEOUT_MS = 7000L
        private const val QUICK_SETTINGS_ACK_TIMEOUT_MS = 380L

        fun openTvSettingsSection(context: Context, section: String): Boolean {
            val candidates = mutableListOf<Intent>()
            when (section.lowercase()) {
                "wifi", "network" -> {
                    candidates.add(Intent(Settings.ACTION_WIFI_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.connectivity.NetworkActivity")))
                }
                "bluetooth" -> {
                    candidates.add(Intent(Settings.ACTION_BLUETOOTH_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.accessories.AddAccessoryActivity")))
                }
                "accessibility" -> {
                    candidates.add(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.system.AccessibilityActivity")))
                }
                "display" -> {
                    candidates.add(Intent(Settings.ACTION_DISPLAY_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.device.display.DisplayActivity")))
                }
                "sound" -> {
                    candidates.add(Intent(Settings.ACTION_SOUND_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.device.sound.SoundActivity")))
                }
                "storage" -> {
                    candidates.add(Intent(Settings.ACTION_INTERNAL_STORAGE_SETTINGS))
                    candidates.add(Intent().setComponent(ComponentName("com.android.tv.settings", "com.android.tv.settings.device.storage.StorageActivity")))
                }
            }
            for (intent in candidates) {
                try {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                    return true
                } catch (e: Exception) {
                    // Try next fallback
                }
            }
            return openTvSystemSettings(context)
        }

        fun openTvSystemSettings(context: Context): Boolean {
            val pm = context.packageManager
            val candidates = mutableListOf<Intent>()
            if (detectIsAndroidTv(context)) {
                pm.getLeanbackLaunchIntentForPackage("com.android.tv.settings")?.let {
                    candidates.add(it)
                }
                pm.getLaunchIntentForPackage("com.android.tv.settings")?.let {
                    candidates.add(it)
                }
            }
            candidates.add(Intent(Settings.ACTION_SETTINGS))
            pm.getLaunchIntentForPackage("com.android.settings")?.let {
                candidates.add(it)
            }
            for (intent in candidates) {
                try {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    context.startActivity(intent)
                    return true
                } catch (e: Exception) {
                    // Try next fallback intent
                }
            }
            return false
        }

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
    private var webView: WebView,
    private val isTvHardware: Boolean
) {
    fun attachWebView(nextWebView: WebView) {
        this.webView = nextWebView
    }

    @JavascriptInterface
    fun confirmUiHealthy() {
        (activity as? MainActivity)?.markUiHealthy()
    }

    @JavascriptInterface
    fun ackQuickSettingsHandled() {
        (activity as? MainActivity)?.acknowledgeQuickSettingsHandled()
    }

    fun isAnyStockLauncherEnabledNow(): Boolean {
        val stock = detectInstalledStockLaunchers()
        if (stock.isEmpty()) return true
        return stock.any { isPackageEnabled(it) }
    }

    fun emergencyReenableStockLauncherAsync(onStatus: ((String) -> Unit)? = null) {
        MarseHomeAccessibilityService.disableAllOverridesForSafety(context)
        adbExecutor.execute {
            val prefs = context.getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            val savedHost = prefs.getString(KEY_ADB_HOST, "127.0.0.1")?.trim().orEmpty().ifEmpty { "127.0.0.1" }
            val savedPort = prefs.getInt(KEY_ADB_PORT, 5555).coerceIn(1, 65535)
            val targets = buildList {
                addAll(detectInstalledStockLaunchers().filter { PACKAGE_REGEX.matches(it) })
                if (isPackageInstalled(GOOGLE_TV_SETUP_WRAITH)) add(GOOGLE_TV_SETUP_WRAITH)
            }
            if (targets.isNotEmpty()) {
                val cmd = StringBuilder()
                for (t in targets) {
                    cmd.append("pm enable --user 0 ").append(t).append(" 2>/dev/null; ")
                    cmd.append("pm enable ").append(t).append(" 2>/dev/null; ")
                }
                cmd.append("echo restored")
                val res = adbClient.runShell(savedHost, savedPort, cmd.toString(), connectTimeoutMs = 2000, authTimeoutMs = 4500)
                if (res.ok) {
                    onStatus?.invoke("Google TV launcher bol obnovený cez ADB a presmerovanie Marse OS je vypnuté.")
                    val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    try {
                        context.startActivity(homeIntent)
                    } catch (_: Exception) {
                        MainActivity.openTvSystemSettings(context)
                    }
                    return@execute
                }
            }
            onStatus?.invoke("Presmerovanie Marse OS bolo vypnuté. Otváram systémové Nastavenia TV...")
            MainActivity.openTvSystemSettings(context)
        }
    }
    private val context: Context = activity.applicationContext
    private val executor = Executors.newSingleThreadExecutor()
    private val appCacheExecutor = Executors.newSingleThreadExecutor()
    private val adbExecutor = Executors.newSingleThreadExecutor()
    private val sleepScheduler = Executors.newSingleThreadScheduledExecutor()
    private val adbClient = LocalAdbClient(context)
    private val iconCacheMaxBytes: Int = if (isTvHardware) 4 * 1024 * 1024 else 6 * 1024 * 1024
    private val iconMemCache = object : LruCache<String, ByteArray>(iconCacheMaxBytes) {
        override fun sizeOf(key: String, value: ByteArray): Int = value.size
    }
    private val iconDiskDir: File by lazy {
        File(context.filesDir, "marse-icons").apply { mkdirs() }
    }
    private val bannerDiskDir: File by lazy {
        File(context.filesDir, "marse-banners").apply { mkdirs() }
    }
    private val appsIndexFile: File by lazy {
        File(context.filesDir, "marse-apps-index-v3.json")
    }

    @Suppress("DEPRECATION")
    fun trimMemoryCaches(level: Int) {
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW ||
            level >= android.content.ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN
        ) {
            iconMemCache.evictAll()
        }
    }
    @Volatile
    private var cachedAppsJson: String? = null
    @Volatile
    private var sleepFuture: ScheduledFuture<*>? = null
    @Volatile
    private var sleepTargetElapsedMs: Long = 0L
    @Volatile
    private var sleepScheduledAction: String = "sleep"
    @Volatile
    private var adbConnected: Boolean = false
    @Volatile
    private var lastAdbAutoCheckElapsedMs: Long = 0L
    @Volatile
    private var lastLaunchedPackage: String = ""
    private var torchEnabled: Boolean = false
    private var launcherAppsCallbackRegistered: Boolean = false
    private fun evictIconCache(packageName: String?, user: UserHandle?) {
        if (packageName.isNullOrBlank()) return
        val keys = ArrayList<String>(2)
        val myHandle = Process.myUserHandle()
        if (user == null || user == myHandle) {
            keys.add(packageName)
        } else {
            try {
                val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager
                val serial = userManager?.getSerialNumberForUser(user) ?: -1L
                if (serial >= 0L) {
                    keys.add("work:$serial:$packageName")
                }
            } catch (_: Exception) {
                // Ignore serial lookup failures
            }
        }
        for (key in keys) {
            iconMemCache.remove(key)
            iconMemCache.remove("banner:$key")
            try {
                iconCacheFileFor(key).delete()
                bannerCacheFileFor(key).delete()
            } catch (_: Exception) {
                // Ignore delete failures
            }
        }
    }

    private val launcherAppsCallback = object : LauncherApps.Callback() {
        override fun onPackageRemoved(packageName: String?, user: UserHandle?) {
            evictIconCache(packageName, user)
            warmInstalledAppsCache()
        }

        override fun onPackageAdded(packageName: String?, user: UserHandle?) {
            evictIconCache(packageName, user)
            warmInstalledAppsCache()
        }

        override fun onPackageChanged(packageName: String?, user: UserHandle?) {
            evictIconCache(packageName, user)
            warmInstalledAppsCache()
        }

        override fun onPackagesAvailable(
            packageNames: Array<out String>?,
            user: UserHandle?,
            replacing: Boolean
        ) {
            if (replacing && packageNames != null) {
                for (pkg in packageNames) evictIconCache(pkg, user)
            }
            warmInstalledAppsCache()
        }

        override fun onPackagesUnavailable(
            packageNames: Array<out String>?,
            user: UserHandle?,
            replacing: Boolean
        ) {
            warmInstalledAppsCache()
        }

        override fun onPackagesSuspended(packageNames: Array<out String>?, user: UserHandle?) {
            warmInstalledAppsCache()
        }

        override fun onPackagesUnsuspended(packageNames: Array<out String>?, user: UserHandle?) {
            warmInstalledAppsCache()
        }
    }

    fun registerAppsChangedCallback() {
        if (launcherAppsCallbackRegistered) return
        try {
            val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps
                ?: return
            launcherApps.registerCallback(launcherAppsCallback, Handler(Looper.getMainLooper()))
            launcherAppsCallbackRegistered = true
        } catch (_: Exception) {
            // Keep working if system denies callback registration
        }
    }

    fun unregisterAppsChangedCallback() {
        if (!launcherAppsCallbackRegistered) return
        launcherAppsCallbackRegistered = false
        try {
            val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps
                ?: return
            launcherApps.unregisterCallback(launcherAppsCallback)
        } catch (_: Exception) {
            // Ignore cleanup errors
        }
    }

    fun autoConnectAdbInBackground(force: Boolean = false) {
        val now = SystemClock.elapsedRealtime()
        if (!force && now - lastAdbAutoCheckElapsedMs < 20_000L) {
            return
        }
        lastAdbAutoCheckElapsedMs = now

        val prefs = context.getSharedPreferences(
            MarseHomeAccessibilityService.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val savedHost = prefs.getString(KEY_ADB_HOST, "127.0.0.1")?.trim().orEmpty().ifEmpty { "127.0.0.1" }
        val savedPort = prefs.getInt(KEY_ADB_PORT, 5555).coerceIn(1, 65535)

        adbExecutor.execute {
            val res = adbClient.runShell(
                savedHost,
                savedPort,
                "echo marse_adb_ok",
                connectTimeoutMs = 1800,
                authTimeoutMs = 3500
            )
            val connected = res.ok && res.output.contains("marse_adb_ok")
            adbConnected = connected
            emitAdbStatusEvent(connected, savedHost, savedPort)
        }
    }

    private fun saveAdbEndpoint(host: String, port: Int) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        try {
            val prefs = context.getSharedPreferences(
                MarseHomeAccessibilityService.PREFS_NAME,
                Context.MODE_PRIVATE
            )
            prefs.edit()
                .putString(KEY_ADB_HOST, cleanHost)
                .putInt(KEY_ADB_PORT, cleanPort)
                .apply()
        } catch (e: Exception) {
            // Ignore preference write failure
        }
    }

    private fun emitAdbStatusEvent(connected: Boolean, host: String, port: Int) {
        val payload = JSONObject().apply {
            put("connected", connected)
            put("host", host)
            put("port", port)
        }
        emitNativeEvent("marse-adb-status", payload)
    }

    fun warmInstalledAppsCacheIfEmpty() {
        if (cachedAppsJson != null) return
        warmInstalledAppsCache()
    }

    fun warmInstalledAppsCache() {
        appCacheExecutor.execute {
            try {
                val previous = cachedAppsJson
                val fresh = buildInstalledAppsJson()
                cachedAppsJson = fresh
                try {
                    appsIndexFile.writeText(fresh)
                } catch (_: Exception) {
                    // Non-fatal if disk write fails
                }
                if (previous != null && fresh != previous) {
                    emitNativeEvent("marse-apps-updated", JSONObject())
                }
            } catch (e: Exception) {
                // Keep existing cache if query fails
            }
        }
    }

    @JavascriptInterface
    fun performHapticTick() {
        activity.runOnUiThread {
            try {
                webView.performHapticFeedback(
                    HapticFeedbackConstants.CLOCK_TICK,
                    HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING
                )
            } catch (_: Exception) {
                // Ignore if haptics unavailable
            }
        }
    }

    @JavascriptInterface
    fun getTvInputsJson(): String {
        if (!isTvHardware) return "[]"
        return try {
            val tvInputManager = context.getSystemService(Context.TV_INPUT_SERVICE) as? TvInputManager
                ?: return "[]"
            val inputs = tvInputManager.tvInputList ?: return "[]"
            val arr = JSONArray()
            val sorted = inputs
                .filter { it.isPassthroughInput && !it.isHidden(context) }
                .sortedWith(
                    compareBy<TvInputInfo> {
                        if (it.type == TvInputInfo.TYPE_HDMI) 0 else 1
                    }.thenBy {
                        it.loadCustomLabel(context)?.toString()
                            ?: it.loadLabel(context)?.toString()
                            ?: it.id
                    }
                )
            for (info in sorted) {
                val rawLabel = info.loadCustomLabel(context)?.toString()?.trim()
                    ?.takeIf { it.isNotEmpty() }
                    ?: info.loadLabel(context)?.toString()?.trim()
                    ?.takeIf { it.isNotEmpty() }
                    ?: continue
                val typeStr = when (info.type) {
                    TvInputInfo.TYPE_HDMI -> "hdmi"
                    TvInputInfo.TYPE_COMPOSITE,
                    TvInputInfo.TYPE_COMPONENT,
                    TvInputInfo.TYPE_SCART,
                    TvInputInfo.TYPE_SVIDEO -> "av"
                    TvInputInfo.TYPE_TUNER -> "tuner"
                    else -> "other"
                }
                val connected = try {
                    tvInputManager.getInputState(info.id) == TvInputManager.INPUT_STATE_CONNECTED
                } catch (_: Exception) {
                    false
                }
                arr.put(
                    JSONObject().apply {
                        put("id", info.id)
                        put("label", rawLabel)
                        put("type", typeStr)
                        put("connected", connected)
                    }
                )
            }
            arr.toString()
        } catch (_: Exception) {
            "[]"
        }
    }

    @JavascriptInterface
    fun switchTvInput(inputId: String): Boolean {
        val safeId = inputId.trim()
        if (!isTvHardware || safeId.isEmpty()) return false
        return try {
            val channelUri = TvContract.buildChannelUriForPassthroughInput(safeId)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(channelUri, "vnd.android.cursor.item/channel")
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED
                )
            }
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            try {
                val fallbackIntent = Intent(Intent.ACTION_VIEW, TvContract.buildChannelUriForPassthroughInput(safeId)).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallbackIntent)
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    @JavascriptInterface
    fun openUrl(url: String): Boolean {
        val trimmed = url.trim()
        if (!trimmed.startsWith("https://")) return false
        return try {
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(trimmed)).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
            true
        } catch (_: Exception) {
            false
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
        val workRef = parseWorkPackageId(packageId)
        if (workRef != null) {
            return openWorkAppInfo(workRef)
        }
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
        val prefs = MarseHomeAccessibilityService.getBootPrefs(context)
        val homeOverrideEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED,
            true
        )
        val bootAutoStartEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
            true
        )
        val wakeAutoStartEnabled = prefs.getBoolean(
            MarseHomeAccessibilityService.KEY_WAKE_AUTO_START_ENABLED,
            true
        )
        val lastAutoLaunch = MarseHomeAccessibilityService.getLastAutoLaunchJson(context)

        val stockLaunchers = detectInstalledStockLaunchers()
        val anyStockEnabled = stockLaunchers.any { isPackageEnabled(it) }
        val hasSetupWraith = isPackageInstalled(GOOGLE_TV_SETUP_WRAITH)
        val setupWraithEnabled = hasSetupWraith && isPackageEnabled(GOOGLE_TV_SETUP_WRAITH)

        obj.put("isDefaultHome", isDefaultHome)
        obj.put("isAccessibilityEnabled", isAccessibilityEnabled)
        obj.put("isAccessibilityServiceBound", MarseHomeAccessibilityService.isServiceCurrentlyBound())
        obj.put("homeOverrideEnabled", homeOverrideEnabled)
        obj.put("bootAutoStartEnabled", bootAutoStartEnabled)
        obj.put("wakeAutoStartEnabled", wakeAutoStartEnabled)
        obj.put("isOverlayAllowed", isOverlayPermissionAllowed())
        obj.put("hasWriteSecureSettings", hasWriteSecureSettingsPermission())
        obj.put("isBatteryExempt", isBatteryOptimizationExempt())
        obj.put("isTv", isTvHardware)
        obj.put("currentHomePackage", currentHomePkg)
        obj.put("hasStockLaunchers", stockLaunchers.isNotEmpty())
        obj.put("anyStockLauncherEnabled", anyStockEnabled)
        obj.put("hasSetupWraith", hasSetupWraith)
        obj.put("setupWraithEnabled", setupWraithEnabled)
        obj.put("lastAutoLaunchAtMs", lastAutoLaunch.optLong("atMs", 0L))
        obj.put("lastAutoLaunchSource", lastAutoLaunch.optString("source", ""))
        obj.put("lastAutoLaunchResult", lastAutoLaunch.optString("result", ""))
        obj.put("lastAutoLaunchDetail", lastAutoLaunch.optString("detail", ""))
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
    fun openOverlaySettings(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${context.packageName}")
            )
            if (startSafeIntent(intent)) return true
        }
        return startSafeIntent(Intent(Settings.ACTION_SETTINGS))
    }

    @JavascriptInterface
    fun openBatteryOptimizationSettings(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val directIntent = Intent(
                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:${context.packageName}")
            )
            if (startSafeIntent(directIntent)) return true
            if (startSafeIntent(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))) return true
        }
        return startSafeIntent(Intent(Settings.ACTION_SETTINGS))
    }

    @JavascriptInterface
    fun setHomeOverrideEnabled(enabled: Boolean): Boolean {
        val ok = MarseHomeAccessibilityService.setBooleanPrefDual(
            context,
            MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED,
            enabled
        )
        if (enabled) {
            ensureSelfAccessibilityEnabledIfPermitted()
        }
        return ok
    }

    @JavascriptInterface
    fun setBootAutoStartEnabled(enabled: Boolean): Boolean {
        val ok = MarseHomeAccessibilityService.setBooleanPrefDual(
            context,
            MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
            enabled
        )
        if (enabled) {
            ensureSelfAccessibilityEnabledIfPermitted()
        }
        return ok
    }

    @JavascriptInterface
    fun setWakeAutoStartEnabled(enabled: Boolean): Boolean {
        val ok = MarseHomeAccessibilityService.setBooleanPrefDual(
            context,
            MarseHomeAccessibilityService.KEY_WAKE_AUTO_START_ENABLED,
            enabled
        )
        if (enabled) {
            ensureSelfAccessibilityEnabledIfPermitted()
        }
        return ok
    }

    @JavascriptInterface
    fun testAutoStartNow(delayMs: Int): Boolean {
        return try {
            val clamped = delayMs.coerceIn(400, 4000).toLong()
            MarseHomeAccessibilityService.runAutoStartTest(context, clamped) {
                notifyLauncherStatusChanged()
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    private fun isOverlayPermissionAllowed(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                Settings.canDrawOverlays(context)
            } catch (e: Exception) {
                false
            }
        } else {
            true
        }
    }

    private fun hasWriteSecureSettingsPermission(): Boolean {
        return try {
            context.checkSelfPermission(android.Manifest.permission.WRITE_SECURE_SETTINGS) ==
                PackageManager.PERMISSION_GRANTED
        } catch (e: Exception) {
            false
        }
    }

    private fun isBatteryOptimizationExempt(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
                pm?.isIgnoringBatteryOptimizations(context.packageName) == true
            } catch (e: Exception) {
                false
            }
        } else {
            true
        }
    }

    /**
     * Self-heals MarseHomeAccessibilityService silently if WRITE_SECURE_SETTINGS was granted
     * via the safe ADB setup and the firmware/updater turned Accessibility off.
     */
    fun ensureSelfAccessibilityEnabledIfPermitted() {
        if (!hasWriteSecureSettingsPermission()) return
        val prefs = MarseHomeAccessibilityService.getBootPrefs(context)
        val wantOverride = prefs.getBoolean(MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED, true)
        val wantBoot = prefs.getBoolean(MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED, true)
        val wantWake = prefs.getBoolean(MarseHomeAccessibilityService.KEY_WAKE_AUTO_START_ENABLED, true)
        if (!wantOverride && !wantBoot && !wantWake) return
        if (isHomeAccessibilityServiceEnabled()) return

        try {
            val component = ComponentName(context, MarseHomeAccessibilityService::class.java).flattenToString()
            val current = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ).orEmpty().trim()
            val parts = current.split(':').map { it.trim() }.filter { it.isNotEmpty() && it != "null" }.toMutableList()
            if (parts.none { it.equals(component, ignoreCase = true) }) {
                parts.add(component)
            }
            Settings.Secure.putString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES,
                parts.joinToString(":")
            )
            Settings.Secure.putInt(context.contentResolver, Settings.Secure.ACCESSIBILITY_ENABLED, 1)
        } catch (e: Exception) {
            // Ignore if system policy denies update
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
        try {
            if (appsIndexFile.exists() && appsIndexFile.length() > 2L) {
                val persisted = appsIndexFile.readText()
                if (persisted.startsWith("[")) {
                    cachedAppsJson = persisted
                    warmInstalledAppsCache()
                    return persisted
                }
            }
        } catch (_: Exception) {
            // Fall through to fresh query
        }
        val fresh = buildInstalledAppsJson()
        cachedAppsJson = fresh
        try {
            appsIndexFile.writeText(fresh)
        } catch (_: Exception) {
            // Ignore write errors
        }
        return fresh
    }

    private fun appIconUrlFor(packageKey: String): String {
        val encoded = Uri.encode(packageKey)
        return "https://appassets.androidplatform.net/app-icon/$encoded.webp"
    }

    private fun appBannerUrlFor(packageKey: String): String {
        val encoded = Uri.encode(packageKey)
        return "https://appassets.androidplatform.net/app-banner/$encoded.webp"
    }

    private fun iconCacheFileFor(packageKey: String): File {
        val safeName = packageKey.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        return File(iconDiskDir, "$safeName.webp")
    }

    private fun bannerCacheFileFor(packageKey: String): File {
        val safeName = packageKey.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        return File(bannerDiskDir, "$safeName.webp")
    }

    fun buildAppIconResponse(rawPath: String): WebResourceResponse? {
        val filePart = rawPath.removePrefix("/app-icon/").removeSuffix(".webp")
        val packageKey = Uri.decode(filePart).trim()
        if (packageKey.isEmpty()) return null

        val bytes = iconMemCache.get(packageKey) ?: run {
            val diskFile = iconCacheFileFor(packageKey)
            val fromDisk = try {
                if (diskFile.exists() && diskFile.length() > 16L) diskFile.readBytes() else null
            } catch (_: Exception) {
                null
            }
            val resolved = fromDisk ?: renderAndCacheAppIconBytes(packageKey)
            if (resolved != null) {
                iconMemCache.put(packageKey, resolved)
            }
            resolved
        } ?: return null

        val headers = HashMap<String, String>().apply {
            put("Cache-Control", "public, max-age=86400")
            put("Content-Length", bytes.size.toString())
        }
        return WebResourceResponse(
            "image/webp",
            null,
            200,
            "OK",
            headers,
            java.io.ByteArrayInputStream(bytes)
        )
    }

    fun buildAppBannerResponse(rawPath: String): WebResourceResponse? {
        val filePart = rawPath.removePrefix("/app-banner/").removeSuffix(".webp")
        val packageKey = Uri.decode(filePart).trim()
        if (packageKey.isEmpty()) return null

        val memKey = "banner:$packageKey"
        val bytes = iconMemCache.get(memKey) ?: run {
            val diskFile = bannerCacheFileFor(packageKey)
            val fromDisk = try {
                if (diskFile.exists() && diskFile.length() > 16L) diskFile.readBytes() else null
            } catch (_: Exception) {
                null
            }
            val resolved = fromDisk ?: renderAndCacheAppBannerBytes(packageKey)
            if (resolved != null) {
                iconMemCache.put(memKey, resolved)
            }
            resolved
        } ?: return null

        val headers = HashMap<String, String>().apply {
            put("Cache-Control", "public, max-age=86400")
            put("Content-Length", bytes.size.toString())
        }
        return WebResourceResponse(
            "image/webp",
            null,
            200,
            "OK",
            headers,
            java.io.ByteArrayInputStream(bytes)
        )
    }

    private fun renderAndCacheAppBannerBytes(packageKey: String): ByteArray? {
        if (parseWorkPackageId(packageKey) != null) return null
        val pm = context.packageManager
        val drawable: Drawable? = try {
            val leanbackIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER)
                setPackage(packageKey)
            }
            val resolveInfo = pm.resolveActivity(leanbackIntent, 0)
            val activityBanner = resolveInfo?.activityInfo?.loadBanner(pm)
            activityBanner ?: pm.getApplicationBanner(packageKey)
        } catch (_: Exception) {
            null
        } ?: return null

        val bytes = encodeDrawableToWebpBytes(drawable, width = 320, height = 180, quality = 84) ?: return null
        try {
            bannerCacheFileFor(packageKey).writeBytes(bytes)
        } catch (_: Exception) {
            // Non-fatal if disk write fails
        }
        return bytes
    }

    private fun renderAndCacheAppIconBytes(packageKey: String): ByteArray? {
        val drawable: Drawable? = try {
            val workRef = parseWorkPackageId(packageKey)
            if (workRef != null) {
                val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager
                val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps
                val userHandle = userManager?.getUserForSerialNumber(workRef.userSerial)
                val info = if (userHandle != null) {
                    launcherApps?.getActivityList(workRef.packageName, userHandle)?.firstOrNull()
                } else {
                    null
                }
                val densityDpi = context.resources.displayMetrics.densityDpi
                try {
                    info?.getBadgedIcon(densityDpi)
                } catch (_: Exception) {
                    if (info != null && userHandle != null) {
                        context.packageManager.getUserBadgedIcon(info.getIcon(densityDpi), userHandle)
                    } else {
                        null
                    }
                }
            } else {
                context.packageManager.getApplicationIcon(packageKey)
            }
        } catch (_: Exception) {
            null
        } ?: return null

        val bytes = encodeDrawableToWebpBytes(drawable) ?: return null
        try {
            iconCacheFileFor(packageKey).writeBytes(bytes)
        } catch (_: Exception) {
            // Non-fatal if disk write fails
        }
        return bytes
    }

    private data class WorkAppRef(val userSerial: Long, val packageName: String)

    private fun parseWorkPackageId(raw: String): WorkAppRef? {
        val trimmed = raw.trim()
        if (!trimmed.startsWith("work:")) return null
        val rest = trimmed.removePrefix("work:")
        val sep = rest.indexOf(':')
        if (sep <= 0 || sep >= rest.length - 1) return null
        val serial = rest.substring(0, sep).toLongOrNull() ?: return null
        if (serial < 0L) return null
        val pkg = rest.substring(sep + 1).trim()
        if (pkg.isEmpty()) return null
        return WorkAppRef(serial, pkg)
    }

    private fun isWorkProfilePaused(userManager: UserManager, userHandle: UserHandle): Boolean {
        return try {
            userManager.isQuietModeEnabled(userHandle)
        } catch (_: Exception) {
            false
        }
    }

    private fun openWorkAppInfo(workRef: WorkAppRef): Boolean {
        return try {
            val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager ?: return false
            val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps ?: return false
            val userHandle = userManager.getUserForSerialNumber(workRef.userSerial) ?: return false
            val activityInfo = launcherApps.getActivityList(workRef.packageName, userHandle).firstOrNull()
                ?: return false
            launcherApps.startAppDetailsActivity(activityInfo.componentName, userHandle, null, null)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun appendWorkProfileApps(seen: LinkedHashMap<String, JSONObject>) {
        if (isTvHardware) return
        val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager ?: return
        val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps ?: return
        val selfPkg = context.packageName
        val myHandle = Process.myUserHandle()

        val profiles = try {
            userManager.userProfiles
        } catch (_: Exception) {
            return
        }

        for (profile in profiles) {
            if (profile == myHandle) continue
            val serial = try {
                userManager.getSerialNumberForUser(profile)
            } catch (_: Exception) {
                continue
            }
            if (serial < 0L) continue

            val isPaused = isWorkProfilePaused(userManager, profile)
            val activities = try {
                launcherApps.getActivityList(null, profile)
            } catch (_: Exception) {
                continue
            }

            for (info in activities) {
                val pkg = info.componentName?.packageName ?: continue
                if (pkg == selfPkg) continue
                val workId = "work:$serial:$pkg"
                if (seen.containsKey(workId)) continue

                val label = info.label?.toString()?.trim().orEmpty()
                if (label.isEmpty()) continue

                val appInfo = info.applicationInfo
                val category = guessCategory(appInfo, pkg)
                val iconUrl = appIconUrlFor(workId)

                val obj = JSONObject().apply {
                    put("packageId", workId)
                    put("name", label)
                    put("category", category)
                    put("isWorkProfile", true)
                    put("userSerial", serial)
                    put("isPaused", isPaused)
                    put(
                        "subtitle",
                        if (isPaused) "Pracovný profil · pozastavený" else "Pracovný profil"
                    )
                    put("iconDataUrl", iconUrl)
                }
                seen[workId] = obj
            }
        }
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
                val hasBanner = isTvHardware && (info.activityInfo.banner != 0 || appInfo.banner != 0)
                val obj = JSONObject().apply {
                    put("packageId", pkg)
                    put("name", label)
                    put("category", category)
                    put("iconDataUrl", appIconUrlFor(pkg))
                    if (hasBanner) {
                        put("bannerDataUrl", appBannerUrlFor(pkg))
                    }
                }
                seen[pkg] = obj
            }
        }

        try {
            appendWorkProfileApps(seen)
        } catch (_: Exception) {
            // Do not break personal app listing if Work Profile query is denied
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
        val workRef = parseWorkPackageId(packageId)
        if (workRef != null) {
            return try {
                val userManager = context.getSystemService(Context.USER_SERVICE) as? UserManager ?: return false
                val launcherApps = context.getSystemService(Context.LAUNCHER_APPS_SERVICE) as? LauncherApps ?: return false
                val userHandle = userManager.getUserForSerialNumber(workRef.userSerial) ?: return false
                val activityInfo = launcherApps.getActivityList(workRef.packageName, userHandle).firstOrNull()
                    ?: return false
                launcherApps.startMainActivity(activityInfo.componentName, userHandle, null, null)
                lastLaunchedPackage = packageId
                true
            } catch (_: Exception) {
                false
            }
        }

        val pm = context.packageManager
        val intent = pm.getLeanbackLaunchIntentForPackage(packageId)
            ?: pm.getLaunchIntentForPackage(packageId)
            ?: return false

        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return try {
            context.startActivity(intent)
            if (packageId != context.packageName) {
                lastLaunchedPackage = packageId
                MarseHomeAccessibilityService.lastForegroundAppPackage = packageId
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun getLastActiveAppPackage(): String {
        val fromService = MarseHomeAccessibilityService.lastForegroundAppPackage.trim()
        if (fromService.isNotEmpty() && fromService != context.packageName) {
            return fromService
        }
        return lastLaunchedPackage
    }

    @JavascriptInterface
    fun getAdbConnectionStateJson(): String {
        val prefs = context.getSharedPreferences(
            MarseHomeAccessibilityService.PREFS_NAME,
            Context.MODE_PRIVATE
        )
        val savedHost = prefs.getString(KEY_ADB_HOST, "127.0.0.1")?.trim().orEmpty().ifEmpty { "127.0.0.1" }
        val savedPort = prefs.getInt(KEY_ADB_PORT, 5555).coerceIn(1, 65535)
        return JSONObject().apply {
            put("connected", adbConnected)
            put("host", savedHost)
            put("port", savedPort)
        }.toString()
    }

    @JavascriptInterface
    fun isWakeVideoEnabled(): Boolean =
        activity.getSharedPreferences("nova", Context.MODE_PRIVATE).getBoolean("wakeVideo", true)

    @JavascriptInterface
    fun setWakeVideoEnabled(enabled: Boolean) {
        activity.getSharedPreferences("nova", Context.MODE_PRIVATE).edit().putBoolean("wakeVideo", enabled).apply()
    }

    @JavascriptInterface
    fun previewWakeVideo() {
        (activity as? MainActivity)?.previewWakeVideo()
    }

    @JavascriptInterface
    fun shouldPlayTvSplash(): Boolean {
        if (!isTvHardware) return false
        return (activity as? MainActivity)?.consumePendingTvSplash() ?: false
    }

    @JavascriptInterface
    fun openSystemSettings(): Boolean {
        return MainActivity.openTvSystemSettings(context)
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

    @JavascriptInterface
    fun openDeveloperSettings(): Boolean {
        if (startSafeIntent(Intent(Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS))) return true
        if (startSafeIntent(Intent(Settings.ACTION_DEVICE_INFO_SETTINGS))) return true
        return startSafeIntent(Intent(Settings.ACTION_SETTINGS))
    }

    @JavascriptInterface
    fun openSettingsSection(section: String): Boolean {
        return MainActivity.openTvSettingsSection(context, section)
    }

    @JavascriptInterface
    fun getSettingsKeyConfigJson(): String {
        val prefs = MarseHomeAccessibilityService.getBootPrefs(context)
        val customKey = prefs.getInt(MarseHomeAccessibilityService.KEY_CUSTOM_SETTINGS_KEYCODE, 0)
        val customScan = prefs.getInt(MarseHomeAccessibilityService.KEY_CUSTOM_SETTINGS_SCANCODE, 0)
        val lastKey = prefs.getInt(MarseHomeAccessibilityService.KEY_LAST_REMOTE_KEYCODE, 0)
        val lastScan = prefs.getInt(MarseHomeAccessibilityService.KEY_LAST_REMOTE_SCANCODE, 0)
        val lastName = prefs.getString(MarseHomeAccessibilityService.KEY_LAST_REMOTE_KEYNAME, "").orEmpty()
        return JSONObject().apply {
            put("customKeyCode", customKey)
            put("customScanCode", customScan)
            put("customKeyName", if (customKey > 0) MarseHomeAccessibilityService.formatKeyName(customKey) else "")
            put("lastKeyCode", lastKey)
            put("lastScanCode", lastScan)
            put("lastKeyName", lastName)
            put("captureActive", MarseHomeAccessibilityService.isCaptureModeActive())
        }.toString()
    }

    @JavascriptInterface
    fun startSettingsKeyCapture(): Boolean {
        MarseHomeAccessibilityService.startSettingsKeyCaptureWindow(12_000L)
        return true
    }

    @JavascriptInterface
    fun cancelSettingsKeyCapture(): Boolean {
        MarseHomeAccessibilityService.cancelSettingsKeyCaptureWindow()
        return true
    }

    @JavascriptInterface
    fun clearCustomSettingsKey(): Boolean {
        MarseHomeAccessibilityService.clearCapturedSettingsKey(context)
        return true
    }

    @JavascriptInterface
    fun openStorageSettings(): Boolean {
        return MainActivity.openTvSettingsSection(context, "storage")
    }

    // Lightweight home-screen telemetry; never scan folders or installed packages here.
    @JavascriptInterface
    fun getLauncherMemoryJson(): String {
        return try {
            val manager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                ?: return "{}"
            val memory = ActivityManager.MemoryInfo()
            manager.getMemoryInfo(memory)
            JSONObject().apply {
                put("totalRamMb", (memory.totalMem / (1024L * 1024L)).toInt())
                put("availRamMb", (memory.availMem / (1024L * 1024L)).toInt())
                put("lowRamDevice", manager.isLowRamDevice)
            }.toString()
        } catch (_: Exception) {
            "{}"
        }
    }

    @JavascriptInterface
    @Suppress("DEPRECATION")
    fun getSystemHealthJson(): String {
        val obj = JSONObject()
        try {
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val memInfo = ActivityManager.MemoryInfo()
            if (am != null) {
                am.getMemoryInfo(memInfo)
            }
            val totalRamMb = (memInfo.totalMem / (1024L * 1024L)).toInt().coerceAtLeast(1)
            val availRamMb = (memInfo.availMem / (1024L * 1024L)).toInt().coerceAtLeast(0)
            val usedRamMb = (totalRamMb - availRamMb).coerceAtLeast(0)

            val stat = StatFs(Environment.getDataDirectory().path)
            val totalStorageBytes = stat.totalBytes.coerceAtLeast(1L)
            val freeStorageBytes = stat.availableBytes.coerceAtLeast(0L)
            val usedStorageBytes = (totalStorageBytes - freeStorageBytes).coerceAtLeast(0L)

            val downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            val downloadScan = scanFolderMetrics(downloadsDir)
            val appCacheBytes = computeDirSize(context.cacheDir) +
                (context.externalCacheDir?.let { computeDirSize(it) } ?: 0L)

            val stockLaunchers = detectInstalledStockLaunchers()
            val stockLauncherArr = JSONArray()
            var anyStockEnabled = false
            for (pkg in stockLaunchers) {
                val enabled = isPackageEnabled(pkg)
                if (enabled) anyStockEnabled = true
                stockLauncherArr.put(JSONObject().apply {
                    put("packageId", pkg)
                    put("enabled", enabled)
                })
            }

            val junkScan = scanJunkAndApkMetrics()

            obj.put("totalRamMb", totalRamMb)
            obj.put("usedRamMb", usedRamMb)
            obj.put("availRamMb", availRamMb)
            obj.put("totalStorageBytes", totalStorageBytes)
            obj.put("usedStorageBytes", usedStorageBytes)
            obj.put("freeStorageBytes", freeStorageBytes)
            obj.put("downloadsFileCount", downloadScan.first)
            obj.put("downloadsBytes", downloadScan.second)
            obj.put("junkFileCount", junkScan.junkCount)
            obj.put("junkBytes", junkScan.junkBytes)
            obj.put("oldApkCount", junkScan.apkCount)
            obj.put("oldApkBytes", junkScan.apkBytes)
            obj.put("appCacheBytes", appCacheBytes)
            obj.put("adbConnected", adbConnected)
            obj.put("stockLaunchers", stockLauncherArr)
            obj.put("anyStockLauncherEnabled", anyStockEnabled)
        } catch (e: Exception) {
            obj.put("error", e.localizedMessage ?: "Nepodarilo sa načítať systémové údaje.")
        }
        return obj.toString()
    }

    @JavascriptInterface
    fun getManageablePackagesJson(): String {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val arr = JSONArray()
        try {
            val apps = pm.getInstalledApplications(
                PackageManager.GET_META_DATA or PackageManager.MATCH_DISABLED_COMPONENTS
            )
            val items = ArrayList<JSONObject>()
            for (appInfo in apps) {
                val pkg = appInfo.packageName ?: continue
                if (pkg == selfPkg || isProtectedCorePackage(pkg)) continue

                val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
                val isStock = STOCK_TV_LAUNCHERS.contains(pkg)
                // Never recommend disabling stock Google TV launchers (prevents black screen on reboot)
                val isBloat = !isStock && isRecommendedBloatPackage(pkg)

                // Show user apps, stock TV launchers, recommended bloatware, or system apps with a real label
                val label = try {
                    pm.getApplicationLabel(appInfo)?.toString()?.trim().orEmpty()
                } catch (e: Exception) {
                    ""
                }
                if (label.isEmpty() || label == pkg) {
                    if (!isStock && !isBloat) continue
                }

                // Skip hidden framework/overlay packages that have no launcher intent and aren't known bloat
                val hasLaunchIntent = pm.getLeanbackLaunchIntentForPackage(pkg) != null ||
                    pm.getLaunchIntentForPackage(pkg) != null
                if (isSystem && !hasLaunchIntent && !isStock && !isBloat && appInfo.enabled) {
                    continue
                }

                items.add(JSONObject().apply {
                    put("packageId", pkg)
                    put("name", if (label.isNotEmpty()) label else pkg)
                    put("isSystem", isSystem)
                    put("isEnabled", appInfo.enabled)
                    put("isStockLauncher", isStock)
                    put("isRecommendedBloat", isBloat)
                })
            }

            items.sortWith(
                compareByDescending<JSONObject> { it.optBoolean("isStockLauncher") }
                    .thenByDescending { it.optBoolean("isRecommendedBloat") }
                    .thenBy { it.optBoolean("isEnabled") }
                    .thenBy { it.optString("name").lowercase() }
            )
            for (item in items) {
                arr.put(item)
            }
        } catch (e: Exception) {
            // Return empty array on failure
        }
        return arr.toString()
    }

    @JavascriptInterface
    fun getRunningProcessesJson(host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        adbExecutor.execute {
            try {
                val res = adbClient.runShell(
                    cleanHost,
                    cleanPort,
                    "ps -A -o RSS,NAME 2>/dev/null || ps -o RSS,NAME 2>/dev/null",
                    connectTimeoutMs = 1800,
                    authTimeoutMs = 3500
                )
                val processArr = JSONArray()
                val adbUsed = res.ok && res.output.isNotBlank()
                if (adbUsed) {
                    adbConnected = true
                    val found = scanStoppableRunningAppsFromPs(res.output, foregroundPkg = null)
                    for (entry in found) {
                        processArr.put(JSONObject().apply {
                            put("packageId", entry.packageId)
                            put("name", entry.name)
                            put("ramMb", entry.ramMb)
                            put("isSystem", entry.isSystem)
                            put("isRecommendedStop", entry.isRecommendedStop)
                        })
                    }
                }
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("adbUsed", adbUsed)
                    put("processes", processArr)
                }
                emitNativeEvent("marse-running-processes", payload)
            } catch (e: Exception) {
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", false)
                    put("adbUsed", false)
                    put("processes", JSONArray())
                    put("error", e.localizedMessage ?: "Nepodarilo sa načítať bežiace procesy.")
                }
                emitNativeEvent("marse-running-processes", payload)
            }
        }
    }

    @JavascriptInterface
    fun stopProcessViaAdb(packageId: String, host: String, port: Int, requestId: String) {
        val cleanPkg = packageId.trim()
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        if (!PACKAGE_REGEX.matches(cleanPkg) || cleanPkg == context.packageName || isProtectedForForceStop(cleanPkg)) {
            emitAdbError(requestId, "Tento systémový proces je chránený a nie je možné ho ukončiť.")
            return
        }
        adbExecutor.execute {
            try {
                val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                val memBefore = ActivityManager.MemoryInfo()
                am?.getMemoryInfo(memBefore)

                val res = adbClient.runShell(
                    cleanHost,
                    cleanPort,
                    "am force-stop $cleanPkg 2>/dev/null; echo stopped",
                    connectTimeoutMs = 1800,
                    authTimeoutMs = 4000
                )
                if (!res.ok) {
                    emitAdbError(requestId, res.error.ifEmpty { "Nepodarilo sa zastaviť aplikáciu cez ADB." })
                    return@execute
                }
                try { Thread.sleep(220) } catch (_: Exception) {}
                val memAfter = ActivityManager.MemoryInfo()
                am?.getMemoryInfo(memAfter)
                val freedMb = ((memAfter.availMem - memBefore.availMem) / (1024L * 1024L)).toInt().coerceAtLeast(0)
                val label = resolveFriendlyAppName(cleanPkg)
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("message", if (freedMb > 0) "Ukončená aplikácia $label (+$freedMb MB RAM)." else "Ukončená aplikácia $label.")
                }
                emitNativeEvent("marse-adb-action", payload)
            } catch (e: Exception) {
                emitAdbError(requestId, e.localizedMessage ?: "Zastavenie aplikácie zlyhalo.")
            }
        }
    }

    @JavascriptInterface
    @Suppress("DEPRECATION")
    fun runQuickOptimize(includeDownloads: Boolean, host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        adbExecutor.execute {
            try {
                val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                val memBefore = ActivityManager.MemoryInfo()
                am?.getMemoryInfo(memBefore)
                val ramTotalMb = (memBefore.totalMem / (1024L * 1024L)).toInt().coerceAtLeast(1)
                val ramBeforeAvailMb = (memBefore.availMem / (1024L * 1024L)).toInt().coerceAtLeast(0)

                val statBefore = StatFs(Environment.getDataDirectory().path)
                val totalStorageBytes = statBefore.totalBytes.coerceAtLeast(1L)
                val freeBeforeBytes = statBefore.availableBytes.coerceAtLeast(0L)

                var freedLocalCacheBytes = clearDirectoryContents(context.cacheDir)
                context.externalCacheDir?.let { freedLocalCacheBytes += clearDirectoryContents(it) }

                var deletedDownloads = 0
                var freedDownloadBytes = 0L
                var deletedApkCount = 0
                var freedApkBytes = 0L
                var deletedJunkCount = 0
                var freedJunkBytes = 0L

                val log = ArrayList<String>()
                if (freedLocalCacheBytes > 0L) {
                    log.add("Vyčistená vlastná cache Marse OS (${formatLogBytes(freedLocalCacheBytes)})")
                }

                // 1. Direct local scan & cleanup where Android grants access
                val dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                if (includeDownloads) {
                    val dlRes = clearDownloadsSeparatingApks(dlDir)
                    deletedDownloads += dlRes.otherCount
                    freedDownloadBytes += dlRes.otherBytes
                    deletedApkCount += dlRes.apkCount
                    freedApkBytes += dlRes.apkBytes
                } else {
                    val apkRes = deleteApksInDir(dlDir)
                    deletedApkCount += apkRes.first
                    freedApkBytes += apkRes.second
                }

                val localJunkRes = cleanLocalJunkDirs()
                deletedJunkCount += localJunkRes.first
                freedJunkBytes += localJunkRes.second

                // 2. Deep ADB verification, real process discovery & force-stop, and full storage sweep
                var adbUsed = false
                val stoppedArr = JSONArray()
                var stoppedCount = 0
                var adbCacheBytes = 0L
                var remainingDownloads = 0
                var remainingApks = 0
                var remainingJunk = 0

                val psRes = adbClient.runShell(
                    cleanHost,
                    cleanPort,
                    "ps -A -o RSS,NAME 2>/dev/null || ps -o RSS,NAME 2>/dev/null",
                    connectTimeoutMs = 1800,
                    authTimeoutMs = 4000
                )

                if (psRes.ok && psRes.output.isNotBlank()) {
                    adbUsed = true
                    adbConnected = true

                    val fgRes = adbClient.runShell(
                        cleanHost,
                        cleanPort,
                        "dumpsys activity activities 2>/dev/null | grep -E 'mResumedActivity|topResumedActivity' | head -n 2",
                        connectTimeoutMs = 1200,
                        authTimeoutMs = 2500
                    )
                    val fgPkg = if (fgRes.ok) extractForegroundPackage(fgRes.output) else null

                    val candidates = scanStoppableRunningAppsFromPs(psRes.output, fgPkg)
                    val forceStopCmd = StringBuilder()
                    for (proc in candidates.take(28)) {
                        if (PACKAGE_REGEX.matches(proc.packageId) && !isProtectedForForceStop(proc.packageId)) {
                            forceStopCmd.append("am force-stop ").append(proc.packageId).append(" 2>/dev/null; ")
                        }
                    }
                    forceStopCmd.append("am kill-all 2>/dev/null; echo MARSE_PROC_DONE")

                    val stopRes = adbClient.runShell(
                        cleanHost,
                        cleanPort,
                        forceStopCmd.toString(),
                        connectTimeoutMs = 2000,
                        authTimeoutMs = 6000
                    )
                    if (stopRes.ok) {
                        for (proc in candidates.take(28)) {
                            stoppedCount++
                            stoppedArr.put(JSONObject().apply {
                                put("packageId", proc.packageId)
                                put("name", proc.name)
                                put("ramMb", proc.ramMb)
                            })
                        }
                        if (stoppedCount > 0) {
                            log.add("Ukončených $stoppedCount skutočne bežiacich aplikácií na pozadí")
                        } else {
                            log.add("Na pozadí nebežali žiadne zbytočné aplikácie")
                        }
                    }

                    val cleanScript = buildDeepCleanupScript(includeDownloads)
                    val cleanRes = adbClient.runShell(
                        cleanHost,
                        cleanPort,
                        cleanScript,
                        connectTimeoutMs = 2000,
                        authTimeoutMs = 10000
                    )
                    if (cleanRes.ok && cleanRes.output.isNotBlank()) {
                        val m = parseKeyValueMarkers(cleanRes.output)
                        val adbDlCount = (m["MARSE_DL_COUNT"] ?: 0L).toInt().coerceAtLeast(0)
                        val adbDlBytes = (m["MARSE_DL_KB"] ?: 0L).coerceAtLeast(0L) * 1024L
                        val adbApkCount = (m["MARSE_APK_COUNT"] ?: 0L).toInt().coerceAtLeast(0)
                        val adbApkBytes = (m["MARSE_APK_KB"] ?: 0L).coerceAtLeast(0L) * 1024L
                        val adbJunkCount = (m["MARSE_JUNK_COUNT"] ?: 0L).toInt().coerceAtLeast(0)
                        val adbJunkBytes = (m["MARSE_JUNK_KB"] ?: 0L).coerceAtLeast(0L) * 1024L
                        adbCacheBytes = (m["MARSE_CACHE_KB"] ?: 0L).coerceAtLeast(0L) * 1024L

                        deletedDownloads += adbDlCount
                        freedDownloadBytes += adbDlBytes
                        deletedApkCount += adbApkCount
                        freedApkBytes += adbApkBytes
                        deletedJunkCount += adbJunkCount
                        freedJunkBytes += adbJunkBytes

                        remainingDownloads = (m["MARSE_REMAIN_DL"] ?: 0L).toInt().coerceAtLeast(0)
                        remainingApks = (m["MARSE_REMAIN_APK"] ?: 0L).toInt().coerceAtLeast(0)
                        remainingJunk = (m["MARSE_REMAIN_JUNK"] ?: 0L).toInt().coerceAtLeast(0)

                        log.add("Systémová cache všetkých aplikácií orezaná (ADB trim-caches)")
                        if (adbCacheBytes > 0L) {
                            log.add("Vyčistená cache aplikácií v úložisku (${formatLogBytes(adbCacheBytes)})")
                        }
                        if (includeDownloads) {
                            log.add(
                                if (remainingDownloads == 0) {
                                    "Priečinok Download overený — zostáva 0 súborov"
                                } else {
                                    "Priečinok Download vyčistený (zostáva $remainingDownloads položiek)"
                                }
                            )
                        }
                        if (deletedApkCount > 0) {
                            log.add("Odstránené staré APK inštalátory ($deletedApkCount ks · ${formatLogBytes(freedApkBytes)})")
                        }
                        if (deletedJunkCount > 0) {
                            log.add("Vyčistené miniatúry a odpad ($deletedJunkCount ks · ${formatLogBytes(freedJunkBytes)})")
                        }
                    }
                } else {
                    if (am != null) {
                        val running = try { am.runningAppProcesses ?: emptyList() } catch (e: Exception) { emptyList() }
                        val seen = HashSet<String>()
                        for (proc in running) {
                            val pkgs = proc.pkgList ?: continue
                            for (pkg in pkgs) {
                                if (pkg.isNullOrBlank() || pkg == context.packageName || isProtectedForForceStop(pkg) || !seen.add(pkg)) continue
                                try {
                                    am.killBackgroundProcesses(pkg)
                                    val label = resolveFriendlyAppName(pkg)
                                    stoppedCount++
                                    stoppedArr.put(JSONObject().apply {
                                        put("packageId", pkg)
                                        put("name", label)
                                        put("ramMb", 0)
                                    })
                                } catch (_: Exception) {}
                            }
                        }
                    }
                    log.add("Základný režim bez ADB: pripojte lokálne ADB v sekcii Údržba pre úplné force-stop a cache všetkých aplikácií")
                    if (includeDownloads && deletedDownloads > 0) {
                        log.add("Vymazaných $deletedDownloads súborov z prístupnej časti Download")
                    }
                    val dlRemain = scanFolderMetrics(dlDir)
                    remainingDownloads = if (includeDownloads) dlRemain.first else 0
                    val junkRemain = scanJunkAndApkMetrics()
                    remainingApks = junkRemain.apkCount
                    remainingJunk = junkRemain.junkCount
                }

                Runtime.getRuntime().gc()
                try { Thread.sleep(320) } catch (_: Exception) {}

                val memAfter = ActivityManager.MemoryInfo()
                am?.getMemoryInfo(memAfter)
                val ramAfterAvailMb = (memAfter.availMem / (1024L * 1024L)).toInt().coerceAtLeast(0)
                val freedRamMb = (ramAfterAvailMb - ramBeforeAvailMb).coerceAtLeast(0)

                val statAfter = StatFs(Environment.getDataDirectory().path)
                val storageAfterFreeBytes = statAfter.availableBytes.coerceAtLeast(0L)
                val storageDelta = (storageAfterFreeBytes - freeBeforeBytes).coerceAtLeast(0L)

                val accountedCacheBytes = freedLocalCacheBytes + adbCacheBytes
                val accountedTotal = accountedCacheBytes + freedDownloadBytes + freedApkBytes + freedJunkBytes
                val totalFreedBytes = maxOf(accountedTotal, storageDelta)
                val inferredCacheBytes = maxOf(accountedCacheBytes, (totalFreedBytes - freedDownloadBytes - freedApkBytes - freedJunkBytes).coerceAtLeast(0L))

                val logArr = JSONArray()
                for (line in log) logArr.put(line)

                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("adbUsed", adbUsed)
                    put("ramTotalMb", ramTotalMb)
                    put("ramBeforeAvailMb", ramBeforeAvailMb)
                    put("ramAfterAvailMb", ramAfterAvailMb)
                    put("freedRamMb", freedRamMb)
                    put("storageTotalBytes", totalStorageBytes)
                    put("storageBeforeFreeBytes", freeBeforeBytes)
                    put("storageAfterFreeBytes", storageAfterFreeBytes)
                    put("freedBytes", totalFreedBytes)
                    put("freedCacheBytes", inferredCacheBytes)
                    put("deletedDownloads", deletedDownloads)
                    put("freedDownloadBytes", freedDownloadBytes)
                    put("deletedApkCount", deletedApkCount)
                    put("freedApkBytes", freedApkBytes)
                    put("deletedJunkCount", deletedJunkCount)
                    put("freedJunkBytes", freedJunkBytes)
                    put("killedBgCount", stoppedCount)
                    put("stoppedApps", stoppedArr)
                    put("remainingDownloadCount", remainingDownloads)
                    put("remainingApkCount", remainingApks)
                    put("remainingJunkCount", remainingJunk)
                    put("verificationLog", logArr)
                    put("summary", if (adbUsed) {
                        "Hĺbková ADB optimalizácia dokončená a overená."
                    } else {
                        "Základné čistenie dokončené. Pre úplné force-stop procesov a cache všetkých aplikácií pripojte lokálne ADB."
                    })
                }
                emitNativeEvent("marse-optimize-result", payload)
            } catch (e: Exception) {
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", false)
                    put("error", e.localizedMessage ?: "Optimalizácia zlyhala.")
                }
                emitNativeEvent("marse-optimize-result", payload)
            }
        }
    }

    @JavascriptInterface
    @Suppress("DEPRECATION")
    fun cleanDownloadsOnly(host: String, port: Int, requestId: String) {
        adbExecutor.execute {
            try {
                val dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                val beforeScan = scanFolderMetrics(dlDir)
                val direct = clearDirectoryWithCount(dlDir)

                var adbCleaned = false
                if (direct.first < beforeScan.first || beforeScan.first == 0) {
                    val res = adbClient.runShell(
                        host,
                        port,
                        "rm -rf /sdcard/Download/* /sdcard/Downloads/* 2>/dev/null; echo cleaned",
                        connectTimeoutMs = 2000,
                        authTimeoutMs = 5000
                    )
                    if (res.ok) adbCleaned = true
                }

                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("message", when {
                        adbCleaned -> "Priečinok Download bol kompletne vyčistený cez lokálne ADB."
                        direct.first > 0 -> "Vymazaných ${direct.first} súborov z priečinka Download."
                        beforeScan.first == 0 -> "Priečinok Download je už čistý (neobsahuje žiadne prístupné súbory)."
                        else -> "Android obmedzil priamy prístup k Download. Pripojte lokálne ADB pre úplné vymazanie."
                    })
                }
                emitNativeEvent("marse-adb-action", payload)
            } catch (e: Exception) {
                emitAdbError(requestId, e.localizedMessage ?: "Nepodarilo sa vyčistiť priečinok Download.")
            }
        }
    }

    @JavascriptInterface
    fun connectLocalAdb(host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        saveAdbEndpoint(cleanHost, cleanPort)
        adbExecutor.execute {
            val res = adbClient.testConnection(cleanHost, cleanPort)
            adbConnected = res.ok
            emitAdbStatusEvent(res.ok, cleanHost, cleanPort)
            val payload = JSONObject().apply {
                put("requestId", requestId)
                put("ok", res.ok)
                put("message", if (res.ok) res.output else res.error)
                put("error", if (res.ok) "" else res.error)
            }
            emitNativeEvent("marse-adb-action", payload)
        }
    }

    @JavascriptInterface
    fun ensureLocalAdbConnected(host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)
        saveAdbEndpoint(cleanHost, cleanPort)
        adbExecutor.execute {
            val res = adbClient.runShell(
                cleanHost,
                cleanPort,
                "echo marse_adb_ok",
                connectTimeoutMs = 1800,
                authTimeoutMs = 4000
            )
            val ok = res.ok && res.output.contains("marse_adb_ok")
            adbConnected = ok
            emitAdbStatusEvent(ok, cleanHost, cleanPort)
            val payload = JSONObject().apply {
                put("requestId", requestId)
                put("ok", ok)
                put("message", if (ok) "Lokálne ADB je automaticky pripojené ($cleanHost:$cleanPort)." else res.error)
                put("error", if (ok) "" else res.error)
            }
            emitNativeEvent("marse-adb-action", payload)
        }
    }

    @JavascriptInterface
    fun forceDefaultLauncherViaAdb(disableStockLauncher: Boolean, host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)

        adbExecutor.execute {
            val pkg = context.packageName
            val selfComponent = "$pkg/${MainActivity::class.java.name}"
            val serviceComponent = "$pkg/${MarseHomeAccessibilityService::class.java.name}"
            val stockLaunchers = detectInstalledStockLaunchers().filter { PACKAGE_REGEX.matches(it) }
            val hasSetupWraith = isPackageInstalled(GOOGLE_TV_SETUP_WRAITH)
            val switchTargets = buildList {
                addAll(stockLaunchers)
                if (hasSetupWraith) add(GOOGLE_TV_SETUP_WRAITH)
            }

            val cmd = StringBuilder()
            // Always prepare Marse OS itself + background exemptions + Accessibility backup
            cmd.append("pm enable --user 0 ").append(pkg).append(" 2>/dev/null; ")
            cmd.append("pm grant ").append(pkg).append(" android.permission.WRITE_SECURE_SETTINGS 2>/dev/null; ")
            cmd.append("appops set ").append(pkg).append(" SYSTEM_ALERT_WINDOW allow 2>/dev/null; ")
            cmd.append("cmd appops set ").append(pkg).append(" SYSTEM_ALERT_WINDOW allow 2>/dev/null; ")
            cmd.append("cmd appops set ").append(pkg).append(" RUN_ANY_IN_BACKGROUND allow 2>/dev/null; ")
            cmd.append("cmd appops set ").append(pkg).append(" RUN_IN_BACKGROUND allow 2>/dev/null; ")
            cmd.append("cmd activity set-standby-bucket ").append(pkg).append(" active 2>/dev/null; ")
            cmd.append("dumpsys deviceidle whitelist +").append(pkg).append(" 2>/dev/null; ")
            cmd.append("CUR=$(settings get secure enabled_accessibility_services); ")
            cmd.append("SVC=\"").append(serviceComponent).append("\"; ")
            cmd.append("case \":\$CUR:\" in ")
            cmd.append("*\":\$SVC:\"*) ;; ")
            cmd.append("\":null:\"|\"::\"|\"\") settings put secure enabled_accessibility_services \"\$SVC\" ;; ")
            cmd.append("*) settings put secure enabled_accessibility_services \"\$CUR:\$SVC\" ;; ")
            cmd.append("esac; ")
            cmd.append("settings put secure accessibility_enabled 1; ")

            if (disableStockLauncher && switchTargets.isNotEmpty()) {
                // TRUE LAUNCHER SWITCH MODE (mirrors Launcher Switch / Launcher Manager / FLauncher):
                // 1. Set Marse OS as HOME activity BEFORE touching any stock package.
                // 2. Verify Marse OS appears as a valid HOME candidate.
                // 3. Disable BOTH stock TV launchers (launcherx) AND setupwraith together so
                //    setupwraith's RecoveryActivity cannot hijack HOME and cause a black screen.
                // 4. Re-set HOME and verify resolve-activity points to Marse OS.
                // 5. ATOMIC ROLLBACK: if resolve-activity does NOT point to Marse OS,
                //    immediately re-enable every disabled package inside this exact shell call.
                cmd.append("cmd role set-bypassing-role-qualification true 2>/dev/null; ")
                cmd.append("cmd role add-role-holder --user 0 android.app.role.HOME ").append(pkg).append(" 0 2>/dev/null; ")
                cmd.append("cmd role add-role-holder --user 0 android.app.role.HOME ").append(pkg).append(" 2>/dev/null; ")
                cmd.append("cmd package set-home-activity --user 0 ").append(selfComponent).append(" 2>/dev/null; ")
                cmd.append("cmd package set-home-activity ").append(pkg).append("/.MainActivity 2>/dev/null; ")
                cmd.append("HAS_HOME=$(cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | grep \"").append(pkg).append("\" | head -n 1); ")
                cmd.append("if [ -z \"\$HAS_HOME\" ]; then HAS_HOME=$(pm query-activities -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | grep \"").append(pkg).append("\" | head -n 1); fi; ")
                cmd.append("if [ -z \"\$HAS_HOME\" ]; then echo \"MARSE_SWITCH_ABORT_NO_HOME\"; else ")
                for (target in switchTargets) {
                    cmd.append("pm disable-user --user 0 ").append(target).append(" 2>/dev/null; ")
                }
                cmd.append("cmd package set-home-activity --user 0 ").append(selfComponent).append(" 2>/dev/null; ")
                cmd.append("cmd package set-home-activity ").append(pkg).append("/.MainActivity 2>/dev/null; ")
                cmd.append("cmd role add-role-holder --user 0 android.app.role.HOME ").append(pkg).append(" 0 2>/dev/null; ")
                cmd.append("sleep 1; ")
                cmd.append("RESOLVED=$(cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tail -n 1); ")
                cmd.append("case \"\$RESOLVED\" in ")
                cmd.append("*\"").append(pkg).append("\"*) echo \"MARSE_SWITCH_OK:\$RESOLVED\" ;; ")
                cmd.append("*) ")
                for (target in switchTargets) {
                    cmd.append("pm enable --user 0 ").append(target).append(" 2>/dev/null; ")
                    cmd.append("pm enable ").append(target).append(" 2>/dev/null; ")
                }
                cmd.append("echo \"MARSE_SWITCH_ROLLBACK:\$RESOLVED\" ;; ")
                cmd.append("esac; fi; ")
            } else {
                // Safe non-destructive mode: ensure all stock launchers + setupwraith remain enabled
                for (target in switchTargets) {
                    cmd.append("pm enable --user 0 ").append(target).append(" 2>/dev/null; ")
                    cmd.append("pm enable ").append(target).append(" 2>/dev/null; ")
                }
                cmd.append("cmd role set-bypassing-role-qualification true 2>/dev/null; ")
                cmd.append("cmd role add-role-holder --user 0 android.app.role.HOME ").append(pkg).append(" 0 2>/dev/null; ")
                cmd.append("cmd role add-role-holder --user 0 android.app.role.HOME ").append(pkg).append(" 2>/dev/null; ")
                cmd.append("cmd package set-home-activity --user 0 ").append(selfComponent).append(" 2>/dev/null; ")
                cmd.append("RESOLVED=$(cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME 2>/dev/null | tail -n 1); ")
                cmd.append("echo \"MARSE_SAFE_OK:\$RESOLVED\"; ")
            }
            cmd.append("echo \"ACC_STATE=$(settings get secure enabled_accessibility_services)\"")

            val res = adbClient.runShell(cleanHost, cleanPort, cmd.toString())
            if (!res.ok) {
                emitDefaultLauncherAdbResult(
                    requestId = requestId,
                    ok = false,
                    isDefaultHome = resolveCurrentHomePackage() == pkg,
                    stockDisabled = detectInstalledStockLaunchers().none { isPackageEnabled(it) },
                    needsStockDisable = false,
                    currentHomePackage = resolveCurrentHomePackage(),
                    message = res.error
                )
                return@execute
            }

            // Persist user preferences in both Device Protected Storage (Direct Boot) and CE storage
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED,
                true
            )
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
                true
            )
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_WAKE_AUTO_START_ENABLED,
                true
            )

            try {
                Thread.sleep(450L)
            } catch (e: InterruptedException) {
                // Ignore
            }

            ensureSelfAccessibilityEnabledIfPermitted()
            warmInstalledAppsCache()
            notifyLauncherStatusChanged()
            adbConnected = true
            emitAdbStatusEvent(true, cleanHost, cleanPort)

            val resolvedHome = resolveCurrentHomePackage()
            val out = res.output
            val switchedOk = out.contains("MARSE_SWITCH_OK:")
            val rolledBack = out.contains("MARSE_SWITCH_ROLLBACK:")
            val abortedNoHome = out.contains("MARSE_SWITCH_ABORT_NO_HOME")
            val anyStockStillEnabled = detectInstalledStockLaunchers().any { isPackageEnabled(it) }
            val setupDisabled = !hasSetupWraith || !isPackageEnabled(GOOGLE_TV_SETUP_WRAITH)

            if (disableStockLauncher && switchedOk) {
                emitDefaultLauncherAdbResult(
                    requestId = requestId,
                    ok = true,
                    isDefaultHome = true,
                    stockDisabled = !anyStockStillEnabled,
                    needsStockDisable = false,
                    currentHomePackage = resolvedHome.ifEmpty { pkg },
                    message = if (setupDisabled) {
                        "Launcher Switch hotový! Marse OS je teraz natívny predvolený launcher (Google TV aj setupwraith vypnuté, bez rizika návratu). Po reštarte sa otvorí priamo Marse OS."
                    } else {
                        "Launcher Switch prepnutý na Marse OS! Ak by sa po reštarte otvoril Google TV, použite bezpečné obnovenie."
                    }
                )
                return@execute
            }

            if (disableStockLauncher && (rolledBack || abortedNoHome)) {
                emitDefaultLauncherAdbResult(
                    requestId = requestId,
                    ok = false,
                    isDefaultHome = resolvedHome == pkg,
                    stockDisabled = false,
                    needsStockDisable = false,
                    currentHomePackage = resolvedHome,
                    message = if (abortedNoHome) {
                        "Bezpečnostná ochrana zrušila prepnutie: Android TV nerozpoznal Marse OS ako HOME aktivitu. Google TV zostal zapnutý (žiadna čierna obrazovka)."
                    } else {
                        "Bezpečnostný rollback obnovil Google TV: po vypnutí balíkov systém neukazoval na Marse OS. Nainštalujte najnovšiu verziu APK (s podporou LEANBACK_HOME a Direct Boot) a skúste znova."
                    }
                )
                return@execute
            }

            val accessibilityOn = isHomeAccessibilityServiceEnabled()
            val overlayOn = isOverlayPermissionAllowed()
            val batteryOk = isBatteryOptimizationExempt()
            val accConfirmedInOutput = out.contains(MarseHomeAccessibilityService::class.java.name)
            val statusSummary = buildString {
                append("Bezpečný režim aktívny — Google TV zostal zapnutý. ")
                if (accessibilityOn || accConfirmedInOutput) {
                    append("Prístupnosť a tlačidlo Domov sú potvrdené. ")
                } else {
                    append("Prístupnosť treba povoliť ručne. ")
                }
                if (!overlayOn) {
                    append("Povoľte ešte „Zobraziť nad inými aplikáciami“. ")
                } else if (!batteryOk) {
                    append("Odporúčame výnimku z úspory batérie. ")
                }
                if (resolvedHome != pkg && anyStockStillEnabled) {
                    append("Ak televízor po reštarte stále otvorí Google TV, použite tlačidlo „Prepnúť cez Launcher Switch“.")
                }
            }
            emitDefaultLauncherAdbResult(
                requestId = requestId,
                ok = true,
                isDefaultHome = resolvedHome == pkg,
                stockDisabled = !anyStockStillEnabled,
                needsStockDisable = resolvedHome != pkg && anyStockStillEnabled,
                currentHomePackage = resolvedHome,
                message = statusSummary
            )
        }
    }

    @JavascriptInterface
    fun restoreStockLauncherViaAdb(host: String, port: Int, requestId: String) {
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)

        adbExecutor.execute {
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_HOME_OVERRIDE_ENABLED,
                false
            )
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_BOOT_AUTO_START_ENABLED,
                false
            )
            MarseHomeAccessibilityService.setBooleanPrefDual(
                context,
                MarseHomeAccessibilityService.KEY_WAKE_AUTO_START_ENABLED,
                false
            )

            val pkg = context.packageName
            val serviceComponent = "$pkg/${MarseHomeAccessibilityService::class.java.name}"
            val cmd = StringBuilder()
            val targets = buildList {
                addAll(detectInstalledStockLaunchers().filter { PACKAGE_REGEX.matches(it) })
                if (isPackageInstalled(GOOGLE_TV_SETUP_WRAITH)) {
                    add(GOOGLE_TV_SETUP_WRAITH)
                }
            }
            for (stock in targets) {
                cmd.append("pm enable --user 0 ").append(stock).append(" 2>/dev/null; ")
                cmd.append("pm enable ").append(stock).append(" 2>/dev/null; ")
            }
            // Remove only Marse OS from enabled_accessibility_services (pure POSIX sh loop, works on every Android TV toybox)
            cmd.append("CUR=$(settings get secure enabled_accessibility_services); ")
            cmd.append("SVC=\"").append(serviceComponent).append("\"; ")
            cmd.append("OLD_IFS=\"\$IFS\"; IFS=':'; NEW=''; ")
            cmd.append("for s in \$CUR; do ")
            cmd.append("if [ -n \"\$s\" ] && [ \"\$s\" != 'null' ] && [ \"\$s\" != \"\$SVC\" ]; then ")
            cmd.append("if [ -z \"\$NEW\" ]; then NEW=\"\$s\"; else NEW=\"\$NEW:\$s\"; fi; ")
            cmd.append("fi; done; IFS=\"\$OLD_IFS\"; ")
            cmd.append("if [ -z \"\$NEW\" ]; then settings delete secure enabled_accessibility_services 2>/dev/null; ")
            cmd.append("else settings put secure enabled_accessibility_services \"\$NEW\"; fi; ")
            cmd.append("echo restored")

            val res = adbClient.runShell(cleanHost, cleanPort, cmd.toString())
            if (res.ok) {
                try {
                    Thread.sleep(350L)
                } catch (e: InterruptedException) {
                    // Ignore
                }
                warmInstalledAppsCache()
                notifyLauncherStatusChanged()
                val resolved = resolveCurrentHomePackage()
                emitDefaultLauncherAdbResult(
                    requestId = requestId,
                    ok = true,
                    isDefaultHome = resolved == pkg,
                    stockDisabled = false,
                    needsStockDisable = false,
                    currentHomePackage = resolved,
                    message = "Pôvodný Google TV launcher aj setupwraith sú znova zapnuté a presmerovanie Marse OS bolo vypnuté."
                )
            } else {
                notifyLauncherStatusChanged()
                emitDefaultLauncherAdbResult(
                    requestId = requestId,
                    ok = false,
                    isDefaultHome = resolveCurrentHomePackage() == pkg,
                    stockDisabled = false,
                    needsStockDisable = false,
                    currentHomePackage = resolveCurrentHomePackage(),
                    message = res.error
                )
            }
        }
    }

    private fun canResolveSelfAsHome(): Boolean {
        return try {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val matches = context.packageManager.queryIntentActivities(intent, PackageManager.MATCH_ALL)
            matches.any { it.activityInfo?.packageName == context.packageName }
        } catch (e: Exception) {
            false
        }
    }

    private fun canResolveSystemSettings(): Boolean {
        return try {
            val intent = Intent(Settings.ACTION_SETTINGS)
            context.packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY) != null
        } catch (e: Exception) {
            false
        }
    }

    private fun notifyLauncherStatusChanged() {
        activity.runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('marse-launcher-status-changed'));",
                null
            )
        }
    }

    private fun emitDefaultLauncherAdbResult(
        requestId: String,
        ok: Boolean,
        isDefaultHome: Boolean,
        stockDisabled: Boolean,
        needsStockDisable: Boolean,
        currentHomePackage: String,
        message: String
    ) {
        val payload = JSONObject().apply {
            put("requestId", requestId)
            put("ok", ok)
            put("isDefaultHome", isDefaultHome)
            put("stockDisabled", stockDisabled)
            put("needsStockDisable", needsStockDisable)
            put("currentHomePackage", currentHomePackage)
            put("message", message)
            put("error", if (ok) "" else message)
        }
        emitNativeEvent("marse-default-launcher-adb", payload)
    }

    @JavascriptInterface
    fun setStockLauncherDisabled(disable: Boolean, host: String, port: Int, requestId: String) {
        if (disable) {
            emitAdbError(
                requestId,
                "Vypínanie Google TV launchera je zablokované pre ochranu TV pred čiernou obrazovkou po reštarte. Použite bezpečný auto-štart a Home override v sekcii Vzhľad."
            )
            return
        }
        adbExecutor.execute {
            val targets = buildList {
                addAll(detectInstalledStockLaunchers().filter { pkg ->
                    PACKAGE_REGEX.matches(pkg) && pkg != context.packageName && !isProtectedCorePackage(pkg)
                })
                if (isPackageInstalled(GOOGLE_TV_SETUP_WRAITH)) {
                    add(GOOGLE_TV_SETUP_WRAITH)
                }
            }
            if (targets.isEmpty()) {
                emitAdbError(requestId, "V tomto zariadení sa nenašiel žiadny pôvodný TV launcher na zapnutie.")
                return@execute
            }

            val cmdBuilder = StringBuilder()
            for (pkg in targets) {
                cmdBuilder.append("pm enable --user 0 ").append(pkg).append(" 2>/dev/null; ")
                cmdBuilder.append("pm enable ").append(pkg).append(" 2>/dev/null; ")
            }
            cmdBuilder.append("echo done")

            val res = adbClient.runShell(host, port, cmdBuilder.toString())
            if (res.ok) {
                warmInstalledAppsCache()
                notifyLauncherStatusChanged()
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("message", "Pôvodný Google TV launcher aj setupwraith boli bezpečne zapnuté.")
                }
                emitNativeEvent("marse-adb-action", payload)
            } else {
                emitAdbError(requestId, res.error)
            }
        }
    }

    @JavascriptInterface
    fun setTvAnimationsFast(fast: Boolean, host: String, port: Int, requestId: String) {
        adbExecutor.execute {
            val scale = if (fast) "0.5" else "1.0"
            val cmd = "settings put global window_animation_scale $scale; " +
                "settings put global transition_animation_scale $scale; " +
                "settings put global animator_duration_scale $scale; echo ok"
            val res = adbClient.runShell(host, port, cmd)
            if (res.ok) {
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("message", if (fast) {
                        "Systémové animácie TV boli zrýchlené na 0,5× pre okamžité reakcie."
                    } else {
                        "Systémové animácie TV boli vrátené na štandardnú rýchlosť (1,0×)."
                    })
                }
                emitNativeEvent("marse-adb-action", payload)
            } else {
                emitAdbError(requestId, res.error)
            }
        }
    }

    @JavascriptInterface
    fun setPackageEnabledViaAdb(packageId: String, enabled: Boolean, host: String, port: Int, requestId: String) {
        val cleanPkg = packageId.trim()
        if (!PACKAGE_REGEX.matches(cleanPkg) || cleanPkg == context.packageName || isProtectedCorePackage(cleanPkg)) {
            emitAdbError(requestId, "Tento kritický systémový balík nie je možné zakázať z bezpečnostných dôvodov.")
            return
        }
        if (!enabled && (STOCK_TV_LAUNCHERS.contains(cleanPkg) || cleanPkg == GOOGLE_TV_SETUP_WRAITH)) {
            emitAdbError(requestId, "Google TV launcher ani setupwraith sa nesmú vypínať jednotlivo (riziko čiernej obrazovky). Použite bezpečný Launcher Switch s rollbackom v sekcii Vzhľad.")
            return
        }

        adbExecutor.execute {
            val cmd = if (enabled) {
                "pm enable $cleanPkg"
            } else {
                "pm disable-user --user 0 $cleanPkg"
            }
            val res = adbClient.runShell(host, port, cmd)
            if (res.ok) {
                warmInstalledAppsCache()
                val payload = JSONObject().apply {
                    put("requestId", requestId)
                    put("ok", true)
                    put("message", if (enabled) {
                        "Aplikácia bola znova zapnutá."
                    } else {
                        "Aplikácia bola zakázaná a už nespotrebováva pamäť TV."
                    })
                }
                emitNativeEvent("marse-adb-action", payload)
            } else {
                emitAdbError(requestId, res.error)
            }
        }
    }

    /**
     * Schedules a real background Android TV Sleep Timer that continues ticking even when
     * the user opens Netflix, YouTube, Magio TV, or Kodi. When it expires, puts the TV
     * into instant Quick-Start Standby (like pressing Power on the remote — NEVER cold boot).
     */
    @JavascriptInterface
    fun scheduleTvSleepTimer(delaySeconds: Int, action: String, host: String, port: Int): Boolean {
        val safeDelay = delaySeconds.coerceIn(1, 12 * 3600)
        val cleanAction = when (action.trim()) {
            "fadeSleep" -> "fadeSleep"
            "screenOff" -> "screenOff"
            else -> "sleep"
        }
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)

        synchronized(this) {
            sleepFuture?.cancel(false)
            sleepScheduledAction = cleanAction
            sleepTargetElapsedMs = SystemClock.elapsedRealtime() + safeDelay * 1000L
            sleepFuture = sleepScheduler.schedule({
                sleepTargetElapsedMs = 0L
                val result = performHardwareStandby(cleanAction, cleanHost, cleanPort)
                val payload = JSONObject().apply {
                    put("requestId", "scheduled-timer")
                    put("action", cleanAction)
                    put("ok", result.first)
                    put("usedHardwareStandby", result.first && cleanAction != "screenOff")
                    put("message", result.second)
                }
                emitNativeEvent("marse-sleep-result", payload)
            }, safeDelay.toLong(), TimeUnit.SECONDS)
        }
        return true
    }

    @JavascriptInterface
    fun cancelTvSleepTimer(): Boolean {
        synchronized(this) {
            sleepFuture?.cancel(false)
            sleepFuture = null
            sleepTargetElapsedMs = 0L
        }
        return true
    }

    @JavascriptInterface
    fun getTvSleepTimerStateJson(): String {
        val obj = JSONObject()
        val future = sleepFuture
        val target = sleepTargetElapsedMs
        val now = SystemClock.elapsedRealtime()
        val active = future != null && !future.isDone && !future.isCancelled && target > now
        val remainingSec = if (active) ((target - now + 500L) / 1000L).toInt().coerceAtLeast(1) else 0
        obj.put("running", active)
        obj.put("remainingSec", remainingSec)
        obj.put("action", sleepScheduledAction)
        return obj.toString()
    }

    /**
     * Immediately triggers Quick-Start TV Standby (or gentle fade + standby) on demand.
     * Uses KEYCODE_SLEEP (223) -> KEYCODE_POWER (26) fallback via Local ADB, then
     * AccessibilityService GLOBAL_ACTION_LOCK_SCREEN, so the TV sleeps cleanly without cold-booting.
     */
    @JavascriptInterface
    fun sleepTvNow(action: String, host: String, port: Int, requestId: String) {
        val cleanAction = when (action.trim()) {
            "fadeSleep" -> "fadeSleep"
            "screenOff" -> "screenOff"
            else -> "sleep"
        }
        val cleanHost = host.trim().ifEmpty { "127.0.0.1" }
        val cleanPort = port.coerceIn(1, 65535)

        cancelTvSleepTimer()

        adbExecutor.execute {
            val result = performHardwareStandby(cleanAction, cleanHost, cleanPort)
            val payload = JSONObject().apply {
                put("requestId", requestId)
                put("action", cleanAction)
                put("ok", result.first)
                put("usedHardwareStandby", result.first && cleanAction != "screenOff")
                put("message", result.second)
            }
            emitNativeEvent("marse-sleep-result", payload)
        }
    }

    private fun performHardwareStandby(action: String, host: String, port: Int): Pair<Boolean, String> {
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

        // Gentle volume fade for "Stíšiť a uspať"
        if (action == "fadeSleep" && audio != null) {
            try {
                val startVol = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
                if (startVol > 0) {
                    val steps = 4
                    for (step in 1..steps) {
                        val nextVol = ((startVol * (steps - step)) / steps).coerceAtLeast(0)
                        audio.setStreamVolume(AudioManager.STREAM_MUSIC, nextVol, 0)
                        Thread.sleep(240L)
                    }
                }
            } catch (e: Exception) {
                // Continue into standby even if volume adjustment is restricted
            }
        }

        // Pause active media playback (Netflix / YouTube / Kodi / Spotify) before standby
        if (action != "screenOff" && audio != null) {
            try {
                val now = SystemClock.uptimeMillis()
                audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PAUSE, 0))
                audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PAUSE, 0))
            } catch (e: Exception) {
                // Ignore if device restricts media key dispatch
            }
        }

        // "Len zhasnúť obrazovku" intentionally keeps hardware alive for background audio + OLED blackout
        if (action == "screenOff") {
            return Pair(true, "Obrazovka bola zhasnutá (zvuk a systém zostávajú aktívne).")
        }

        // Tier 1: Local ADB Quick-Start Standby (KEYCODE_SLEEP 223, never cold shutdown/reboot!)
        try {
            val sleepShell =
                "input keyevent 127; input keyevent 223; sleep 0.6; dumpsys power | grep -E 'mWakefulness=|Display Power: state='"
            val res = adbClient.runShell(
                host,
                port,
                sleepShell,
                connectTimeoutMs = 2200,
                authTimeoutMs = 4500
            )
            if (res.ok) {
                val out = res.output
                val stillAwake = out.contains("mWakefulness=Awake") &&
                    !out.contains("Asleep") &&
                    !out.contains("Dozing") &&
                    !out.contains("state=OFF")
                if (stillAwake) {
                    // Some TCL / Google TV builds sleep only on single remote Power keycode (26 -> Quick-Start Standby)
                    adbClient.runShell(
                        host,
                        port,
                        "input keyevent 26",
                        connectTimeoutMs = 2000,
                        authTimeoutMs = 4000
                    )
                }
                return Pair(true, "Televízor bol uspaný do rýchleho pohotovostného režimu cez lokálne ADB.")
            }
        } catch (e: Exception) {
            // Fall through to Accessibility Service standby
        }

        // Tier 2: Accessibility Service instant screen lock / standby (zero-ADB fallback on Android 9+)
        if (MarseHomeAccessibilityService.sleepScreenNow()) {
            return Pair(true, "Televízor bol uspaný do pohotovostného režimu cez službu prístupnosti.")
        }

        // Tier 3: Graceful fallback (OLED blackout overlay + hint to connect ADB)
        return Pair(
            false,
            "Na reálne uspanie televízora pripojte lokálne ADB v sekcii Údržba alebo zapnite službu prístupnosti Marse OS. Obrazovka bola zatiaľ zhasnutá."
        )
    }

    private fun emitAdbError(requestId: String, error: String) {
        val payload = JSONObject().apply {
            put("requestId", requestId)
            put("ok", false)
            put("error", error)
            put("message", error)
        }
        emitNativeEvent("marse-adb-action", payload)
    }

    private fun emitNativeEvent(eventName: String, payload: JSONObject) {
        val serialized = payload.toString()
        activity.runOnUiThread {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('$eventName', { detail: $serialized }));",
                null
            )
        }
    }

    private fun detectInstalledStockLaunchers(): List<String> {
        val found = ArrayList<String>()
        for (pkg in STOCK_TV_LAUNCHERS) {
            if (isPackageInstalled(pkg)) {
                found.add(pkg)
            }
        }
        return found
    }

    private fun isPackageInstalled(pkg: String): Boolean {
        return try {
            context.packageManager.getPackageInfo(pkg, PackageManager.MATCH_DISABLED_COMPONENTS)
            true
        } catch (e: Exception) {
            false
        }
    }

    private fun isPackageEnabled(pkg: String): Boolean {
        return try {
            val state = context.packageManager.getApplicationEnabledSetting(pkg)
            if (state == PackageManager.COMPONENT_ENABLED_STATE_DISABLED ||
                state == PackageManager.COMPONENT_ENABLED_STATE_DISABLED_USER ||
                state == PackageManager.COMPONENT_ENABLED_STATE_DISABLED_UNTIL_USED
            ) {
                return false
            }
            val info = context.packageManager.getApplicationInfo(
                pkg,
                PackageManager.MATCH_DISABLED_COMPONENTS
            )
            info.enabled
        } catch (e: Exception) {
            false
        }
    }

    private fun scanFolderMetrics(dir: File?): Pair<Int, Long> {
        if (dir == null || !dir.exists() || !dir.isDirectory) return Pair(0, 0L)
        var count = 0
        var total = 0L
        val files = dir.listFiles() ?: return Pair(0, 0L)
        for (f in files) {
            if (f.isDirectory) {
                val sub = scanFolderMetrics(f)
                count += sub.first
                total += sub.second
            } else {
                count++
                total += f.length()
            }
        }
        return Pair(count, total)
    }

    private fun computeDirSize(dir: File?): Long {
        if (dir == null || !dir.exists()) return 0L
        if (dir.isFile) return dir.length()
        var total = 0L
        val children = dir.listFiles() ?: return 0L
        for (child in children) {
            total += computeDirSize(child)
        }
        return total
    }

    private fun clearDirectoryContents(dir: File?): Long {
        return clearDirectoryWithCount(dir).second
    }

    private fun clearDirectoryWithCount(dir: File?): Pair<Int, Long> {
        if (dir == null || !dir.exists() || !dir.isDirectory) return Pair(0, 0L)
        var deletedCount = 0
        var freedBytes = 0L
        val files = dir.listFiles() ?: return Pair(0, 0L)
        for (f in files) {
            if (f.isDirectory) {
                val sub = clearDirectoryWithCount(f)
                deletedCount += sub.first
                freedBytes += sub.second
                f.delete()
            } else {
                val len = f.length()
                if (f.delete()) {
                    deletedCount++
                    freedBytes += len
                }
            }
        }
        return Pair(deletedCount, freedBytes)
    }

    private data class JunkScanResult(
        val junkCount: Int,
        val junkBytes: Long,
        val apkCount: Int,
        val apkBytes: Long
    )

    private data class DownloadCleanResult(
        val otherCount: Int,
        val otherBytes: Long,
        val apkCount: Int,
        val apkBytes: Long
    )

    private data class RunningProcessEntry(
        val packageId: String,
        val name: String,
        val ramMb: Int,
        val isSystem: Boolean,
        val isRecommendedStop: Boolean
    )

    @Suppress("DEPRECATION")
    private fun scanJunkAndApkMetrics(): JunkScanResult {
        var junkCount = 0
        var junkBytes = 0L
        var apkCount = 0
        var apkBytes = 0L

        val extRoot = Environment.getExternalStorageDirectory()
        if (extRoot != null && extRoot.exists()) {
            val thumbDirs = listOf(
                File(extRoot, ".thumbnails"),
                File(extRoot, "DCIM/.thumbnails"),
                File(extRoot, "Pictures/.thumbnails"),
                File(extRoot, "Movies/.thumbnails"),
                File(extRoot, "LOST.DIR")
            )
            for (d in thumbDirs) {
                val s = scanFolderMetrics(d)
                junkCount += s.first
                junkBytes += s.second
            }
            val dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            val apkInDl = scanApksInDir(dlDir)
            apkCount += apkInDl.first
            apkBytes += apkInDl.second

            val rootFiles = extRoot.listFiles() ?: emptyArray()
            for (f in rootFiles) {
                if (!f.isFile) continue
                val n = f.name.lowercase()
                if (n.endsWith(".apk")) {
                    apkCount++
                    apkBytes += f.length()
                } else if (n.endsWith(".tmp") || n.endsWith(".log") || n.endsWith(".bak")) {
                    junkCount++
                    junkBytes += f.length()
                }
            }
        }
        return JunkScanResult(junkCount, junkBytes, apkCount, apkBytes)
    }

    private fun scanApksInDir(dir: File?): Pair<Int, Long> {
        if (dir == null || !dir.exists() || !dir.isDirectory) return Pair(0, 0L)
        var count = 0
        var total = 0L
        val files = dir.listFiles() ?: return Pair(0, 0L)
        for (f in files) {
            if (f.isDirectory) {
                val sub = scanApksInDir(f)
                count += sub.first
                total += sub.second
            } else if (f.name.lowercase().endsWith(".apk")) {
                count++
                total += f.length()
            }
        }
        return Pair(count, total)
    }

    private fun deleteApksInDir(dir: File?): Pair<Int, Long> {
        if (dir == null || !dir.exists() || !dir.isDirectory) return Pair(0, 0L)
        var count = 0
        var total = 0L
        val files = dir.listFiles() ?: return Pair(0, 0L)
        for (f in files) {
            if (f.isDirectory) {
                val sub = deleteApksInDir(f)
                count += sub.first
                total += sub.second
            } else if (f.name.lowercase().endsWith(".apk")) {
                val len = f.length()
                if (f.delete()) {
                    count++
                    total += len
                }
            }
        }
        return Pair(count, total)
    }

    private fun clearDownloadsSeparatingApks(dir: File?): DownloadCleanResult {
        if (dir == null || !dir.exists() || !dir.isDirectory) return DownloadCleanResult(0, 0L, 0, 0L)
        var otherCount = 0
        var otherBytes = 0L
        var apkCount = 0
        var apkBytes = 0L
        val files = dir.listFiles() ?: return DownloadCleanResult(0, 0L, 0, 0L)
        for (f in files) {
            if (f.isDirectory) {
                val sub = clearDownloadsSeparatingApks(f)
                otherCount += sub.otherCount
                otherBytes += sub.otherBytes
                apkCount += sub.apkCount
                apkBytes += sub.apkBytes
                f.delete()
            } else {
                val len = f.length()
                val isApk = f.name.lowercase().endsWith(".apk")
                if (f.delete()) {
                    if (isApk) {
                        apkCount++
                        apkBytes += len
                    } else {
                        otherCount++
                        otherBytes += len
                    }
                }
            }
        }
        return DownloadCleanResult(otherCount, otherBytes, apkCount, apkBytes)
    }

    @Suppress("DEPRECATION")
    private fun cleanLocalJunkDirs(): Pair<Int, Long> {
        var count = 0
        var bytes = 0L
        val extRoot = Environment.getExternalStorageDirectory() ?: return Pair(0, 0L)
        val junkDirs = listOf(
            File(extRoot, ".thumbnails"),
            File(extRoot, "DCIM/.thumbnails"),
            File(extRoot, "Pictures/.thumbnails"),
            File(extRoot, "Movies/.thumbnails"),
            File(extRoot, "LOST.DIR")
        )
        for (d in junkDirs) {
            val res = clearDirectoryWithCount(d)
            count += res.first
            bytes += res.second
        }
        val rootFiles = extRoot.listFiles() ?: emptyArray()
        for (f in rootFiles) {
            if (!f.isFile) continue
            val n = f.name.lowercase()
            if (n.endsWith(".tmp") || n.endsWith(".log") || n.endsWith(".bak")) {
                val len = f.length()
                if (f.delete()) {
                    count++
                    bytes += len
                }
            }
        }
        return Pair(count, bytes)
    }

    private fun scanStoppableRunningAppsFromPs(psOutput: String, foregroundPkg: String?): List<RunningProcessEntry> {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val ramByPkg = HashMap<String, Long>()
        for (rawLine in psOutput.lineSequence()) {
            val line = rawLine.trim()
            if (line.isEmpty() || line.startsWith("RSS") || line.startsWith("USER")) continue
            val parts = line.split(Regex("\\s+"))
            if (parts.size < 2) continue
            val rssKb = parts[0].toLongOrNull() ?: continue
            val procName = parts.last()
            val basePkg = procName.substringBefore(':')
            if (!PACKAGE_REGEX.matches(basePkg) || !basePkg.contains('.')) continue
            if (basePkg == selfPkg || basePkg == foregroundPkg || isProtectedForForceStop(basePkg)) continue
            ramByPkg[basePkg] = (ramByPkg[basePkg] ?: 0L) + rssKb
        }

        val entries = ArrayList<RunningProcessEntry>()
        for ((pkg, rssKb) in ramByPkg) {
            val appInfo = try {
                pm.getApplicationInfo(pkg, 0)
            } catch (e: Exception) {
                continue
            }
            val isSystem = (appInfo.flags and ApplicationInfo.FLAG_SYSTEM) != 0
            val isBloat = isRecommendedBloatPackage(pkg)
            val hasLaunch = pm.getLeanbackLaunchIntentForPackage(pkg) != null ||
                pm.getLaunchIntentForPackage(pkg) != null
            // Only include launchable user apps, launchable system media/store apps, or known bloatware
            if (isSystem && !hasLaunch && !isBloat) continue

            val label = try {
                pm.getApplicationLabel(appInfo)?.toString()?.trim().orEmpty().ifEmpty { pkg }
            } catch (e: Exception) {
                pkg
            }
            val ramMb = (rssKb / 1024L).toInt().coerceAtLeast(1)
            entries.add(
                RunningProcessEntry(
                    packageId = pkg,
                    name = label,
                    ramMb = ramMb,
                    isSystem = isSystem,
                    isRecommendedStop = isBloat || !isSystem || ramMb >= 80
                )
            )
        }
        entries.sortWith(compareByDescending<RunningProcessEntry> { it.ramMb }.thenBy { it.name.lowercase() })
        return entries
    }

    private fun extractForegroundPackage(dumpsysOutput: String): String? {
        val m = Regex("([a-zA-Z0-9._]+)/[a-zA-Z0-9._$]+").find(dumpsysOutput)
        val pkg = m?.groupValues?.getOrNull(1)
        return if (!pkg.isNullOrBlank() && PACKAGE_REGEX.matches(pkg)) pkg else null
    }

    private fun resolveFriendlyAppName(pkg: String): String {
        return try {
            val pm = context.packageManager
            val info = pm.getApplicationInfo(pkg, 0)
            pm.getApplicationLabel(info)?.toString()?.trim().orEmpty().ifEmpty { pkg }
        } catch (e: Exception) {
            pkg
        }
    }

    private fun isProtectedForForceStop(pkg: String): Boolean {
        if (isProtectedCorePackage(pkg)) return true
        if (STOCK_TV_LAUNCHERS.contains(pkg) || pkg == GOOGLE_TV_SETUP_WRAITH) return true
        val lower = pkg.lowercase()
        return lower.startsWith("com.android.inputmethod") ||
            lower.startsWith("com.google.android.inputmethod") ||
            lower.contains("accessibility") ||
            lower.contains("tts") ||
            lower.contains("marse") ||
            lower.contains("katniss") ||
            lower.contains("backdrop") ||
            lower.contains("systemui") ||
            lower.contains("mediaprovider") ||
            lower.contains("cast.receiver") ||
            lower.contains("tv.remote") ||
            lower.contains("bluetooth") ||
            lower.contains("sound") ||
            lower.contains("audio") ||
            lower.contains("hdmi") ||
            lower.contains("cec") ||
            lower.contains("wifi") ||
            lower.contains("network")
    }

    private fun buildDeepCleanupScript(includeDownloads: Boolean): String {
        val sb = StringBuilder()
        sb.append("CACHE_KB=$(du -sk /sdcard/Android/data/*/cache 2>/dev/null | awk '{s+=\$1} END {print s+0}'); ")
        sb.append("APK_COUNT=$(find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f -name '*.apk' -print 2>/dev/null | wc -l | tr -d ' '); ")
        sb.append("APK_KB=$(find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f -name '*.apk' -exec du -k {} + 2>/dev/null | awk '{s+=\$1} END {print s+0}'); ")
        sb.append("JUNK_COUNT=$(find /sdcard/.thumbnails /sdcard/DCIM/.thumbnails /sdcard/Pictures/.thumbnails /sdcard/Movies/.thumbnails /sdcard/LOST.DIR -type f 2>/dev/null | wc -l | tr -d ' '); ")
        sb.append("TEMP_COUNT=$(find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f \\( -name '*.tmp' -o -name '*.log' -o -name '*.bak' \\) -print 2>/dev/null | wc -l | tr -d ' '); ")
        sb.append("JUNK_TOTAL=\$((JUNK_COUNT + TEMP_COUNT)); ")
        sb.append("JUNK_KB=$(du -sk /sdcard/.thumbnails /sdcard/DCIM/.thumbnails /sdcard/Pictures/.thumbnails /sdcard/Movies/.thumbnails /sdcard/LOST.DIR 2>/dev/null | awk '{s+=\$1} END {print s+0}'); ")
        sb.append("pm trim-caches 999999999999 2>/dev/null; ")
        sb.append("rm -rf /sdcard/Android/data/*/cache/* 2>/dev/null; ")
        sb.append("rm -rf /sdcard/.thumbnails/* /sdcard/DCIM/.thumbnails/* /sdcard/Pictures/.thumbnails/* /sdcard/Movies/.thumbnails/* /sdcard/LOST.DIR/* 2>/dev/null; ")
        sb.append("find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f \\( -name '*.tmp' -o -name '*.log' -o -name '*.bak' \\) -delete 2>/dev/null; ")
        sb.append("find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f -name '*.apk' -delete 2>/dev/null; ")
        if (includeDownloads) {
            sb.append("DL_RAW_COUNT=$(find /sdcard/Download /sdcard/Downloads -type f 2>/dev/null | wc -l | tr -d ' '); ")
            sb.append("DL_KB=$(du -sk /sdcard/Download /sdcard/Downloads 2>/dev/null | awk '{s+=\$1} END {print s+0}'); ")
            sb.append("rm -rf /sdcard/Download/* /sdcard/Download/.[!.]* /sdcard/Downloads/* /sdcard/Downloads/.[!.]* 2>/dev/null; ")
            sb.append("REMAIN_DL=$(find /sdcard/Download /sdcard/Downloads -type f 2>/dev/null | wc -l | tr -d ' '); ")
        } else {
            sb.append("DL_RAW_COUNT=0; DL_KB=0; REMAIN_DL=0; ")
        }
        sb.append("REMAIN_APK=$(find /sdcard -maxdepth 3 -path '/sdcard/Android' -prune -o -type f -name '*.apk' -print 2>/dev/null | wc -l | tr -d ' '); ")
        sb.append("REMAIN_JUNK=$(find /sdcard/.thumbnails /sdcard/DCIM/.thumbnails /sdcard/Pictures/.thumbnails /sdcard/Movies/.thumbnails /sdcard/LOST.DIR -type f 2>/dev/null | wc -l | tr -d ' '); ")
        sb.append("echo MARSE_CACHE_KB=\$CACHE_KB; ")
        sb.append("echo MARSE_DL_COUNT=\$DL_RAW_COUNT; ")
        sb.append("echo MARSE_DL_KB=\$DL_KB; ")
        sb.append("echo MARSE_APK_COUNT=\$APK_COUNT; ")
        sb.append("echo MARSE_APK_KB=\$APK_KB; ")
        sb.append("echo MARSE_JUNK_COUNT=\$JUNK_TOTAL; ")
        sb.append("echo MARSE_JUNK_KB=\$JUNK_KB; ")
        sb.append("echo MARSE_REMAIN_DL=\$REMAIN_DL; ")
        sb.append("echo MARSE_REMAIN_APK=\$REMAIN_APK; ")
        sb.append("echo MARSE_REMAIN_JUNK=\$REMAIN_JUNK")
        return sb.toString()
    }

    private fun parseKeyValueMarkers(output: String): Map<String, Long> {
        val map = HashMap<String, Long>()
        for (line in output.lineSequence()) {
            val idx = line.indexOf('=')
            if (idx <= 0) continue
            val key = line.substring(0, idx).trim()
            val valStr = line.substring(idx + 1).trim().takeWhile { it.isDigit() }
            if (key.startsWith("MARSE_") && valStr.isNotEmpty()) {
                map[key] = valStr.toLongOrNull() ?: 0L
            }
        }
        return map
    }

    private fun formatLogBytes(bytes: Long): String {
        val safe = bytes.coerceAtLeast(0L)
        return when {
            safe >= 1024L * 1024L * 1024L -> String.format("%.1f GB", safe / (1024.0 * 1024.0 * 1024.0))
            safe >= 1024L * 1024L -> "${safe / (1024L * 1024L)} MB"
            safe >= 1024L -> "${safe / 1024L} KB"
            else -> "0 MB"
        }
    }

    private fun isProtectedCorePackage(pkg: String): Boolean {
        if (PROTECTED_CORE_PACKAGES.contains(pkg)) return true
        return pkg.startsWith("com.android.providers.") ||
            pkg.startsWith("com.android.bluetooth") ||
            pkg.startsWith("com.android.wifi") ||
            pkg.startsWith("com.android.networkstack") ||
            pkg.startsWith("com.google.android.gms") ||
            pkg.startsWith("com.google.android.gsf") ||
            pkg.startsWith("com.android.vending")
    }

    private fun isRecommendedBloatPackage(pkg: String): Boolean {
        if (STOCK_TV_LAUNCHERS.contains(pkg)) return false
        val lower = pkg.lowercase()
        return lower.contains("tcl.channel") ||
            lower.contains("tcl.home") ||
            lower.contains("tcl.browser") ||
            lower.contains("tcl.partner") ||
            lower.contains("tcl.live") ||
            lower.contains("tcl.tcast") ||
            lower.contains("tcl.guard") ||
            lower.contains("google.android.videos") ||
            lower.contains("google.android.music") ||
            lower.contains("play.games") ||
            lower.contains("tvrecommendations") ||
            lower.contains("android.backdrop") ||
            lower.contains("amazon.avod") ||
            lower.contains("rakuten") ||
            lower.contains("tubi") ||
            lower.contains("pluto") ||
            lower.contains("facebook") ||
            lower.contains("netflix.ninja")
    }

    private fun guessCategory(appInfo: ApplicationInfo?, pkg: String): String {
        val lower = pkg.lowercase()
        if (lower.contains("spotify") || lower.contains("music") || lower.contains("tidal") || lower.contains("radio") || lower.contains("deezer")) {
            return "hudba"
        }
        if (lower.contains("youtube") || lower.contains("netflix") || lower.contains("plex") ||
            lower.contains("kodi") || lower.contains("disney") || lower.contains("video") ||
            lower.contains("tv") || lower.contains("stremio") || lower.contains("voyo") ||
            lower.contains("jellyfin") || lower.contains("magio") || lower.contains("smarttube") ||
            lower.contains("skylink") || lower.contains("antik") || lower.contains("telly") ||
            lower.contains("hbo") || lower.contains("wbd.stream") || lower.contains("prime") ||
            lower.contains("amazon.avod") || lower.contains("canal") || lower.contains("joj") ||
            lower.contains("rtvs") || lower.contains("markiza") || lower.contains("twitch") ||
            lower.contains("vlc") || lower.contains("mxtech") || lower.contains("sledovani")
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

    @Suppress("DEPRECATION")
    private fun encodeDrawableToWebpBytes(
        drawable: Drawable?,
        width: Int = 84,
        height: Int = 84,
        quality: Int = 82
    ): ByteArray? {
        if (drawable == null) return null
        var createdBitmap: Bitmap? = null
        return try {
            val sourceBitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
                val bmp = drawable.bitmap
                if (bmp.width == width && bmp.height == height) {
                    bmp
                } else {
                    val scaled = Bitmap.createScaledBitmap(bmp, width, height, true)
                    if (scaled !== bmp) createdBitmap = scaled
                    scaled
                }
            } else {
                val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
                createdBitmap = bmp
                val canvas = Canvas(bmp)
                drawable.setBounds(0, 0, width, height)
                drawable.draw(canvas)
                bmp
            }
            val stream = ByteArrayOutputStream()
            val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                Bitmap.CompressFormat.WEBP
            }
            sourceBitmap.compress(format, quality, stream)
            stream.toByteArray()
        } catch (e: Exception) {
            null
        } finally {
            try {
                createdBitmap?.recycle()
            } catch (_: Exception) {
                // Ignore recycle failures
            }
        }
    }

    companion object {
        private const val KEY_ADB_HOST = "marse_adb_host"
        private const val KEY_ADB_PORT = "marse_adb_port"
        private val PACKAGE_REGEX = Regex("^[a-zA-Z0-9._]+$")

        private const val GOOGLE_TV_SETUP_WRAITH = "com.google.android.tungsten.setupwraith"

        private val STOCK_TV_LAUNCHERS = setOf(
            "com.google.android.apps.tv.launcherx",
            "com.google.android.tvlauncher",
            "com.google.android.leanbacklauncher",
            "com.tcl.tv.launcher",
            "com.tcl.home",
            "com.tcl.cyberui",
            "com.tcl.launcher",
            "com.xiaomi.tv.mitvlauncher",
            "com.mitv.tvhome"
        )

        private val PROTECTED_CORE_PACKAGES = setOf(
            "android",
            "com.android.systemui",
            "com.android.settings",
            "com.android.tv.settings",
            "com.android.packageinstaller",
            "com.google.android.packageinstaller",
            "com.android.permissioncontroller",
            "com.google.android.permissioncontroller",
            "com.android.webview",
            "com.google.android.webview",
            "com.android.inputmethod.latin",
            "com.google.android.inputmethod.latin",
            "com.android.shell",
            "com.android.keychain",
            "com.android.externalstorage",
            "com.android.documentsui"
        )
    }
}
