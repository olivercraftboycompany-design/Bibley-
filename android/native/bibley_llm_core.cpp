// Bibley native LLM core.
// Uses the llama.cpp-omni engine of MobiInfer (c) 2026 Erhu Feng, Apache-2.0 with additional
// commercial-use terms, used non-commercially by Bibley; llama.cpp/ggml are MIT.
// Modified for Bibley, 2026 (new file written against MobiInfer's public llama.h API).
#include "bibley_llm_core.h"
#include "llama.h"
#include "ggml-backend.h"
#include <cstdlib>
#include <cstring>
#include <mutex>

static llama_model * g_model = nullptr;
static llama_context * g_ctx = nullptr;
static std::string g_backend = "cpu";
static std::mutex g_mu;
static std::atomic<bool> g_stop{false};
static bool g_inited = false;

std::string bl_init_backends(const std::string & dir, bool allow_npu) {
    if (g_inited) return "";
#ifdef __ANDROID__
    // DSP skels (libggml-htp-v*.so) are looked up through ADSP_LIBRARY_PATH (';' separated).
    std::string adsp = dir + ";/vendor/lib/rfsa/adsp;/system/lib/rfsa/adsp;/system/vendor/lib/rfsa/adsp;/vendor/dsp/cdsp;/dsp";
    setenv("ADSP_LIBRARY_PATH", adsp.c_str(), 1);
    if (!allow_npu) setenv("GGML_DISABLE_HEXAGON", "1", 1);
    setenv("GGML_HEXAGON_DEVICES", "1", 1);
#endif
    llama_backend_init();
    if (!dir.empty()) ggml_backend_load_all_from_path(dir.c_str());
    g_inited = true;
    return "";
}

std::string bl_backend_info() {
    std::string s;
    for (size_t i = 0; i < ggml_backend_dev_count(); i++) {
        if (!s.empty()) s += ",";
        s += ggml_backend_dev_name(ggml_backend_dev_get(i));
    }
    return s;
}

static ggml_backend_dev_t find_dev(const char * prefix) {
    for (size_t i = 0; i < ggml_backend_dev_count(); i++) {
        auto d = ggml_backend_dev_get(i);
        if (strncmp(ggml_backend_dev_name(d), prefix, strlen(prefix)) == 0) return d;
    }
    return nullptr;
}

void bl_unload() {
    std::lock_guard<std::mutex> l(g_mu);
    if (g_ctx) { llama_free(g_ctx); g_ctx = nullptr; }
    if (g_model) { llama_model_free(g_model); g_model = nullptr; }
}

bool bl_loaded() { return g_model && g_ctx; }

std::string bl_load(const BLLoadOpts & o) {
    if (!g_inited) bl_init_backends("", false);
    bl_unload();
    std::lock_guard<std::mutex> l(g_mu);
    llama_model_params mp = llama_model_default_params();
    mp.use_mmap = true;
    static ggml_backend_dev_t devs[2] = {nullptr, nullptr};
    g_backend = "cpu";
    mp.n_gpu_layers = 0;
    if (o.backend == "npu") {
        devs[0] = find_dev("HTP");
        if (!devs[0]) return "The phone's NPU (Hexagon) is not available on this device.";
        mp.devices = devs; mp.n_gpu_layers = 99; g_backend = "npu";
    } else if (o.backend == "gpu") {
        devs[0] = find_dev("Vulkan");
        if (devs[0]) { mp.devices = devs; mp.n_gpu_layers = 99; g_backend = "gpu"; }
    }
    if (g_backend == "cpu") { devs[0] = nullptr; mp.devices = nullptr; }
    if (!o.experts_dir.empty()) {
        // MobiInfer LES: routed experts stream from flash through a resident slot bank.
        setenv("LLAMA_MOE_HTP_PACKED_DIR", o.experts_dir.c_str(), 1);
        setenv("LLAMA_MOE_IO_POOL", "1", 1);
        mp.moe_experts_path = o.experts_dir.c_str();
        mp.moe_slot_bank = o.slot_bank;
    } else {
        unsetenv("LLAMA_MOE_HTP_PACKED_DIR");
    }
    g_model = llama_model_load_from_file(o.model_path.c_str(), mp);
    if (!g_model && g_backend == "gpu") {   // Vulkan failed: retry on CPU
        mp.devices = nullptr; mp.n_gpu_layers = 0; g_backend = "cpu";
        g_model = llama_model_load_from_file(o.model_path.c_str(), mp);
    }
    if (!g_model) return "Could not load the model file.";
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = o.n_ctx;
    cp.n_batch = g_backend == "npu" ? 128 : 512;
    cp.n_ubatch = cp.n_batch;
    cp.n_threads = cp.n_threads_batch = o.n_threads;
    g_ctx = llama_init_from_model(g_model, cp);
    if (!g_ctx) { llama_model_free(g_model); g_model = nullptr; return "Not enough memory to start the model."; }
    return "";
}

void bl_request_stop() { g_stop = true; }

static std::string piece(const llama_vocab * v, llama_token t) {
    char buf[256];
    int n = llama_token_to_piece(v, t, buf, sizeof buf, 0, false);
    if (n < 0) { std::string s(-n, '\0'); llama_token_to_piece(v, t, s.data(), -n, 0, false); return s; }
    return std::string(buf, n);
}

// Holds back bytes of an incomplete UTF-8 sequence so each callback gets valid UTF-8.
static size_t utf8_complete_len(const std::string & s) {
    size_t n = s.size(), i = n;
    int back = 0;
    while (i > 0 && back < 4) {
        unsigned char c = s[i - 1];
        if ((c & 0xC0) == 0x80) { i--; back++; continue; }
        int need = (c & 0x80) == 0 ? 1 : (c & 0xE0) == 0xC0 ? 2 : (c & 0xF0) == 0xE0 ? 3 : (c & 0xF8) == 0xF0 ? 4 : 1;
        return (back + 1 >= need) ? n : i - 1;
    }
    return n;
}

std::string bl_generate(const std::vector<BLMsg> & msgs, const BLGenOpts & g,
                        const std::function<bool(const std::string &)> & on_piece, int * n_prompt, int * n_gen) {
    std::lock_guard<std::mutex> l(g_mu);
    if (!g_model || !g_ctx) return "No model loaded.";
    g_stop = false;
    const llama_vocab * vocab = llama_model_get_vocab(g_model);
    std::vector<llama_chat_message> cm;
    for (auto & m : msgs) cm.push_back({m.role.c_str(), m.content.c_str()});
    const char * tmpl = llama_model_chat_template(g_model, nullptr);
    std::vector<char> buf(8192);
    int len = llama_chat_apply_template(tmpl, cm.data(), cm.size(), true, buf.data(), buf.size());
    if (len < 0 && tmpl) { tmpl = "chatml"; len = llama_chat_apply_template(tmpl, cm.data(), cm.size(), true, buf.data(), buf.size()); }
    if (len > (int) buf.size()) { buf.resize(len + 1); len = llama_chat_apply_template(tmpl, cm.data(), cm.size(), true, buf.data(), buf.size()); }
    if (len < 0) return "Chat template failed.";
    std::string prompt(buf.data(), len);

    int n = -llama_tokenize(vocab, prompt.c_str(), prompt.size(), nullptr, 0, true, true);
    std::vector<llama_token> toks(n);
    if (llama_tokenize(vocab, prompt.c_str(), prompt.size(), toks.data(), n, true, true) < 0) return "Tokenize failed.";
    const int n_ctx = llama_n_ctx(g_ctx);
    if ((int) toks.size() > n_ctx - 16) toks.erase(toks.begin(), toks.end() - (n_ctx - 16)); // keep the tail
    if (n_prompt) *n_prompt = toks.size();
    llama_memory_clear(llama_get_memory(g_ctx), true);

    const int nb = llama_n_batch(g_ctx);
    for (size_t i = 0; i < toks.size(); i += nb) {
        int cnt = std::min<int>(nb, toks.size() - i);
        if (llama_decode(g_ctx, llama_batch_get_one(toks.data() + i, cnt)) != 0) return "Prompt evaluation failed.";
        if (g_stop) return "";
    }
    auto sp = llama_sampler_chain_default_params();
    llama_sampler * smpl = llama_sampler_chain_init(sp);
    llama_sampler_chain_add(smpl, llama_sampler_init_top_k(g.top_k));
    llama_sampler_chain_add(smpl, llama_sampler_init_penalties(64, g.repeat_penalty, 0.0f, 0.0f));
    llama_sampler_chain_add(smpl, llama_sampler_init_top_p(g.top_p, 1));
    llama_sampler_chain_add(smpl, llama_sampler_init_temp(g.temperature));
    llama_sampler_chain_add(smpl, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    int pos = toks.size(), gen = 0;
    std::string pending;
    std::string err;
    while (gen < g.max_tokens && pos < n_ctx && !g_stop) {
        llama_token t = llama_sampler_sample(smpl, g_ctx, -1);
        if (llama_vocab_is_eog(vocab, t)) break;
        pending += piece(vocab, t);
        size_t ok = utf8_complete_len(pending);
        if (ok > 0) {
            if (!on_piece(pending.substr(0, ok))) { g_stop = true; }
            pending.erase(0, ok);
        }
        gen++;
        if (llama_decode(g_ctx, llama_batch_get_one(&t, 1)) != 0) { err = "Generation failed."; break; }
        pos++;
    }
    if (!pending.empty() && !g_stop) on_piece(pending);
    llama_sampler_free(smpl);
    if (n_gen) *n_gen = gen;
    return err;
}
