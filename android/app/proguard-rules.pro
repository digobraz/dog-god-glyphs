# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# If your project uses WebView with JS, uncomment the following
# and specify the fully qualified class name to the JavaScript interface
# class:
#-keepclassmembers class fqcn.of.javascript.interface.for.webview {
#   public *;
#}

# Uncomment this to preserve the line number information for
# debugging stack traces.
#-keepattributes SourceFile,LineNumberTable

# If you keep the line number information, uncomment this to
# hide the original source file name.
#-renamesourcefileattribute SourceFile

# ── DOGYPT (3. 12. 2026, R8 zapnuté) ───────────────────────────────────────
# Most JS ↔ natíva: WebView volá metódy podľa mena, R8 ich nesmie premenovať.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface,*Annotation*,Signature,InnerClasses,EnclosingMethod
# Capacitor jadro a pluginy (aj tie, ktoré si nesú len vlastné triedy bez @CapacitorPlugin).
-keep class com.getcapacitor.** { *; }
-keep class ee.forgr.capacitor_updater.** { *; }
-keep class org.apache.cordova.** { *; }
-keep class com.capacitorjs.plugins.** { *; }
# Čitateľné riadky v pádoch (Play ich odšifruje mapovacím súborom z AAB).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
