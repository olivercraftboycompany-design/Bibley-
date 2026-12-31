// shepherd-bench: decode benchmark of the Shepherd engine (streaming, RAM budget, flash-bandwidth throttle, prefetch, draft).
// Prints one JSON object with the engine stats.
//   shepherd-bench -m model.gguf [-d draft.gguf] [--budget-mb N] [--gbps X] [--no-prefetch] [--no-stream]
//                  [--kv f16|q8|q4] [-c ctx] [-n tokens] [-t threads] [-p prompt | -f prompt.txt] [--profile p.json] [--temp T]
#include "shepherd.h"

#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <sstream>
#include <string>

extern "C" void shepherd_drop_cache(shepherd_engine * e);

static std::string g_text;
static bool g_echo = false;
static int on_tok(const char * piece, void *) {
    g_text += piece;
    if (g_echo) fputs(piece, stderr);
    return 0;
}

int main(int argc, char ** argv) {
    shepherd_params p = shepherd_default_params();
    shepherd_gen_params g = shepherd_default_gen_params();
    g.max_tokens = 64;
    g.temperature = 0.0f;
    std::string prompt = "In the beginning God created the heaven and the earth. Explain what this verse teaches about God.";
    std::string label, out_path;
    bool echo = false, chat = true, drop = true;
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        auto next = [&]() -> const char * { return i + 1 < argc ? argv[++i] : ""; };
        if (a == "-m") p.model_path = next();
        else if (a == "-d") p.draft_path = next();
        else if (a == "--profile") p.profile_path = next();
        else if (a == "--budget-mb") p.ram_budget_bytes = (int64_t) (atof(next()) * 1024 * 1024);
        else if (a == "--gbps") p.read_gbps = (float) atof(next());
        else if (a == "--no-prefetch") p.prefetch = 0;
        else if (a == "--extra") p.prefetch_extra = atoi(next());
        else if (a == "--no-stream") p.streaming = 0;
        else if (a == "--io-threads") p.io_threads = atoi(next());
        else if (a == "--n-draft") p.n_draft = atoi(next());
        else if (a == "--pin-share") p.pin_share = (float) atof(next());
        else if (a == "--kv") { std::string k = next(); p.kv_type = k == "f16" ? SHEPHERD_KV_F16 : k == "q4" ? SHEPHERD_KV_Q4_0 : SHEPHERD_KV_Q8_0; }
        else if (a == "-c") p.n_ctx = atoi(next());
        else if (a == "-t") p.n_threads = atoi(next());
        else if (a == "-n") g.max_tokens = atoi(next());
        else if (a == "--temp") g.temperature = (float) atof(next());
        else if (a == "--seed") g.seed = (uint32_t) atoi(next());
        else if (a == "-p") prompt = next();
        else if (a == "--raw") chat = false;
        else if (a == "-f") { std::ifstream f(next()); std::stringstream ss; ss << f.rdbuf(); prompt = ss.str(); }
        else if (a == "--label") label = next();
        else if (a == "--echo") echo = true;
        else if (a == "--out") out_path = next();
        else if (a == "--no-drop") drop = false;
        else { fprintf(stderr, "unknown arg %s\n", a.c_str()); return 1; }
    }
    if (!p.model_path) { fprintf(stderr, "need -m\n"); return 1; }
    char err[256] = {0};
    shepherd_engine * e = shepherd_open(&p, err, sizeof(err));
    if (!e) { fprintf(stderr, "open failed: %s\n", err); return 1; }
    if (drop) shepherd_drop_cache(e);
    shepherd_stats_reset(e);
    std::string msgs;
    {
        std::string esc;
        for (char c : prompt) {
            if (c == '"' || c == '\\') { esc += '\\'; esc += c; }
            else if (c == '\n') esc += "\\n";
            else if ((unsigned char) c < 0x20) esc += ' ';
            else esc += c;
        }
        msgs = "[{\"role\":\"user\",\"content\":\"" + esc + "\"}]";
    }
    g_echo = echo;
    const int n = chat ? shepherd_chat(e, msgs.c_str(), &g, on_tok, nullptr)
                       : shepherd_complete(e, prompt.c_str(), &g, on_tok, nullptr);
    if (!out_path.empty()) { std::ofstream o(out_path); o << g_text; }
    if (echo) fputs("\n", stderr);
    char buf[8192];
    shepherd_stats_json(e, buf, sizeof(buf));
    printf("{\"label\":\"%s\",\"generated\":%d,\"stats\":%s}\n", label.c_str(), n, buf);
    shepherd_close(e);
    return n < 0 ? 1 : 0;
}
