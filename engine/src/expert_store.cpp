// Shepherd expert store, see expert_store.h
#include "expert_store.h"

#include "ggml.h"
#include "gguf.h"

#include <algorithm>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <limits>
#include <unordered_map>
#include <utility>

#include <fcntl.h>
#include <sys/mman.h>
#include <sys/stat.h>
#include <unistd.h>

// llama.cpp internal (src/llama-model.h): the model's tensors by name
const std::vector<std::pair<std::string, ggml_tensor *>> & llama_internal_get_tensor_map(const llama_model * model);

namespace shepherd {

using clk = std::chrono::steady_clock;

static size_t page_size() {
    static size_t ps = (size_t) sysconf(_SC_PAGESIZE);
    return ps;
}

void Throttle::account(size_t bytes, clk::time_point started) {
    if (bps_ <= 0) {
        return;
    }
    clk::time_point end;
    {
        std::lock_guard<std::mutex> lk(m_);
        const auto dur = std::chrono::duration_cast<clk::duration>(std::chrono::duration<double>(bytes / bps_));
        const auto start = std::max(next_, started);
        end = start + dur;
        next_ = end;
    }
    std::this_thread::sleep_until(end);
}

ExpertStore::~ExpertStore() {
    {
        std::lock_guard<std::mutex> lk(m_);
        quit_ = true;
    }
    cv_job_.notify_all();
    for (auto & t : threads_) {
        t.join();
    }
    if (fd_ >= 0) {
        close(fd_);
    }
}

static std::vector<float> to_f32(const ggml_tensor * t) {
    const int64_t n = ggml_nelements(t);
    std::vector<float> out((size_t) n);
    if (t->type == GGML_TYPE_F32) {
        memcpy(out.data(), t->data, n * sizeof(float));
    } else {
        const auto * tr = ggml_get_type_traits(t->type);
        if (!tr->to_float) {
            return {};
        }
        // rows are contiguous for weights
        const int64_t ne0 = t->ne[0];
        const int64_t rows = n / ne0;
        for (int64_t r = 0; r < rows; ++r) {
            tr->to_float((const char *) t->data + r * t->nb[1], out.data() + r * ne0, ne0);
        }
    }
    return out;
}

bool ExpertStore::init(const llama_model * model, const std::string & path, int n_expert_used, int io_threads, std::string & why) {
    n_used_ = n_expert_used;
    const auto & tmap = llama_internal_get_tensor_map(model);
    std::unordered_map<std::string, ggml_tensor *> by_name;
    for (const auto & kv : tmap) {
        by_name[kv.first] = kv.second;
    }

    gguf_init_params gp = { /*no_alloc*/ true, /*ctx*/ nullptr };
    gguf_context * g = gguf_init_from_file(path.c_str(), gp);
    if (!g) {
        why = "cannot read GGUF header";
        return false;
    }
    const size_t data_off = gguf_get_data_offset(g);
    auto file_off = [&](const std::string & name) -> int64_t {
        const int64_t tid = gguf_find_tensor(g, name.c_str());
        return tid < 0 ? -1 : (int64_t) (data_off + gguf_get_tensor_offset(g, tid));
    };
    split_ = gguf_find_key(g, "shepherd.layout") >= 0;

    fd_ = open(path.c_str(), O_RDONLY);
    if (fd_ < 0) {
        gguf_free(g);
        why = "cannot open model file";
        return false;
    }
    struct stat sb;
    fstat(fd_, &sb);
    file_size_ = (size_t) sb.st_size;

    char nm[128];
    for (int il = 0; il < 1024; ++il) {
        snprintf(nm, sizeof(nm), "blk.%d.ffn_down_exps.weight", il);
        auto it_down = by_name.find(nm);
        if (it_down == by_name.end()) {
            snprintf(nm, sizeof(nm), "blk.%d.attn_norm.weight", il);
            if (by_name.find(nm) == by_name.end() && il > 0) {
                break; // past the last layer
            }
            continue;
        }
        LayerExperts L;
        L.il = il;
        const char * kinds[] = { "gate", "up", "gate_up", "down" };
        const char * suffix = split_ ? "cold.weight" : "weight";
        ggml_tensor * hot_down = it_down->second;
        for (const char * k : kinds) {
            snprintf(nm, sizeof(nm), "blk.%d.ffn_%s_exps.%s", il, k, suffix);
            auto it = by_name.find(nm);
            if (it == by_name.end()) {
                continue;
            }
            ggml_tensor * t = it->second;
            if (!t->data || !t->buffer || file_off(nm) < 0) {
                gguf_free(g);
                why = std::string("tensor not memory-mapped: ") + nm;
                return false;
            }
            L.stream_t.push_back(t);
            L.expert_bytes += t->nb[2];
            L.n_stream = (int) t->ne[2];
        }
        if (split_) {
            L.n_hot = (int) hot_down->ne[2];
            for (const char * k : kinds) {
                snprintf(nm, sizeof(nm), "blk.%d.ffn_%s_exps.weight", il, k);
                auto it = by_name.find(nm);
                if (it != by_name.end()) {
                    hot_total_ += ggml_nbytes(it->second);
                }
            }
        }
        if (L.stream_t.empty()) {
            continue;
        }
        L.st.resize(L.n_stream);
        stream_total_ += L.expert_bytes * L.n_stream;

        snprintf(nm, sizeof(nm), "blk.%d.ffn_gate_inp.weight", il);
        auto itr = by_name.find(nm);
        if (itr != by_name.end()) {
            L.router = to_f32(itr->second);
            n_embd_ = (int) itr->second->ne[0];
        }
        snprintf(nm, sizeof(nm), "blk.%d.ffn_norm.weight", il);
        auto itn = by_name.find(nm);
        if (itn != by_name.end()) {
            L.norm_w = to_f32(itn->second);
        }
        snprintf(nm, sizeof(nm), "blk.%d.ffn_gate_inp.mask", il);
        auto itm = by_name.find(nm);
        if (itm != by_name.end()) {
            L.mask = to_f32(itm->second);
        }
        layers_.push_back(std::move(L));
    }
    // file offsets of every streamed tensor, and check that the tensor data really is the mapped file
    for (auto & L : layers_) {
        for (ggml_tensor * t : L.stream_t) {
            const int64_t off = file_off(ggml_get_name(t));
            char a[64], b[64];
            const size_t n = std::min<size_t>(64, ggml_nbytes(t));
            if (pread(fd_, a, n, off) != (ssize_t) n) {
                gguf_free(g);
                why = "short read";
                return false;
            }
            memcpy(b, t->data, n);
            if (memcmp(a, b, n) != 0) {
                gguf_free(g);
                why = std::string("tensor data is not the mapped file (repacked?): ") + ggml_get_name(t);
                return false;
            }
            L.stream_off.push_back((uint64_t) off);
        }
    }
    gguf_free(g);
    if (layers_.empty()) {
        why = "no routed experts found (not a MoE model?)";
        return false;
    }
    int max_il = 0;
    for (auto & L : layers_) {
        max_il = std::max(max_il, L.il);
    }
    by_il_.assign(max_il + 1, -1);
    for (int i = 0; i < (int) layers_.size(); ++i) {
        by_il_[layers_[i].il] = i;
    }
    // the kernel must not read ahead around expert faults: neighbours are other experts
    for (auto & L : layers_) {
        for (ggml_tensor * t : L.stream_t) {
            const size_t ps = page_size();
            uintptr_t a = (uintptr_t) t->data & ~(ps - 1);
            madvise((void *) a, ggml_nbytes(t) + ((uintptr_t) t->data - a), MADV_RANDOM);
        }
    }
    for (int i = 0; i < std::max(1, io_threads); ++i) {
        threads_.emplace_back([this] { worker(); });
    }
    return true;
}

size_t ExpertStore::expert_bytes_min_working_set() const {
    size_t s = 0;
    for (const auto & L : layers_) {
        s += L.expert_bytes * std::min(n_used_ + extra_, L.n_stream);
    }
    return s;
}

std::vector<Range> ExpertStore::ranges_of(int li, int e) const {
    const auto & L = layers_[li];
    std::vector<Range> r;
    for (size_t i = 0; i < L.stream_t.size(); ++i) {
        const ggml_tensor * t = L.stream_t[i];
        Range x;
        x.addr = (char *) t->data + e * t->nb[2];
        x.off  = L.stream_off[i] + e * t->nb[2];
        x.len  = t->nb[2];
        r.push_back(x);
    }
    return r;
}

void ExpertStore::set_capacity(size_t bytes) {
    std::unique_lock<std::mutex> lk(m_);
    capacity_ = std::max(bytes, expert_bytes_min_working_set());
    if (cached_ > capacity_) {
        evict_for(0, -1);
    }
}

// caller holds m_
void ExpertStore::evict_one(int li, int e) {
    auto & s = layers_[li].st[e];
    for (const auto & r : ranges_of(li, e)) {
        const size_t ps = page_size();
        uintptr_t a = ((uintptr_t) r.addr + ps - 1) & ~(ps - 1);
        uintptr_t b = ((uintptr_t) r.addr + r.len) & ~(ps - 1);
        if (b > a) {
            madvise((void *) a, b - a, MADV_DONTNEED);
            const uint64_t fo = r.off + (a - (uintptr_t) r.addr);
            posix_fadvise(fd_, (off_t) fo, (off_t) (b - a), POSIX_FADV_DONTNEED);
        }
    }
    if (s.prefetched) {
        std::lock_guard<std::mutex> sl(stats_m);
        stats.prefetch_wasted++;
    }
    s.resident = 0;
    s.prefetched = 0;
    cached_ -= layers_[li].expert_bytes;
    std::lock_guard<std::mutex> sl(stats_m);
    stats.evictions++;
}

// caller holds m_: make room for `need` more bytes, never evicting pinned, in-flight or the protected layer's experts
void ExpertStore::evict_for(size_t need, int protect_li, uint64_t older_than) {
    while (cached_ + need > capacity_) {
        int bl = -1, be = -1;
        uint64_t best = std::numeric_limits<uint64_t>::max();
        for (int li = 0; li < (int) layers_.size(); ++li) {
            if (li == protect_li) {
                continue;
            }
            auto & L = layers_[li];
            for (int e = 0; e < L.n_stream; ++e) {
                const auto & s = L.st[e];
                if (s.resident && !s.pinned && !s.inflight && s.last_use < best && s.last_use < older_than) {
                    best = s.last_use;
                    bl = li;
                    be = e;
                }
            }
        }
        if (bl < 0) {
            break; // everything left is pinned or in use
        }
        evict_one(bl, be);
    }
}

void ExpertStore::read_expert(int li, int e, bool prefetch) {
    static thread_local std::vector<char> buf(4u << 20);
    const auto t0 = clk::now();
    size_t total = 0;
    for (const auto & r : ranges_of(li, e)) {
        const size_t ps = page_size();
        uint64_t a = r.off & ~(uint64_t) (ps - 1);
        uint64_t b = std::min<uint64_t>((r.off + r.len + ps - 1) & ~(uint64_t) (ps - 1), file_size_);
        while (a < b) {
            const size_t n = (size_t) std::min<uint64_t>(buf.size(), b - a);
            const ssize_t got = pread(fd_, buf.data(), n, (off_t) a);
            if (got <= 0) {
                break;
            }
            a += (uint64_t) got;
            total += (size_t) got;
        }
    }
    throttle_.account(total, t0);
    std::lock_guard<std::mutex> sl(stats_m);
    (prefetch ? stats.bytes_prefetch : stats.bytes_demand) += total;
}

void ExpertStore::worker() {
    for (;;) {
        Job j;
        {
            std::unique_lock<std::mutex> lk(m_);
            cv_job_.wait(lk, [&] { return quit_ || !jobs_.empty(); });
            if (quit_) {
                return;
            }
            j = jobs_.front();
            jobs_.pop_front();
        }
        read_expert(j.li, j.e, j.prefetch);
        {
            std::lock_guard<std::mutex> lk(m_);
            auto & s = layers_[j.li].st[j.e];
            s.inflight = 0;
            s.resident = 1;
            s.prefetched = j.prefetch ? 1 : 0;
            s.last_use = ++tick_;
        }
        cv_done_.notify_all();
    }
}

void ExpertStore::on_routed(int il, const int32_t * ids, int64_t n_ids, int n_tokens) {
    const int li = layer_index(il);
    if (li < 0) {
        return;
    }
    auto & L = layers_[li];
    std::vector<int> need;
    std::vector<uint8_t> seen(L.n_hot + L.n_stream, 0);
    uint64_t hot = 0, lookups = 0, hits = 0, late = 0, misses = 0, pf_used = 0;
    uint64_t pred_total = 0, pred_ok = 0;
    if (n_tokens == 1 && !L.predicted.empty()) {
        for (int64_t i = 0; i < n_ids; ++i) {
            pred_total++;
            if (std::find(L.predicted.begin(), L.predicted.end(), ids[i]) != L.predicted.end()) {
                pred_ok++;
            }
        }
    }
    L.predicted.clear();

    const auto t0 = clk::now();
    {
        std::unique_lock<std::mutex> lk(m_);
        if (li == 0) {
            token_tick_[1] = token_tick_[0];
            token_tick_[0] = tick_ + 1; // experts used from here on belong to this token
        }
        for (int64_t i = 0; i < n_ids; ++i) {
            const int id = ids[i];
            if (id < 0 || id >= (int) seen.size() || seen[id]) {
                continue;
            }
            seen[id] = 1;
            if (id < L.n_hot) {
                hot++;
                continue;
            }
            const int e = id - L.n_hot;
            auto & s = L.st[e];
            lookups++;
            if (s.resident) {
                hits++;
                if (s.prefetched) {
                    pf_used++;
                    s.prefetched = 0;
                }
                s.last_use = ++tick_;
            } else if (s.inflight) {
                late++;
                need.push_back(e);
            } else {
                misses++;
                evict_for(L.expert_bytes, li);
                s.inflight = 1;
                cached_ += L.expert_bytes;
                jobs_.push_front({ li, e, false }); // demand reads go before prefetches
                need.push_back(e);
            }
        }
        if (!need.empty()) {
            cv_job_.notify_all();
            cv_done_.wait(lk, [&] {
                for (int e : need) {
                    if (L.st[e].inflight) {
                        return false;
                    }
                }
                return true;
            });
            for (int e : need) {
                auto & s = L.st[e];
                if (s.prefetched) {
                    pf_used++;
                    s.prefetched = 0;
                }
                s.last_use = ++tick_;
            }
        }
    }
    const uint64_t waited = (uint64_t) std::chrono::duration_cast<std::chrono::microseconds>(clk::now() - t0).count();
    std::lock_guard<std::mutex> sl(stats_m);
    stats.hot_lookups += hot;
    stats.lookups += lookups;
    stats.hits += hits;
    stats.late += late;
    stats.misses += misses;
    stats.prefetch_used += pf_used;
    stats.pred_total += pred_total;
    stats.pred_correct += pred_ok;
    if (!need.empty()) {
        stats.io_wait_us += waited;
    }
}

void ExpertStore::on_hidden(int il, const float * h, int n_embd, int n_tokens) {
    if (!prefetch_ || n_tokens != 1) {
        return;
    }
    const int li = layer_index(il);
    if (li < 0 || li + 1 >= (int) layers_.size()) {
        return;
    }
    auto & C = layers_[li];
    auto & N = layers_[li + 1];
    if (N.router.empty() || n_embd != n_embd_) {
        return;
    }
    const int n_expert = (int) (N.router.size() / n_embd);
    // re-normalize with the next layer's ffn_norm weight: h = rmsnorm(x) * w_cur  ->  rmsnorm(x) * w_next
    std::vector<float> x(h, h + n_embd);
    if (!C.norm_w.empty() && !N.norm_w.empty()) {
        for (int i = 0; i < n_embd; ++i) {
            const float wc = C.norm_w[i];
            x[i] = std::fabs(wc) > 1e-6f ? x[i] / wc * N.norm_w[i] : 0.0f;
        }
    }
    std::vector<std::pair<float, int>> sc(n_expert);
    for (int e = 0; e < n_expert; ++e) {
        const float * w = N.router.data() + (size_t) e * n_embd;
        float s = 0;
        for (int i = 0; i < n_embd; ++i) {
            s += w[i] * x[i];
        }
        if (!N.mask.empty()) {
            s += N.mask[e];
        }
        sc[e] = { s, e };
    }
    const int k = std::min(n_expert, n_used_ + extra_);
    std::partial_sort(sc.begin(), sc.begin() + k, sc.end(), [](auto & a, auto & b) { return a.first > b.first; });
    N.predicted.clear();
    for (int i = 0; i < std::min(k, n_used_); ++i) {
        N.predicted.push_back(sc[i].second);
    }
    uint64_t issued = 0;
    {
        std::lock_guard<std::mutex> lk(m_);
        for (int i = 0; i < k; ++i) {
            const int id = sc[i].second;
            if (id < N.n_hot) {
                continue;
            }
            const int e = id - N.n_hot;
            if (e >= N.n_stream) {
                continue;
            }
            auto & s = N.st[e];
            if (s.resident || s.inflight) {
                if (s.resident) {
                    s.last_use = ++tick_; // keep the predicted experts warm
                }
                continue;
            }
            if (cached_ + N.expert_bytes > capacity_) {
                // a prefetch may only push out experts that neither this token nor the previous one used:
                // with a small cache, evicting the working set costs more reads than the prefetch saves
                evict_for(N.expert_bytes, li + 1, token_tick_[1]);
                if (cached_ + N.expert_bytes > capacity_) {
                    break;
                }
            }
            s.inflight = 1;
            cached_ += N.expert_bytes;
            jobs_.push_back({ li + 1, e, true });
            issued++;
        }
    }
    if (issued) {
        cv_job_.notify_all();
        std::lock_guard<std::mutex> sl(stats_m);
        stats.prefetch_issued += issued;
    }
}

void ExpertStore::pin_from_profile(const std::vector<std::vector<double>> & counts, double share) {
    std::vector<std::tuple<double, int, int>> all;
    for (int li = 0; li < (int) layers_.size(); ++li) {
        const auto & L = layers_[li];
        if (L.il >= (int) counts.size()) {
            continue;
        }
        for (int e = 0; e < L.n_stream; ++e) {
            const int id = e + L.n_hot;
            if (id < (int) counts[L.il].size()) {
                all.emplace_back(counts[L.il][id], li, e);
            }
        }
    }
    std::sort(all.begin(), all.end(), [](auto & a, auto & b) { return std::get<0>(a) > std::get<0>(b); });
    std::vector<std::pair<int, int>> to_read;
    {
        std::lock_guard<std::mutex> lk(m_);
        size_t budget = (size_t) (capacity_ * share), used = 0;
        for (auto & t : all) {
            const int li = std::get<1>(t), e = std::get<2>(t);
            auto & L = layers_[li];
            if (used + L.expert_bytes > budget) {
                break;
            }
            used += L.expert_bytes;
            L.st[e].pinned = 1;
            if (!L.st[e].resident) {
                to_read.emplace_back(li, e);
            }
        }
    }
    for (auto & p : to_read) {
        read_expert(p.first, p.second, true);
        std::lock_guard<std::mutex> lk(m_);
        auto & s = layers_[p.first].st[p.second];
        s.resident = 1;
        cached_ += layers_[p.first].expert_bytes;
    }
    std::lock_guard<std::mutex> sl(stats_m);
    stats.bytes_prefetch = 0;
}

void ExpertStore::warm_hot() {
    // hot experts and dense weights are faulted in by the first forward pass; nothing to do for now
}

void ExpertStore::trim(int level) {
    std::lock_guard<std::mutex> lk(m_);
    if (level >= 2) {
        const size_t keep = capacity_;
        capacity_ = expert_bytes_min_working_set();
        evict_for(0, -1);
        capacity_ = std::max(keep / 2, capacity_);
    } else if (level == 1) {
        capacity_ = std::max(capacity_ / 2, expert_bytes_min_working_set());
        evict_for(0, -1);
    }
}

void ExpertStore::drop_all_cached() {
    std::lock_guard<std::mutex> lk(m_);
    for (int li = 0; li < (int) layers_.size(); ++li) {
        auto & L = layers_[li];
        for (int e = 0; e < L.n_stream; ++e) {
            if (L.st[e].resident && !L.st[e].pinned && !L.st[e].inflight) {
                evict_one(li, e);
            }
        }
    }
    // also drop pages of never-tracked experts that the kernel may hold
    for (int li = 0; li < (int) layers_.size(); ++li) {
        auto & L = layers_[li];
        for (int e = 0; e < L.n_stream; ++e) {
            if (!L.st[e].resident) {
                for (const auto & r : ranges_of(li, e)) {
                    const size_t ps = page_size();
                    uintptr_t a = ((uintptr_t) r.addr + ps - 1) & ~(ps - 1);
                    uintptr_t b = ((uintptr_t) r.addr + r.len) & ~(ps - 1);
                    if (b > a) {
                        madvise((void *) a, b - a, MADV_DONTNEED);
                        posix_fadvise(fd_, (off_t) (r.off + (a - (uintptr_t) r.addr)), (off_t) (b - a), POSIX_FADV_DONTNEED);
                    }
                }
            }
        }
    }
    std::lock_guard<std::mutex> sl(stats_m);
    stats.evictions = 0;
    stats.prefetch_wasted = 0;
}

} // namespace shepherd
