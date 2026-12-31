// shepherd-profile: run a MoE model over a text corpus and record how often each routed expert fires, per layer.
// Bible-domain profiling: feed it the Bible corpus + Bible Q&A (tools/make_bible_corpus.py) and pass the output to
// tools/shepherd_pack.py, which keeps the hot experts at higher precision and the cold ones at 2-3 bit.
//   shepherd-profile -m model.gguf -f corpus.txt -o profile.json [--chunk 1500] [--max-chunks N] [-t threads]
#include "shepherd.h"

#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

extern "C" void shepherd_profile_enable(shepherd_engine * e, int on);
extern "C" int  shepherd_profile_write(shepherd_engine * e, const char * path, const char * corpus_note);

int main(int argc, char ** argv) {
    shepherd_params p = shepherd_default_params();
    p.streaming = 0;
    p.n_ctx = 1024;
    p.kv_type = SHEPHERD_KV_F16;
    std::string corpus, out = "profile.json";
    size_t chunk = 1500;
    int max_chunks = 1 << 30;
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        auto next = [&]() -> const char * { return i + 1 < argc ? argv[++i] : ""; };
        if (a == "-m") p.model_path = next();
        else if (a == "-f") corpus = next();
        else if (a == "-o") out = next();
        else if (a == "--chunk") chunk = (size_t) atoi(next());
        else if (a == "--max-chunks") max_chunks = atoi(next());
        else if (a == "-t") p.n_threads = atoi(next());
        else { fprintf(stderr, "unknown arg %s\n", a.c_str()); return 1; }
    }
    std::ifstream f(corpus);
    if (!p.model_path || !f) { fprintf(stderr, "need -m model and -f corpus\n"); return 1; }
    std::stringstream ss; ss << f.rdbuf();
    const std::string text = ss.str();
    char err[256] = {0};
    shepherd_engine * e = shepherd_open(&p, err, sizeof(err));
    if (!e) { fprintf(stderr, "open failed: %s\n", err); return 1; }
    shepherd_profile_enable(e, 1);
    shepherd_gen_params g = shepherd_default_gen_params();
    g.max_tokens = 1;
    g.temperature = 0;
    size_t pos = 0;
    int n = 0;
    while (pos < text.size() && n < max_chunks) {
        size_t end = std::min(text.size(), pos + chunk);
        // cut at a line break when possible
        const size_t nl = text.rfind('\n', end);
        if (end < text.size() && nl != std::string::npos && nl > pos + chunk / 2) end = nl + 1;
        const std::string piece = text.substr(pos, end - pos);
        pos = end;
        shepherd_reset(e);
        if (shepherd_complete(e, piece.c_str(), &g, nullptr, nullptr) < 0) { fprintf(stderr, "decode failed\n"); break; }
        if (++n % 10 == 0) {
            char buf[1024];
            shepherd_stats_json(e, buf, sizeof(buf));
            fprintf(stderr, "chunk %d (%zu/%zu bytes) %s\n", n, pos, text.size(), buf);
            shepherd_profile_write(e, out.c_str(), corpus.c_str());
        }
    }
    shepherd_profile_write(e, out.c_str(), corpus.c_str());
    fprintf(stderr, "wrote %s after %d chunks\n", out.c_str(), n);
    shepherd_close(e);
    return 0;
}
