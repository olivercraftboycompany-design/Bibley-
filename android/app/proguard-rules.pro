# JS bridges are called by name from the web page.
-keepclassmembers class com.bibley.app.** {
    @android.webkit.JavascriptInterface <methods>;
}

# Native LLM (JNI looks these up by name)
-keep class com.bibley.app.NativeLLM { native <methods>; }
-keep interface com.bibley.app.NativeLLM$PieceCb { *; }
-keep class * implements com.bibley.app.NativeLLM$PieceCb { *; }

# Native shell: the web storage bridge lives in core:data.
-keepclassmembers class com.bibley.core.** {
    @android.webkit.JavascriptInterface <methods>;
}
