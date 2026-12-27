package os.marse.launcher

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.appcompat.app.AppCompatActivity
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        enableFullscreenImmersive()

        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#060709"))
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
            }

            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
            }

            addJavascriptInterface(MarseAndroidBridge(this@MainActivity), "MarseAndroidBridge")
            loadUrl("https://appassets.androidplatform.net/index.html")
        }

        setContentView(webView)
        webView.requestFocus()
    }

    override fun onResume() {
        super.onResume()
        enableFullscreenImmersive()
        if (::webView.isInitialized) {
            webView.requestFocus()
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Send TV remote Back key as Escape to Marse OS UI instead of exiting the home launcher
        if (event.keyCode == KeyEvent.KEYCODE_BACK && event.action == KeyEvent.ACTION_UP) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));",
                null
            )
            return true
        }
        return super.dispatchKeyEvent(event)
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
}

class MarseAndroidBridge(private val context: Context) {

    @JavascriptInterface
    fun isNativeLauncher(): Boolean = true

    @JavascriptInterface
    fun getInstalledAppsJson(): String {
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
        } catch (_: Exception) {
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
        } catch (_: Exception) {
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
            val size = 96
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
            bitmap.compress(Bitmap.CompressFormat.PNG, 85, stream)
            val b64 = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
            "data:image/png;base64,$b64"
        } catch (_: Exception) {
            null
        }
    }
}
