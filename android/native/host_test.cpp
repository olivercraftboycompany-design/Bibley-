#include "bibley_llm_core.h"
#include <cstdio>
#include <cstdlib>
int main(int argc, char ** argv) {
    if (argc < 3) { fprintf(stderr, "usage: %s model.gguf prompt [max]\n", argv[0]); return 2; }
    bl_init_backends("", false);
    BLLoadOpts o; o.model_path = argv[1]; o.n_threads = 2;
    auto e = bl_load(o); if (!e.empty()) { fprintf(stderr, "load: %s\n", e.c_str()); return 1; }
    BLGenOpts g; g.max_tokens = argc > 3 ? atoi(argv[3]) : 48;
    int np = 0, ng = 0, pieces = 0;
    e = bl_generate({{"system", "You are a helpful Bible study assistant."}, {"user", argv[2]}}, g,
        [&](const std::string & p) { pieces++; printf("%s", p.c_str()); fflush(stdout); return true; }, &np, &ng);
    printf("\n[prompt=%d gen=%d pieces=%d err='%s' backends=%s]\n", np, ng, pieces, e.c_str(), bl_backend_info().c_str());
    bl_unload();
    return e.empty() && ng > 0 ? 0 : 1;
}
