# Keep Google ML Kit Face Detection & Play Services classes in release R8 builds
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.vision.** { *; }
-keep class com.google.android.gms.common.** { *; }
-keep class com.google.android.gms.internal.mlkit_vision_face.** { *; }
-keep class com.google.android.odml.** { *; }
-dontwarn com.google.mlkit.**
-dontwarn com.google.android.gms.**

# Keep Firebase Messaging & Local Notifications classes in release R8 builds
-keep class com.google.firebase.** { *; }
-keep class com.dexterous.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.dexterous.**

-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod
