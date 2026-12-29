# JS bridges are called by name from the web page.
-keepclassmembers class com.bibley.app.** {
    @android.webkit.JavascriptInterface <methods>;
}
