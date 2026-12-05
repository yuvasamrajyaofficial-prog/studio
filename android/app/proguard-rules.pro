# ProGuard / R8 keep rules for MALOLA Capacitor Android release builds

# Preserve Capacitor Bridge, Plugins, and Annotation-based Native Methods
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod <methods>;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve Capgo Social Login and Credential Manager classes
-keep class ee.forgr.capacitor.social.login.** { *; }
-keep class androidx.credentials.** { *; }
-keep class com.google.android.libraries.identity.googleid.** { *; }

# Keep stack trace line numbers cleanly for crash diagnostics
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
