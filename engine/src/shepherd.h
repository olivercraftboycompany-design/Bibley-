// Shepherd: the Bibley Big-Model Engine.
// On-device inference for large Mixture-of-Experts models on top of upstream llama.cpp (MIT).
//
// Dense/shared weights stay in RAM; routed experts live in the model file on flash and are read on demand
// into an LRU expert cache sized from free RAM (it shrinks under memory pressure). The next layer's experts are
// predicted from the current hidden state and read ahead asynchronously. Models packed with tools/shepherd_pack.py
// keep Bible-profiled "hot" experts at higher precision in RAM and "cold" experts at 2-3 bit on flash.
#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct shepherd_engine shepherd_engine;

enum shepherd_kv_type { SHEPHERD_KV_F16 = 0, SHEPHERD_KV_Q8_0 = 1, SHEPHERD_KV_Q4_0 = 2 };

typedef struct shepherd_params {
    const char * model_path;     // GGUF (plain MoE or Shepherd hot/cold layout)
    const char * draft_path;     // optional tiny draft model with the same vocabulary (speculative decoding), NULL = off
    const char * profile_path;   // optional expert profile JSON (tools/shepherd-profile): pins the hottest experts of plain models
    int32_t n_ctx;               // context length (default 4096)
    int32_t n_threads;           // 0 = auto
    int32_t kv_type;             // shepherd_kv_type (default Q8_0)
    int32_t streaming;           // 1 = engine manages expert residency (expert cache), 0 = plain mmap
    int64_t ram_budget_bytes;    // total RAM the engine may use, 0 = auto (a share of MemAvailable)
    float   read_gbps;           // >0: throttle expert reads to this flash bandwidth (simulation on desktop), 0 = unthrottled
    int32_t prefetch;            // 1 = lookahead prefetch of the next layer's experts
    int32_t prefetch_extra;      // extra predicted experts per layer beyond n_expert_used (default 2)
    int32_t io_threads;          // expert reader threads (default 2)
    int32_t n_draft;             // max draft tokens per step (default 6)
    float   pin_share;           // plain models with a profile: share of the expert cache pinned to the hottest experts (default 0.5)
} shepherd_params;

typedef struct shepherd_gen_params {
    int32_t max_tokens;          // default 512
    float   temperature;         // default 0.7, 0 = greedy
    float   top_p;               // default 0.9
    int32_t top_k;               // default 40
    uint32_t seed;               // 0 = random
} shepherd_gen_params;

// called for each piece of generated text; return non-zero to stop
typedef int (*shepherd_token_cb)(const char * piece, void * user);

shepherd_params     shepherd_default_params(void);
shepherd_gen_params shepherd_default_gen_params(void);

// returns NULL on failure and writes the reason to err
shepherd_engine * shepherd_open(const shepherd_params * params, char * err, size_t err_len);
void              shepherd_close(shepherd_engine * e);

// messages_json: [{"role":"system|user|assistant","content":"..."}]; uses the model's chat template
// returns the number of generated tokens, or < 0 on error
int32_t shepherd_chat(shepherd_engine * e, const char * messages_json, const shepherd_gen_params * gp,
                      shepherd_token_cb cb, void * user);
// raw prompt (no template)
int32_t shepherd_complete(shepherd_engine * e, const char * prompt, const shepherd_gen_params * gp,
                          shepherd_token_cb cb, void * user);

void shepherd_stop(shepherd_engine * e);
void shepherd_reset(shepherd_engine * e);   // forget the conversation (KV cache)

// memory pressure: level 0 = normal, 1 = moderate (halve the expert cache), 2 = critical (drop all unpinned experts)
void shepherd_trim(shepherd_engine * e, int32_t level);
void shepherd_set_budget(shepherd_engine * e, int64_t ram_budget_bytes);

// save / restore the KV cache to flash (long chats survive the app being closed; frees RAM between chats)
int32_t shepherd_kv_save(shepherd_engine * e, const char * path);
int32_t shepherd_kv_load(shepherd_engine * e, const char * path);

// JSON with the counters of the last generation and the engine totals; returns the bytes written (without NUL)
size_t shepherd_stats_json(shepherd_engine * e, char * buf, size_t len);
void   shepherd_stats_reset(shepherd_engine * e);

// device probe helpers used by the device check (also on desktop)
int64_t shepherd_mem_available_bytes(void);
int64_t shepherd_mem_total_bytes(void);
// sequential read speed of a file in bytes/s (reads up to max_bytes, bypassing the page cache where possible)
double  shepherd_read_speed(const char * path, int64_t max_bytes);

#ifdef __cplusplus
}
#endif
