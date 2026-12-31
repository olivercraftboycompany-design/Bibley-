// JNI bridge for the Shepherd engine (libbibley_shepherd.so), used by com.bibley.app.ShepherdEngine.
// llama.cpp/ggml are linked statically with hidden symbols, so this library can live next to the
// existing Phone AI engine libraries without symbol clashes.
#include "shepherd.h"

#include <jni.h>
#include <android/log.h>

#include <cstring>
#include <mutex>
#include <string>

static shepherd_engine * g_engine = nullptr;
static std::mutex g_m;

static std::string jstr(JNIEnv * env, jstring s) {
    if (!s) return {};
    const char * c = env->GetStringUTFChars(s, nullptr);
    std::string r(c ? c : "");
    if (c) env->ReleaseStringUTFChars(s, c);
    return r;
}

extern "C" {

JNIEXPORT jstring JNICALL Java_com_bibley_app_ShepherdEngine_nativeOpen(JNIEnv * env, jclass, jstring model, jstring profile,
        jint n_ctx, jint threads, jlong budget, jint kv, jboolean prefetch) {
    std::lock_guard<std::mutex> lk(g_m);
    if (g_engine) { shepherd_close(g_engine); g_engine = nullptr; }
    const std::string m = jstr(env, model), pr = jstr(env, profile);
    shepherd_params p = shepherd_default_params();
    p.model_path = m.c_str();
    p.profile_path = pr.empty() ? nullptr : pr.c_str();
    p.n_ctx = n_ctx;
    p.n_threads = threads;
    p.ram_budget_bytes = budget;
    p.kv_type = kv;
    p.prefetch = prefetch ? 1 : 0;
    char err[512] = {0};
    g_engine = shepherd_open(&p, err, sizeof(err));
    return env->NewStringUTF(g_engine ? "" : (err[0] ? err : "Could not open the model"));
}

JNIEXPORT void JNICALL Java_com_bibley_app_ShepherdEngine_nativeClose(JNIEnv *, jclass) {
    std::lock_guard<std::mutex> lk(g_m);
    if (g_engine) { shepherd_close(g_engine); g_engine = nullptr; }
}

JNIEXPORT void JNICALL Java_com_bibley_app_ShepherdEngine_nativeStop(JNIEnv *, jclass) {
    if (g_engine) shepherd_stop(g_engine);
}

JNIEXPORT void JNICALL Java_com_bibley_app_ShepherdEngine_nativeTrim(JNIEnv *, jclass, jint level) {
    if (g_engine) shepherd_trim(g_engine, level);
}

struct CbCtx { JNIEnv * env; jobject cb; jmethodID mid; };

static int on_piece(const char * piece, void * user) {
    auto * c = (CbCtx *) user;
    const jsize n = (jsize) strlen(piece);
    jbyteArray arr = c->env->NewByteArray(n);
    c->env->SetByteArrayRegion(arr, 0, n, (const jbyte *) piece);
    const jboolean go = c->env->CallBooleanMethod(c->cb, c->mid, arr);
    c->env->DeleteLocalRef(arr);
    return go ? 0 : 1;
}

JNIEXPORT jstring JNICALL Java_com_bibley_app_ShepherdEngine_nativeChat(JNIEnv * env, jclass, jstring messages, jint max_tokens,
        jfloat temp, jfloat top_p, jint top_k, jobject cb) {
    if (!g_engine) return env->NewStringUTF("The big model is not loaded");
    const std::string msgs = jstr(env, messages);
    shepherd_gen_params g = shepherd_default_gen_params();
    g.max_tokens = max_tokens;
    g.temperature = temp;
    g.top_p = top_p;
    g.top_k = top_k;
    jclass cls = env->GetObjectClass(cb);
    CbCtx c{ env, cb, env->GetMethodID(cls, "onPiece", "([B)Z") };
    const int n = shepherd_chat(g_engine, msgs.c_str(), &g, on_piece, &c);
    return env->NewStringUTF(n >= 0 ? "" : "Generation failed");
}

JNIEXPORT jstring JNICALL Java_com_bibley_app_ShepherdEngine_nativeStats(JNIEnv * env, jclass) {
    if (!g_engine) return env->NewStringUTF("{}");
    char buf[4096];
    shepherd_stats_json(g_engine, buf, sizeof(buf));
    return env->NewStringUTF(buf);
}

JNIEXPORT jdouble JNICALL Java_com_bibley_app_ShepherdEngine_nativeReadSpeed(JNIEnv * env, jclass, jstring path, jlong max_bytes) {
    const std::string p = jstr(env, path);
    return shepherd_read_speed(p.c_str(), max_bytes);
}

JNIEXPORT jlong JNICALL Java_com_bibley_app_ShepherdEngine_nativeMemAvailable(JNIEnv *, jclass) {
    return shepherd_mem_available_bytes();
}

} // extern "C"
