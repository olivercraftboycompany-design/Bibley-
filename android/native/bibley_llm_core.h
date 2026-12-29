// Bibley native LLM core (thin layer over MobiInfer's llama.cpp-omni C API).
#pragma once
#include <atomic>
#include <functional>
#include <string>
#include <vector>

struct BLMsg { std::string role, content; };

struct BLLoadOpts {
    std::string model_path;     // main GGUF
    std::string experts_dir;    // MobiInfer experts-htp-tiled dir ("" = plain GGUF)
    std::string backend = "cpu";// "npu" | "gpu" | "cpu"
    int n_ctx = 2048;
    int n_threads = 4;
    int slot_bank = 64;         // LES resident expert slots per layer (NPU bundles)
};

struct BLGenOpts {
    int max_tokens = 512;
    float temperature = 0.7f, top_p = 0.9f;
    int top_k = 40;
    float repeat_penalty = 1.1f;
};

// Returns "" on success, else an error message.
std::string bl_init_backends(const std::string & native_lib_dir, bool allow_npu);
std::string bl_load(const BLLoadOpts & o);
void bl_unload();
bool bl_loaded();
std::string bl_backend_info();
// on_piece returns false to stop. Returns "" on success, else error.
std::string bl_generate(const std::vector<BLMsg> & msgs, const BLGenOpts & g,
                        const std::function<bool(const std::string &)> & on_piece,
                        int * n_prompt, int * n_gen);
void bl_request_stop();
