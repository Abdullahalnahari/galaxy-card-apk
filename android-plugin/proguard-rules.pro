# Keep Capacitor runtime and our native plugin entrypoints
-keep class com.getcapacitor.** { *; }
-keep class * extends com.getcapacitor.Plugin { *; }
-keep class * extends com.getcapacitor.BridgeActivity { *; }
-keep class com.galaxycard.mikrotik.MikroTikPlugin { *; }
-keep class com.galaxycard.mikrotik.MainActivity { *; }
-keep class com.galaxycard.mikrotik.BuildConfig { *; }
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Keep org.json used by Capacitor
-keep class org.json.** { *; }

# Allow obfuscation of LicenseGuard internals while preserving safe calls
-dontwarn javax.net.ssl.**
-dontwarn com.getcapacitor.**
