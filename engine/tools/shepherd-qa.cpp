// shepherd-qa: multiple-choice Bible QA by log-likelihood. Each choice is scored by the mean log-probability of its
// tokens after "Question: ...\nAnswer:"; the best-scoring choice is the model's answer.
//   shepherd-qa -m model.gguf -q eval/bible_qa.json
// Prints {"accuracy":..,"n":..,"mean_logprob_correct":..,"answers":[...]}
#include "shepherd.h"
#include "llama.h"

#include <nlohmann/json.hpp>

#include <cmath>
#include <cstdio>
#include <fstream>
#include <string>
#include <vector>

extern "C" llama_context * shepherd_llama_context(shepherd_engine * e);
extern "C" llama_model *   shepherd_llama_model(shepherd_engine * e);

using json = nlohmann::json;

static std::vector<llama_token> tok(const llama_vocab * v, const std::string & s, bool bos) {
    std::vector<llama_token> t(s.size() + 8);
    int n = llama_tokenize(v, s.c_str(), (int) s.size(), t.data(), (int) t.size(), bos, false);
    if (n < 0) { t.resize(-n); n = llama_tokenize(v, s.c_str(), (int) s.size(), t.data(), (int) t.size(), bos, false); }
    t.resize(std::max(0, n));
    return t;
}

int main(int argc, char ** argv) {
    shepherd_params p = shepherd_default_params();
    p.streaming = 0;
    p.n_ctx = 512;
    p.kv_type = SHEPHERD_KV_F16;
    std::string qpath;
    for (int i = 1; i < argc; ++i) {
        std::string a = argv[i];
        auto next = [&]() -> const char * { return i + 1 < argc ? argv[++i] : ""; };
        if (a == "-m") p.model_path = next();
        else if (a == "-q") qpath = next();
        else if (a == "-t") p.n_threads = atoi(next());
        else if (a == "--stream") p.streaming = 1;
        else { fprintf(stderr, "unknown arg %s\n", a.c_str()); return 1; }
    }
    std::ifstream f(qpath);
    if (!p.model_path || !f) { fprintf(stderr, "need -m model -q questions.json\n"); return 1; }
    json qs = json::parse(f);
    char err[256] = {0};
    shepherd_engine * e = shepherd_open(&p, err, sizeof(err));
    if (!e) { fprintf(stderr, "open failed: %s\n", err); return 1; }
    llama_context * ctx = shepherd_llama_context(e);
    const llama_vocab * v = llama_model_get_vocab(shepherd_llama_model(e));
    const int nv = llama_vocab_n_tokens(v);
    llama_batch_ext * b = llama_batch_ext_init(ctx);
    int correct = 0, n = 0;
    double lp_correct = 0;
    json answers = json::array();
    for (auto & q : qs) {
        const std::string prefix = "Question: " + q["q"].get<std::string>() + "\nAnswer:";
        const auto pt = tok(v, prefix, true);
        int best = -1;
        double best_s = -1e30;
        std::vector<double> scores;
        for (auto & c : q["choices"]) {
            const auto full = tok(v, prefix + " " + c.get<std::string>(), true);
            size_t start = 0;
            while (start < pt.size() && start < full.size() && pt[start] == full[start]) start++;
            llama_memory_seq_rm(llama_get_memory(ctx), 0, -1, -1);
            llama_batch_ext_clear(b);
            for (size_t i = 0; i < full.size(); ++i) {
                const int idx = llama_batch_ext_add_token(b, 0, full[i]);
                const llama_pos pos = (llama_pos) i;
                llama_batch_ext_set_pos(b, idx, &pos);
                llama_batch_ext_set_output_logits(b, idx, i + 1 >= start);
            }
            if (llama_process(ctx, LLAMA_PROCESS_TYPE_DECODE, b) != 0) { fprintf(stderr, "decode failed\n"); return 1; }
            double s = 0;
            int cnt = 0;
            for (size_t i = start; i < full.size(); ++i) {
                const float * lg = llama_get_logits_ith(ctx, (int) i - 1);
                double mx = lg[0];
                for (int k = 1; k < nv; ++k) mx = std::max(mx, (double) lg[k]);
                double z = 0;
                for (int k = 0; k < nv; ++k) z += std::exp(lg[k] - mx);
                s += lg[full[i]] - mx - std::log(z);
                cnt++;
            }
            const double avg = cnt ? s / cnt : -1e30;
            scores.push_back(avg);
            if (avg > best_s) { best_s = avg; best = (int) scores.size() - 1; }
        }
        const int ans = q["answer"].get<int>();
        correct += best == ans;
        lp_correct += scores[ans];
        n++;
        answers.push_back(best);
    }
    json out;
    out["n"] = n;
    out["accuracy"] = n ? (double) correct / n : 0;
    out["mean_logprob_correct"] = n ? lp_correct / n : 0;
    out["answers"] = answers;
    printf("%s\n", out.dump().c_str());
    llama_batch_ext_free(b);
    shepherd_close(e);
    return 0;
}
