# Keep JavaScript bridge methods intact
-keepclassmembers class os.marse.launcher.MarseAndroidBridge {
    @android.webkit.JavascriptInterface <methods>;
}
