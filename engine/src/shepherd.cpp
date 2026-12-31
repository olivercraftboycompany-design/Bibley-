// Shepherd: the Bibley Big-Model Engine, see shepherd.h
#include "shepherd.h"
#include "expert_store.h"

#include "ggml.h"
#include "ggml-cpu.h"
#include "llama.h"

#include <nlohmann/json.hpp>

#include <algorithm>
#include <atomic>
#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

#include <fcntl.h>
#include <unistd.h>

using json = nlohmann::json;
using clk  = std::chrono::steady_clock;

struct shepherd_engine {
    shepherd_params p{};
    std::string model_path, draft_path, profile_path;
    llama_model * model = nullptr;
    llama_context * ctx = nullptr;
    const llama_vocab * vocab = nullptr;
    llama_model * dmodel = nullptr;
    llama_context * dctx = nullptr;
    llama_batch_ext * batch = nullptr;
    llama_batch_ext * dbatch = nullptr;
    int n_ctx = 0, n_embd = 0, n_expert = 0, n_expert_used = 0, n_layer = 0;

    shepherd::ExpertStore store;
    bool streaming = false;
    std::string stream_note;
    int64_t budget = 0;
    size_t fixed_bytes = 0;

    // profiling: router hits per layer and router id
    bool profiling = false;
    std::vector<std::vector<double>> counts;
    uint64_t profiled_tokens = 0;

    std::vector<llama_token> hist;   // tokens in the target KV cache
    std::vector<llama_token> dhist;  // tokens in the draft KV cache
    std::atomic<bool> stop{false};

    // last generation
    double prompt_ms = 0, gen_ms = 0;
    int n_prompt = 0, n_gen = 0, n_prompt_reused = 0;
    uint64_t spec_drafted = 0, spec_accepted = 0, spec_steps = 0;
    int64_t peak_rss = 0;

    std::thread monitor;
    std::atomic<bool> quit{false};
    std::mutex gen_m;
};

static llama_model_tensor_buft_override g_overrides[2];

static int64_t read_meminfo(const char * key) {
    FILE * f = fopen("/proc/meminfo", "r");
    if (!f) {
        return -1;
    }
    char line[256];
    int64_t v = -1;
    const size_t kl = strlen(key);
    while (fgets(line, sizeof(line), f)) {
        if (strncmp(line, key, kl) == 0 && line[kl] == ':') {
            v = atoll(line + kl + 1) * 1024;
            break;
        }
    }
    fclose(f);
    return v;
}

int64_t shepherd_mem_available_bytes(void) { return read_meminfo("MemAvailable"); }
int64_t shepherd_mem_total_bytes(void) { return read_meminfo("MemTotal"); }

static int64_t rss_bytes() {
    FILE * f = fopen("/proc/self/statm", "r");
    if (!f) {
        return -1;
    }
    long pages = 0, res = 0;
    if (fscanf(f, "%ld %ld", &pages, &res) != 2) {
        res = 0;
    }
    fclose(f);
    return (int64_t) res * sysconf(_SC_PAGESIZE);
}

double shepherd_read_speed(const char * path, int64_t max_bytes) {
    int fd = open(path, O_RDONLY);
    if (fd < 0) {
        return -1;
    }
    std::vector<char> buf(4u << 20);
    posix_fadvise(fd, 0, 0, POSIX_FADV_DONTNEED);
    const auto t0 = clk::now();
    int64_t total = 0;
    while (total < max_bytes) {
        const ssize_t n = read(fd, buf.data(), buf.size());
        if (n <= 0) {
            break;
        }
        total += n;
    }
    const double s = std::chrono::duration<double>(clk::now() - t0).count();
    posix_fadvise(fd, 0, 0, POSIX_FADV_DONTNEED);
    close(fd);
    return s > 0 ? total / s : -1;
}

shepherd_params shepherd_default_params(void) {
    shepherd_params p;
    memset(&p, 0, sizeof(p));
    p.n_ctx = 4096;
    p.kv_type = SHEPHERD_KV_Q8_0;
    p.streaming = 1;
    p.prefetch = 1;
    p.prefetch_extra = 0;
    p.io_threads = 2;
    p.n_draft = 6;
    p.pin_share = 0.5f;
    return p;
}

shepherd_gen_params shepherd_default_gen_params(void) {
    shepherd_gen_params g;
    g.max_tokens = 512;
    g.temperature = 0.7f;
    g.top_p = 0.9f;
    g.top_k = 40;
    g.seed = 0;
    return g;
}

// layer index from a graph node name like "ffn_moe_topk-12"
static int name_layer(const char * name, const char * prefix) {
    const size_t pl = strlen(prefix);
    if (strncmp(name, prefix, pl) != 0 || name[pl] != '-') {
        return -1;
    }
    return atoi(name + pl + 1);
}

static bool cb_eval(ggml_tensor * t, bool ask, void * ud) {
    auto * e = (shepherd_engine *) ud;
    const char * name = t->name;
    if (ask) {
        if (e->streaming || e->profiling) {
            if (name_layer(name, "ffn_moe_topk") >= 0) {
                return true;
            }
        }
        if (e->streaming && e->p.prefetch && name_layer(name, "ffn_norm") >= 0) {
            return true;
        }
        return false;
    }
    int il = name_layer(name, "ffn_moe_topk");
    if (il >= 0 && t->type == GGML_TYPE_I32) {
        const int64_t k = t->ne[0], n_tok = t->ne[1];
        std::vector<int32_t> ids((size_t) (k * n_tok));
        for (int64_t j = 0; j < n_tok; ++j) {
            const int32_t * row = (const int32_t *) ((const char *) t->data + j * t->nb[1]);
            for (int64_t i = 0; i < k; ++i) {
                ids[j * k + i] = row[i];
            }
        }
        if (e->profiling && il < (int) e->counts.size()) {
            for (int32_t id : ids) {
                if (id >= 0 && id < (int32_t) e->counts[il].size()) {
                    e->counts[il][id] += 1;
                }
            }
            if (il == 0) {
                e->profiled_tokens += (uint64_t) n_tok;
            }
        }
        if (e->streaming) {
            e->store.on_routed(il, ids.data(), (int64_t) ids.size(), (int) n_tok);
        }
        return true;
    }
    il = name_layer(name, "ffn_norm");
    if (il >= 0 && e->streaming && t->type == GGML_TYPE_F32 && ggml_is_contiguous(t)) {
        e->store.on_hidden(il, (const float *) t->data, (int) t->ne[0], (int) t->ne[1]);
    }
    return true;
}

static ggml_type kv_type(int k) {
    switch (k) {
        case SHEPHERD_KV_Q8_0: return GGML_TYPE_Q8_0;
        case SHEPHERD_KV_Q4_0: return GGML_TYPE_Q4_0;
        default: return GGML_TYPE_F16;
    }
}

static size_t kv_estimate(const shepherd_engine * e) {
    const int n_head = llama_model_n_head(e->model), n_head_kv = llama_model_n_head_kv(e->model);
    const double per_elem = e->p.kv_type == SHEPHERD_KV_Q4_0 ? 0.5625 : e->p.kv_type == SHEPHERD_KV_Q8_0 ? 1.0625 : 2.0;
    const double kv_dim = (double) e->n_embd * n_head_kv / std::max(1, n_head);
    return (size_t) (2.0 * e->n_layer * e->n_ctx * kv_dim * per_elem);
}

static void apply_budget(shepherd_engine * e) {
    if (!e->streaming) {
        return;
    }
    int64_t budget = e->p.ram_budget_bytes;
    if (budget <= 0) {
        const int64_t avail = shepherd_mem_available_bytes();
        budget = avail > 0 ? (int64_t) (avail * 0.6) : (int64_t) 2 << 30;
    }
    e->budget = budget;
    const int64_t cap = budget - (int64_t) e->fixed_bytes;
    e->store.set_capacity(cap > 0 ? (size_t) cap : 0);
}

static void load_profile(shepherd_engine * e, const std::string & path) {
    std::ifstream f(path);
    if (!f) {
        return;
    }
    try {
        json j = json::parse(f);
        std::vector<std::vector<double>> c = j.at("counts").get<std::vector<std::vector<double>>>();
        e->store.pin_from_profile(c, e->p.pin_share);
    } catch (...) {
    }
}

shepherd_engine * shepherd_open(const shepherd_params * params, char * err, size_t err_len) {
    auto fail = [&](const std::string & m) -> shepherd_engine * {
        if (err && err_len) {
            snprintf(err, err_len, "%s", m.c_str());
        }
        return nullptr;
    };
    if (!params || !params->model_path) {
        return fail("no model path");
    }
    if (!getenv("SHEPHERD_VERBOSE")) {
        llama_log_set([](ggml_log_level level, const char * text, void *) {
            if (level >= GGML_LOG_LEVEL_WARN && level != GGML_LOG_LEVEL_CONT) fputs(text, stderr);
        }, nullptr);
    }
    llama_backend_init();
    auto * e = new shepherd_engine();
    e->p = *params;
    e->model_path = params->model_path;
    if (params->draft_path) e->draft_path = params->draft_path;
    if (params->profile_path) e->profile_path = params->profile_path;

    // experts must stay in the mmap of the file (no repacked copies) and the file must not be read whole at load
    setenv("LLAMA_NO_MMAP_PREFETCH", "1", 1);
    g_overrides[0] = { "_exps\\.", ggml_backend_cpu_buffer_type() };
    g_overrides[1] = { nullptr, nullptr };

    llama_model_params mp = llama_model_default_params();
    mp.load_mode = LLAMA_LOAD_MODE_MMAP;
    mp.n_gpu_layers = 0;
    mp.use_extra_bufts = false; // no repacked anonymous copies of weights (batch 1: RAM matters more than the repack speedup)
    if (e->p.streaming) {
        // dense weights also stay in the page cache (no repacked anonymous copies): on a phone this RAM is what the
        // expert cache needs, and the kernel can drop clean file pages under pressure instead of killing the app
        mp.tensor_buft_overrides = g_overrides;
        mp.use_extra_bufts = false;
    }
    e->model = llama_model_load_from_file(e->model_path.c_str(), mp);
    if (!e->model) {
        delete e;
        return fail("could not load the model");
    }
    e->vocab = llama_model_get_vocab(e->model);
    e->n_embd = llama_model_n_embd(e->model);
    e->n_layer = llama_model_n_layer(e->model);
    e->n_ctx = e->p.n_ctx > 0 ? e->p.n_ctx : 4096;

    int n_threads = e->p.n_threads > 0 ? e->p.n_threads : std::max(1, (int) std::thread::hardware_concurrency() / 2);
    llama_context_params cp = llama_context_default_params();
    cp.n_ctx = e->n_ctx;
    cp.n_batch = 512;
    cp.n_ubatch = 512;
    cp.n_threads = n_threads;
    cp.n_threads_batch = std::max(n_threads, (int) std::thread::hardware_concurrency());
    cp.type_k = kv_type(e->p.kv_type);
    cp.type_v = kv_type(e->p.kv_type);
    cp.flash_attn_type = e->p.kv_type == SHEPHERD_KV_F16 ? LLAMA_FLASH_ATTN_TYPE_AUTO : LLAMA_FLASH_ATTN_TYPE_ENABLED;
    cp.cb_eval = cb_eval;
    cp.cb_eval_user_data = e;
    cp.no_perf = false;

    // counts are sized by the router size of the first MoE layer
    char buf[128];
    if (llama_model_meta_val_str(e->model, "general.architecture", buf, sizeof(buf)) > 0) {
        std::string key = std::string(buf) + ".expert_count";
        char v[32];
        if (llama_model_meta_val_str(e->model, key.c_str(), v, sizeof(v)) > 0) e->n_expert = atoi(v);
        key = std::string(buf) + ".expert_used_count";
        if (llama_model_meta_val_str(e->model, key.c_str(), v, sizeof(v)) > 0) e->n_expert_used = atoi(v);
    }
    e->counts.assign(e->n_layer, std::vector<double>(std::max(1, e->n_expert), 0.0));

    if (e->p.streaming && e->n_expert > 0) {
        std::string why;
        if (e->store.init(e->model, e->model_path, e->n_expert_used, std::max(1, e->p.io_threads), why)) {
            e->streaming = true;
            e->store.set_throttle(e->p.read_gbps);
            e->store.set_prefetch(e->p.prefetch != 0, std::max(0, e->p.prefetch_extra));
        } else {
            e->stream_note = why;
        }
    }

    e->ctx = llama_init_from_model(e->model, cp);
    if (!e->ctx) {
        llama_model_free(e->model);
        delete e;
        return fail("could not create the context (out of memory?)");
    }
    e->batch = llama_batch_ext_init(e->ctx);

    if (e->streaming) {
        e->fixed_bytes = (e->store.file_bytes() - e->store.stream_bytes_total()) + kv_estimate(e) + (size_t) (160u << 20);
        apply_budget(e);
        if (!e->profile_path.empty() && !e->store.split_layout()) {
            load_profile(e, e->profile_path);
        }
        e->monitor = std::thread([e] {
            while (!e->quit) {
                std::this_thread::sleep_for(std::chrono::milliseconds(500));
                const int64_t avail = shepherd_mem_available_bytes();
                if (avail > 0 && avail < (int64_t) (200u << 20)) {
                    e->store.trim(1);
                }
            }
        });
    }

    if (!e->draft_path.empty()) {
        llama_model_params dp = llama_model_default_params();
        dp.load_mode = LLAMA_LOAD_MODE_MMAP;
        e->dmodel = llama_model_load_from_file(e->draft_path.c_str(), dp);
        if (e->dmodel) {
            const llama_vocab * dv = llama_model_get_vocab(e->dmodel);
            bool ok = llama_vocab_n_tokens(dv) == llama_vocab_n_tokens(e->vocab);
            for (int t = 0; ok && t < std::min(1000, llama_vocab_n_tokens(dv)); ++t) {
                char a[64], b[64];
                const int na = llama_token_to_piece(dv, t, a, sizeof(a), 0, true);
                const int nb = llama_token_to_piece(e->vocab, t, b, sizeof(b), 0, true);
                ok = na == nb && (na <= 0 || memcmp(a, b, na) == 0);
            }
            if (ok) {
                llama_context_params dcp = llama_context_default_params();
                dcp.n_ctx = e->n_ctx;
                dcp.n_batch = 512;
                dcp.n_threads = n_threads;
                dcp.n_threads_batch = cp.n_threads_batch;
                dcp.type_k = cp.type_k;
                dcp.type_v = cp.type_v;
                dcp.flash_attn_type = cp.flash_attn_type;
                e->dctx = llama_init_from_model(e->dmodel, dcp);
                e->dbatch = llama_batch_ext_init(e->dctx);
            }
            if (!e->dctx) {
                llama_model_free(e->dmodel);
                e->dmodel = nullptr;
                e->stream_note += e->stream_note.empty() ? "" : "; ";
                e->stream_note += "draft model vocabulary does not match, speculative decoding off";
            }
        }
    }
    return e;
}

void shepherd_close(shepherd_engine * e) {
    if (!e) return;
    e->quit = true;
    if (e->monitor.joinable()) e->monitor.join();
    if (e->batch) llama_batch_ext_free(e->batch);
    if (e->dbatch) llama_batch_ext_free(e->dbatch);
    if (e->dctx) llama_free(e->dctx);
    if (e->dmodel) llama_model_free(e->dmodel);
    if (e->ctx) llama_free(e->ctx);
    if (e->model) llama_model_free(e->model);
    delete e;
}

void shepherd_stop(shepherd_engine * e) { if (e) e->stop = true; }

void shepherd_reset(shepherd_engine * e) {
    if (!e) return;
    std::lock_guard<std::mutex> lk(e->gen_m);
    llama_memory_seq_rm(llama_get_memory(e->ctx), 0, -1, -1);
    e->hist.clear();
    if (e->dctx) {
        llama_memory_seq_rm(llama_get_memory(e->dctx), 0, -1, -1);
        e->dhist.clear();
    }
}

void shepherd_trim(shepherd_engine * e, int32_t level) {
    if (e && e->streaming) e->store.trim(level);
}

void shepherd_set_budget(shepherd_engine * e, int64_t bytes) {
    if (!e) return;
    e->p.ram_budget_bytes = bytes;
    apply_budget(e);
}

// decode tokens [from, to) of toks into ctx at positions starting at pos0; logits for the last one (or all when all_logits)
static bool decode_tokens(llama_context * ctx, llama_batch_ext * b, const llama_token * toks, int n, int pos0, bool all_logits) {
    for (int i = 0; i < n;) {
        llama_batch_ext_clear(b);
        const int m = std::min(512, n - i);
        for (int j = 0; j < m; ++j) {
            const int idx = llama_batch_ext_add_token(b, 0, toks[i + j]);
            const llama_pos pos = pos0 + i + j;
            llama_batch_ext_set_pos(b, idx, &pos);
            if (all_logits || i + j == n - 1) {
                llama_batch_ext_set_output_logits(b, idx, true);
            }
        }
        if (llama_process(ctx, LLAMA_PROCESS_TYPE_DECODE, b) != 0) {
            return false;
        }
        i += m;
    }
    return true;
}

// bring a context's KV cache to `want`, reusing the longest common prefix; logits of the last token are valid afterwards
static bool sync_prefix(llama_context * ctx, llama_batch_ext * b, std::vector<llama_token> & have, const std::vector<llama_token> & want, int * reused) {
    size_t common = 0;
    while (common < have.size() && common < want.size() && have[common] == want[common]) {
        common++;
    }
    if (common == want.size() && common > 0) {
        common--; // re-run the last token to get its logits
    }
    llama_memory_seq_rm(llama_get_memory(ctx), 0, (llama_pos) common, -1);
    have.resize(common);
    if (reused) *reused = (int) common;
    if (!decode_tokens(ctx, b, want.data() + common, (int) (want.size() - common), (int) common, false)) {
        return false;
    }
    have = want;
    return true;
}

static llama_sampler * make_sampler(const shepherd_gen_params & g) {
    llama_sampler * s = llama_sampler_chain_init(llama_sampler_chain_default_params());
    if (g.temperature <= 0) {
        llama_sampler_chain_add(s, llama_sampler_init_greedy());
    } else {
        if (g.top_k > 0) llama_sampler_chain_add(s, llama_sampler_init_top_k(g.top_k));
        if (g.top_p > 0 && g.top_p < 1) llama_sampler_chain_add(s, llama_sampler_init_top_p(g.top_p, 1));
        llama_sampler_chain_add(s, llama_sampler_init_temp(g.temperature));
        llama_sampler_chain_add(s, llama_sampler_init_dist(g.seed ? g.seed : (uint32_t) time(nullptr)));
    }
    return s;
}

static std::string piece(const llama_vocab * v, llama_token t) {
    char buf[256];
    const int n = llama_token_to_piece(v, t, buf, sizeof(buf), 0, false);
    return n > 0 ? std::string(buf, n) : std::string();
}

static int32_t generate(shepherd_engine * e, const std::string & prompt, bool add_special, const shepherd_gen_params * gpp,
                        shepherd_token_cb cb, void * user) {
    std::lock_guard<std::mutex> lk(e->gen_m);
    shepherd_gen_params g = gpp ? *gpp : shepherd_default_gen_params();
    e->stop = false;
    std::vector<llama_token> toks(prompt.size() + 16);
    int n = llama_tokenize(e->vocab, prompt.c_str(), (int) prompt.size(), toks.data(), (int) toks.size(), add_special, true);
    if (n < 0) {
        toks.resize(-n);
        n = llama_tokenize(e->vocab, prompt.c_str(), (int) prompt.size(), toks.data(), (int) toks.size(), add_special, true);
    }
    if (n <= 0) return -1;
    toks.resize(n);
    if ((int) toks.size() + g.max_tokens > e->n_ctx) {
        // keep the start (system prompt) and the most recent part; the engine forgets the middle
        const int keep_head = std::min<int>(64, (int) toks.size() / 4);
        const int room = std::max(64, e->n_ctx - g.max_tokens - keep_head);
        if ((int) toks.size() > keep_head + room) {
            std::vector<llama_token> t2(toks.begin(), toks.begin() + keep_head);
            t2.insert(t2.end(), toks.end() - room, toks.end());
            toks.swap(t2);
        }
    }

    const auto t0 = clk::now();
    if (!sync_prefix(e->ctx, e->batch, e->hist, toks, &e->n_prompt_reused)) return -2;
    e->n_prompt = (int) toks.size();
    e->prompt_ms = std::chrono::duration<double, std::milli>(clk::now() - t0).count();
    const bool spec = e->dctx != nullptr;
    if (spec) {
        if (!sync_prefix(e->dctx, e->dbatch, e->dhist, toks, nullptr)) return -2;
    }

    llama_sampler * smpl = make_sampler(g);
    e->n_gen = 0;
    e->spec_drafted = e->spec_accepted = e->spec_steps = 0;
    const auto t1 = clk::now();
    {
        std::lock_guard<std::mutex> sl(e->store.stats_m);
        e->store.stats.tokens = 0;
    }
    std::string utf8_pending;
    auto emit = [&](llama_token t) -> bool {
        e->n_gen++;
        if (llama_vocab_is_eog(e->vocab, t)) return false;
        utf8_pending += piece(e->vocab, t);
        // hold back incomplete UTF-8 sequences
        size_t ok = utf8_pending.size();
        for (size_t i = utf8_pending.size(); i > 0 && i + 4 > utf8_pending.size(); --i) {
            const unsigned char c = utf8_pending[i - 1];
            if ((c & 0xC0) == 0x80) continue;
            const size_t need = c >= 0xF0 ? 4 : c >= 0xE0 ? 3 : c >= 0xC0 ? 2 : 1;
            if (utf8_pending.size() - (i - 1) < need) ok = i - 1;
            break;
        }
        if (ok > 0) {
            std::string out = utf8_pending.substr(0, ok);
            utf8_pending.erase(0, ok);
            if (cb && cb(out.c_str(), user)) e->stop = true;
        }
        return !e->stop;
    };

    // `pending` is the next token, sampled from the target but not yet in its KV cache
    llama_token pending = llama_sampler_sample(smpl, e->ctx, -1);
    while (e->n_gen < g.max_tokens && (int) e->hist.size() < e->n_ctx - 16) {
        if (!emit(pending)) break;
        if (e->n_gen >= g.max_tokens) break;
        if (!spec) {
            const llama_pos pos = (llama_pos) e->hist.size();
            if (!decode_tokens(e->ctx, e->batch, &pending, 1, pos, false)) break;
            e->hist.push_back(pending);
            pending = llama_sampler_sample(smpl, e->ctx, -1);
            continue;
        }
        // speculative step: the draft proposes tokens after `pending`; the target verifies them in one batch and samples
        // its own token at every position, keeping drafted tokens while they equal its samples. Every emitted token is a
        // sample of the target model, so the output distribution is unchanged (lossless at any temperature).
        std::vector<llama_token> draft;
        {
            // the draft cache must hold the target history; catch up first
            std::vector<llama_token> want = e->hist;
            size_t common = 0;
            while (common < e->dhist.size() && common < want.size() && e->dhist[common] == want[common]) common++;
            llama_memory_seq_rm(llama_get_memory(e->dctx), 0, (llama_pos) common, -1);
            e->dhist.resize(common);
            if (common < want.size()) {
                decode_tokens(e->dctx, e->dbatch, want.data() + common, (int) (want.size() - common), (int) common, false);
                e->dhist = want;
            }
            llama_token cur = pending;
            const int n_draft = std::max(1, std::min(e->p.n_draft, g.max_tokens - e->n_gen));
            const int nv = llama_vocab_n_tokens(e->vocab);
            for (int i = 0; i < n_draft; ++i) {
                const llama_pos pos = (llama_pos) e->dhist.size();
                if (!decode_tokens(e->dctx, e->dbatch, &cur, 1, pos, false)) break;
                e->dhist.push_back(cur);
                const float * lg = llama_get_logits_ith(e->dctx, -1);
                int best = 0;
                float bv = lg[0];
                for (int k = 1; k < nv; ++k) {
                    if (lg[k] > bv) { bv = lg[k]; best = k; }
                }
                double sum = 0;
                for (int k = 0; k < nv; ++k) sum += std::exp((double) (lg[k] - bv));
                draft.push_back(best);
                cur = best;
                if (1.0 / sum < 0.3) break; // the draft is unsure: stop drafting
            }
        }
        std::vector<llama_token> vb;
        vb.push_back(pending);
        vb.insert(vb.end(), draft.begin(), draft.end());
        const llama_pos pos0 = (llama_pos) e->hist.size();
        llama_batch_ext_clear(e->batch);
        for (size_t j = 0; j < vb.size(); ++j) {
            const int idx = llama_batch_ext_add_token(e->batch, 0, vb[j]);
            const llama_pos pos = pos0 + (llama_pos) j;
            llama_batch_ext_set_pos(e->batch, idx, &pos);
            llama_batch_ext_set_output_logits(e->batch, idx, true);
        }
        if (llama_process(e->ctx, LLAMA_PROCESS_TYPE_DECODE, e->batch) != 0) break;
        e->hist.insert(e->hist.end(), vb.begin(), vb.end());
        e->spec_steps++;
        e->spec_drafted += draft.size();
        size_t accepted = 0;
        bool stopped = false;
        llama_token next = LLAMA_TOKEN_NULL;
        for (size_t j = 0; j <= draft.size(); ++j) {
            const llama_token t = llama_sampler_sample(smpl, e->ctx, (int) j);
            if (j < draft.size() && t == draft[j]) {
                accepted++;
                if (!emit(t) || e->n_gen >= g.max_tokens) { stopped = true; break; }
                continue;
            }
            next = t;
            break;
        }
        e->spec_accepted += accepted;
        const size_t keep = (size_t) pos0 + 1 + accepted;
        llama_memory_seq_rm(llama_get_memory(e->ctx), 0, (llama_pos) keep, -1);
        e->hist.resize(keep);
        if (stopped || next == LLAMA_TOKEN_NULL) break;
        pending = next;
    }
    if (!utf8_pending.empty() && cb) cb(utf8_pending.c_str(), user);
    llama_sampler_free(smpl);
    e->gen_ms = std::chrono::duration<double, std::milli>(clk::now() - t1).count();
    {
        std::lock_guard<std::mutex> sl(e->store.stats_m);
        e->store.stats.tokens += e->n_gen;
    }
    e->peak_rss = std::max(e->peak_rss, rss_bytes());
    return e->n_gen;
}

int32_t shepherd_complete(shepherd_engine * e, const char * prompt, const shepherd_gen_params * gp, shepherd_token_cb cb, void * user) {
    if (!e || !prompt) return -1;
    return generate(e, prompt, true, gp, cb, user);
}

int32_t shepherd_chat(shepherd_engine * e, const char * messages_json, const shepherd_gen_params * gp, shepherd_token_cb cb, void * user) {
    if (!e || !messages_json) return -1;
    std::vector<std::string> roles, contents;
    try {
        json j = json::parse(messages_json);
        for (auto & m : j) {
            roles.push_back(m.value("role", "user"));
            contents.push_back(m.value("content", ""));
        }
    } catch (...) {
        return -3;
    }
    std::vector<llama_chat_message> msgs;
    for (size_t i = 0; i < roles.size(); ++i) msgs.push_back({ roles[i].c_str(), contents[i].c_str() });
    const char * tmpl = llama_model_chat_template(e->model, nullptr);
    std::vector<char> buf(16384);
    int n = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, buf.data(), (int) buf.size());
    if (n > (int) buf.size()) {
        buf.resize(n + 1);
        n = llama_chat_apply_template(tmpl, msgs.data(), msgs.size(), true, buf.data(), (int) buf.size());
    }
    std::string prompt;
    if (n < 0) {
        for (size_t i = 0; i < roles.size(); ++i) prompt += roles[i] + ": " + contents[i] + "\n";
        prompt += "assistant: ";
    } else {
        prompt.assign(buf.data(), n);
    }
    return generate(e, prompt, true, gp, cb, user);
}

int32_t shepherd_kv_save(shepherd_engine * e, const char * path) {
    if (!e || !path) return -1;
    std::lock_guard<std::mutex> lk(e->gen_m);
    return llama_state_seq_save_file(e->ctx, path, 0, e->hist.data(), e->hist.size()) > 0 ? 0 : -1;
}

int32_t shepherd_kv_load(shepherd_engine * e, const char * path) {
    if (!e || !path) return -1;
    std::lock_guard<std::mutex> lk(e->gen_m);
    std::vector<llama_token> toks(e->n_ctx);
    size_t n = 0;
    llama_memory_seq_rm(llama_get_memory(e->ctx), 0, -1, -1);
    if (llama_state_seq_load_file(e->ctx, path, 0, toks.data(), toks.size(), &n) == 0) {
        e->hist.clear();
        return -1;
    }
    toks.resize(n);
    e->hist = toks;
    if (e->dctx) {
        llama_memory_seq_rm(llama_get_memory(e->dctx), 0, -1, -1);
        e->dhist.clear();
    }
    return 0;
}

void shepherd_stats_reset(shepherd_engine * e) {
    if (!e) return;
    std::lock_guard<std::mutex> sl(e->store.stats_m);
    e->store.stats = shepherd::Stats{};
    e->peak_rss = rss_bytes();
}

size_t shepherd_stats_json(shepherd_engine * e, char * buf, size_t len) {
    if (!e) return 0;
    json j;
    j["streaming"] = e->streaming;
    if (!e->stream_note.empty()) j["note"] = e->stream_note;
    j["prompt_tokens"] = e->n_prompt;
    j["prompt_reused"] = e->n_prompt_reused;
    j["prompt_ms"] = e->prompt_ms;
    j["gen_tokens"] = e->n_gen;
    j["gen_ms"] = e->gen_ms;
    j["tokens_per_sec"] = e->gen_ms > 0 ? e->n_gen * 1000.0 / e->gen_ms : 0.0;
    j["rss_bytes"] = rss_bytes();
    j["peak_rss_bytes"] = e->peak_rss;
    j["speculative"] = e->dctx != nullptr;
    if (e->dctx) {
        j["spec_drafted"] = e->spec_drafted;
        j["spec_accepted"] = e->spec_accepted;
        j["spec_steps"] = e->spec_steps;
    }
    if (e->streaming) {
        shepherd::Stats s;
        {
            std::lock_guard<std::mutex> sl(e->store.stats_m);
            s = e->store.stats;
        }
        j["split_layout"] = e->store.split_layout();
        j["budget_bytes"] = e->budget;
        j["fixed_bytes"] = e->fixed_bytes;
        j["cache_capacity_bytes"] = e->store.capacity();
        j["cache_bytes"] = e->store.cached_bytes();
        j["streamed_bytes_total"] = e->store.stream_bytes_total();
        j["hot_bytes"] = e->store.hot_bytes();
        j["lookups"] = s.lookups;
        j["hot_lookups"] = s.hot_lookups;
        j["cache_hit_rate"] = s.lookups ? (double) s.hits / s.lookups : 0.0;
        j["late_prefetch"] = s.late;
        j["misses"] = s.misses;
        j["prefetch_issued"] = s.prefetch_issued;
        j["prefetch_used"] = s.prefetch_used;
        j["prefetch_wasted"] = s.prefetch_wasted;
        j["prediction_accuracy"] = s.pred_total ? (double) s.pred_correct / s.pred_total : 0.0;
        j["bytes_demand"] = s.bytes_demand;
        j["bytes_prefetch"] = s.bytes_prefetch;
        j["io_wait_ms"] = s.io_wait_us / 1000.0;
        j["evictions"] = s.evictions;
    }
    if (e->profiling) {
        j["profiled_tokens"] = e->profiled_tokens;
    }
    const std::string out = j.dump();
    if (buf && len) {
        snprintf(buf, len, "%s", out.c_str());
    }
    return out.size();
}

// ---- profiling & tooling hooks (used by tools/, not by the app) ----
extern "C" void shepherd_profile_enable(shepherd_engine * e, int on) { if (e) e->profiling = on != 0; }
extern "C" void shepherd_drop_cache(shepherd_engine * e) { if (e && e->streaming) e->store.drop_all_cached(); }
extern "C" llama_context * shepherd_llama_context(shepherd_engine * e) { return e ? e->ctx : nullptr; }
extern "C" llama_model * shepherd_llama_model(shepherd_engine * e) { return e ? e->model : nullptr; }

// profile JSON: {"model":..., "n_layer":..,"n_expert":..,"n_expert_used":..,"tokens":..,"counts":[[...]...]}
extern "C" int shepherd_profile_write(shepherd_engine * e, const char * path, const char * corpus_note) {
    if (!e || !path) return -1;
    json j;
    j["model"] = e->model_path;
    j["n_layer"] = e->n_layer;
    j["n_expert"] = e->n_expert;
    j["n_expert_used"] = e->n_expert_used;
    j["tokens"] = e->profiled_tokens;
    j["corpus"] = corpus_note ? corpus_note : "";
    j["counts"] = e->counts;
    std::ofstream f(path);
    f << j.dump();
    return f ? 0 : -1;
}
