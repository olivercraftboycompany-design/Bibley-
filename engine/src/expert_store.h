// Shepherd expert store: residency of routed experts (LRU expert cache over the model file on flash),
// demand reads, lookahead prefetch and memory-pressure shrinking.
#pragma once

#include <atomic>
#include <chrono>
#include <condition_variable>
#include <cstdint>
#include <deque>
#include <mutex>
#include <string>
#include <thread>
#include <vector>

struct ggml_tensor;
struct llama_model;

namespace shepherd {

// one flash-bandwidth budget shared by every reader (models a single storage device)
class Throttle {
public:
    void set_gbps(double gbps) { bps_ = gbps > 0 ? gbps * 1e9 : 0; }
    // blocks the caller long enough that all reads together never exceed the bandwidth
    void account(size_t bytes, std::chrono::steady_clock::time_point started);
    double bps() const { return bps_; }
private:
    std::mutex m_;
    double bps_ = 0;
    std::chrono::steady_clock::time_point next_{};
};

struct Range {
    char *   addr = nullptr; // inside llama's mmap of the model file
    uint64_t off  = 0;       // file offset
    size_t   len  = 0;
};

struct ExpertState {
    uint8_t  resident = 0;
    uint8_t  pinned   = 0;
    uint8_t  inflight = 0;
    uint8_t  prefetched = 0; // read ahead and not used yet
    uint64_t last_use = 0;
};

struct LayerExperts {
    int il = -1;
    int n_hot = 0;                         // hot experts in the resident hot tensors (Shepherd layout), router ids [0, n_hot)
    int n_stream = 0;                      // streamed experts, router ids [n_hot, n_hot + n_stream)
    std::vector<ggml_tensor *> stream_t;   // the tensors of the streamed experts (gate, up, down or gate_up, down)
    std::vector<uint64_t> stream_off;      // their file offsets
    std::vector<ExpertState> st;           // per streamed expert
    size_t expert_bytes = 0;               // bytes of one streamed expert over all its tensors
    // lookahead predictor: router of this layer, applied to the previous layer's normalized hidden state
    std::vector<float> router;             // [n_expert][n_embd]
    std::vector<float> norm_w;             // ffn_norm weight [n_embd]
    std::vector<float> mask;               // [n_expert] 0 or -inf
    std::vector<int>   predicted;          // predicted router ids for the coming token
};

struct Stats {
    uint64_t lookups = 0, hits = 0, late = 0, misses = 0;           // streamed-expert lookups at routing time
    uint64_t hot_lookups = 0;                                       // lookups that went to the resident hot tensors
    uint64_t prefetch_issued = 0, prefetch_used = 0, prefetch_wasted = 0;
    uint64_t pred_total = 0, pred_correct = 0;                      // top-k prediction accuracy over all routed experts
    uint64_t bytes_demand = 0, bytes_prefetch = 0, evictions = 0;
    uint64_t io_wait_us = 0;                                        // time the forward pass waited for expert reads
    uint64_t tokens = 0;
};

class ExpertStore {
public:
    ~ExpertStore();

    // returns false (with reason) if the model cannot be streamed; the engine then runs on plain mmap
    bool init(const llama_model * model, const std::string & path, int n_expert_used, int io_threads, std::string & why);

    void set_capacity(size_t bytes);           // expert cache size (streamed experts only)
    size_t capacity() const { return capacity_; }
    size_t cached_bytes() const { return cached_; }
    size_t stream_bytes_total() const { return stream_total_; }
    size_t hot_bytes() const { return hot_total_; }
    size_t file_bytes() const { return file_size_; }
    size_t expert_bytes_min_working_set() const;
    void set_throttle(double gbps) { throttle_.set_gbps(gbps); }
    void set_prefetch(bool on, int extra) { prefetch_ = on; extra_ = extra; }

    // the forward pass reached the routing of layer il: make sure the selected experts are resident (blocks)
    void on_routed(int il, const int32_t * ids, int64_t n_ids, int n_tokens);
    // the forward pass produced the normalized hidden state of layer il (router input): predict and prefetch layer il + 1
    void on_hidden(int il, const float * h, int n_embd, int n_tokens);

    // pin the hottest experts (plain models with a profile): counts[il][router id]
    void pin_from_profile(const std::vector<std::vector<double>> & counts, double share);
    void trim(int level);                      // memory pressure
    void warm_hot();                           // read the resident hot experts once (they stay in RAM)
    void drop_all_cached();                    // evict every unpinned expert (benchmarks start cold)

    Stats stats;
    std::mutex stats_m;
    int n_layers_moe() const { return (int) layers_.size(); }
    bool split_layout() const { return split_; }

private:
    struct Job { int li; int e; bool prefetch; };
    void worker();
    void read_expert(int li, int e, bool prefetch);
    void evict_for(size_t need, int protect_li, uint64_t older_than = UINT64_MAX);
    void evict_one(int li, int e);
    std::vector<Range> ranges_of(int li, int e) const;
    int layer_index(int il) const { return il >= 0 && il < (int) by_il_.size() ? by_il_[il] : -1; }

    std::vector<LayerExperts> layers_;
    std::vector<int> by_il_;
    int fd_ = -1;
    size_t file_size_ = 0, capacity_ = 0, cached_ = 0, stream_total_ = 0, hot_total_ = 0;
    uint64_t tick_ = 0;
    uint64_t token_tick_[2] = { 0, 0 }; // tick at the start of the current and the previous token
    bool split_ = false, prefetch_ = true;
    int extra_ = 2, n_used_ = 8, n_embd_ = 0;
    Throttle throttle_;

    std::mutex m_;                   // guards residency state and the job queue
    std::condition_variable cv_job_, cv_done_;
    std::deque<Job> jobs_;
    std::vector<std::thread> threads_;
    bool quit_ = false;
};

} // namespace shepherd
