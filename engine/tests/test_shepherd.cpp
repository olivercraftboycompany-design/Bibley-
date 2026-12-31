// Shepherd unit tests (no model needed): flash-bandwidth throttle, device probes, parameter defaults.
#include "shepherd.h"
#include "expert_store.h"

#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <thread>
#include <vector>

static int fails = 0;
#define CHECK(c) do { if (!(c)) { fprintf(stderr, "FAIL %s:%d %s\n", __FILE__, __LINE__, #c); fails++; } } while (0)

int main() {
    // defaults keep the big model conservative
    shepherd_params p = shepherd_default_params();
    CHECK(p.streaming == 1 && p.prefetch == 1 && p.kv_type == SHEPHERD_KV_Q8_0 && p.n_ctx == 4096);
    CHECK(shepherd_open(&p, nullptr, 0) == nullptr); // no model path

    // throttle: 4 threads x 25 MB at 1 GB/s must take ~100 ms in total, not 25 ms
    shepherd::Throttle t;
    t.set_gbps(1.0);
    const auto t0 = std::chrono::steady_clock::now();
    std::vector<std::thread> th;
    for (int i = 0; i < 4; ++i) th.emplace_back([&] { t.account(25'000'000, std::chrono::steady_clock::now()); });
    for (auto & x : th) x.join();
    const double ms = std::chrono::duration<double, std::milli>(std::chrono::steady_clock::now() - t0).count();
    CHECK(ms > 90 && ms < 400);

    // device probes
    CHECK(shepherd_mem_total_bytes() > 0);
    CHECK(shepherd_mem_available_bytes() > 0);
    FILE * f = fopen("shepherd_speed.tmp", "wb");
    std::vector<char> buf(1 << 20, 7);
    for (int i = 0; i < 16; ++i) fwrite(buf.data(), 1, buf.size(), f);
    fclose(f);
    CHECK(shepherd_read_speed("shepherd_speed.tmp", 16 << 20) > 1e6);
    remove("shepherd_speed.tmp");
    CHECK(shepherd_read_speed("/nonexistent/file", 1) < 0);

    printf(fails ? "shepherd-tests: %d failures\n" : "shepherd-tests: all passed\n", fails);
    return fails ? 1 : 0;
}
