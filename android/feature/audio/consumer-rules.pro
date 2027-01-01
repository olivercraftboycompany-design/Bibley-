# ONNX Runtime's Java API is called from its JNI library by name (Bibley Voice).
-keep class ai.onnxruntime.** { *; }
-dontwarn ai.onnxruntime.**
