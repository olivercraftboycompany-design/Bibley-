// JNI for com.bibley.app.NativeLLM. Modified for Bibley, 2026 (uses MobiInfer's engine, see NOTICE).
#include <jni.h>
#include <android/log.h>
#include "bibley_llm_core.h"

static std::string js(JNIEnv * env, jstring s) {
    if (!s) return "";
    jclass sc = env->FindClass("java/lang/String");
    jmethodID gb = env->GetMethodID(sc, "getBytes", "(Ljava/lang/String;)[B");
    jstring u = env->NewStringUTF("UTF-8");
    auto arr = (jbyteArray) env->CallObjectMethod(s, gb, u);
    jsize n = env->GetArrayLength(arr);
    std::string out(n, '\0');
    env->GetByteArrayRegion(arr, 0, n, (jbyte *) out.data());
    env->DeleteLocalRef(arr); env->DeleteLocalRef(u); env->DeleteLocalRef(sc);
    return out;
}
static jbyteArray jb(JNIEnv * env, const std::string & s) {
    jbyteArray a = env->NewByteArray(s.size());
    env->SetByteArrayRegion(a, 0, s.size(), (const jbyte *) s.data());
    return a;
}
static jstring jstr(JNIEnv * env, const std::string & s) {
    jbyteArray a = jb(env, s);
    jclass sc = env->FindClass("java/lang/String");
    jmethodID ctor = env->GetMethodID(sc, "<init>", "([BLjava/lang/String;)V");
    jstring u = env->NewStringUTF("UTF-8");
    auto r = (jstring) env->NewObject(sc, ctor, a, u);
    env->DeleteLocalRef(a); env->DeleteLocalRef(u); env->DeleteLocalRef(sc);
    return r;
}

extern "C" {
JNIEXPORT jstring JNICALL Java_com_bibley_app_NativeLLM_nativeInit(JNIEnv * env, jclass, jstring dir, jboolean npu) {
    bl_init_backends(js(env, dir), npu);
    return jstr(env, bl_backend_info());
}
JNIEXPORT jstring JNICALL Java_com_bibley_app_NativeLLM_nativeLoad(JNIEnv * env, jclass, jstring model, jstring experts,
        jstring backend, jint nctx, jint threads, jint bank) {
    BLLoadOpts o; o.model_path = js(env, model); o.experts_dir = js(env, experts); o.backend = js(env, backend);
    o.n_ctx = nctx; o.n_threads = threads; o.slot_bank = bank;
    return jstr(env, bl_load(o));
}
JNIEXPORT void JNICALL Java_com_bibley_app_NativeLLM_nativeUnload(JNIEnv *, jclass) { bl_unload(); }
JNIEXPORT void JNICALL Java_com_bibley_app_NativeLLM_nativeStop(JNIEnv *, jclass) { bl_request_stop(); }
// roles/contents parallel arrays; cb.onPiece(byte[]) -> boolean (false = stop). Returns error or "".
JNIEXPORT jstring JNICALL Java_com_bibley_app_NativeLLM_nativeGenerate(JNIEnv * env, jclass, jobjectArray roles,
        jobjectArray contents, jint maxTok, jfloat temp, jfloat topP, jint topK, jobject cb, jintArray counts) {
    std::vector<BLMsg> m;
    jsize n = env->GetArrayLength(roles);
    for (jsize i = 0; i < n; i++) {
        auto r = (jstring) env->GetObjectArrayElement(roles, i);
        auto c = (jstring) env->GetObjectArrayElement(contents, i);
        m.push_back({js(env, r), js(env, c)});
        env->DeleteLocalRef(r); env->DeleteLocalRef(c);
    }
    BLGenOpts g; g.max_tokens = maxTok; g.temperature = temp; g.top_p = topP; g.top_k = topK;
    jclass cc = env->GetObjectClass(cb);
    jmethodID on = env->GetMethodID(cc, "onPiece", "([B)Z");
    int np = 0, ng = 0;
    std::string err = bl_generate(m, g, [&](const std::string & p) {
        jbyteArray a = jb(env, p);
        jboolean go = env->CallBooleanMethod(cb, on, a);
        env->DeleteLocalRef(a);
        if (env->ExceptionCheck()) { env->ExceptionClear(); return false; }
        return go == JNI_TRUE;
    }, &np, &ng);
    jint cs[2] = {np, ng};
    if (counts && env->GetArrayLength(counts) >= 2) env->SetIntArrayRegion(counts, 0, 2, cs);
    return jstr(env, err);
}
}
