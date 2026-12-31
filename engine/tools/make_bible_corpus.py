#!/usr/bin/env python3
"""Build the Bible-domain profiling corpus and the held-out evaluation text from Bibley's own data.

  profile.txt  : KJV (all books except the held-out ones) + Matthew Henry commentary excerpts + Bible Q&A prompts
  heldout.txt  : KJV Gospel of John + Romans (never seen by the profiler; used for perplexity)

usage: make_bible_corpus.py REPO_ROOT OUT_DIR [--max-mb 2.0]
"""
import gzip
import json
import os
import random
import sys

BOOKS = ["Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth", "1 Samuel", "2 Samuel",
         "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra", "Nehemiah", "Esther", "Job", "Psalms", "Proverbs",
         "Ecclesiastes", "Song of Solomon", "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel",
         "Amos", "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
         "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians",
         "Philippians", "Colossians", "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
         "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation"]
HELDOUT = {"John", "Romans"}


def main():
    root, out = sys.argv[1], sys.argv[2]
    max_bytes = int(float(sys.argv[sys.argv.index("--max-mb") + 1]) * 1e6) if "--max-mb" in sys.argv else int(2.0e6)
    os.makedirs(out, exist_ok=True)
    kjv = json.load(gzip.open(os.path.join(root, "bibles", "kjv.json.gz")))["b"]
    rnd = random.Random(7)
    prof, held = [], []
    for bi, book in enumerate(kjv):
        name = BOOKS[bi] if bi < len(BOOKS) else f"Book {bi + 1}"
        for ci, ch in enumerate(book):
            text = f"{name} {ci + 1}\n" + "\n".join(f"{vi + 1} {v}" for vi, v in enumerate(ch) if v) + "\n\n"
            (held if name in HELDOUT else prof).append(text)
    # commentary: Matthew Henry outlines and comments
    comm = []
    for i in range(1, 8):
        p = os.path.join(root, f"matthew-henry-{i}.json")
        if not os.path.exists(p):
            continue
        d = json.load(open(p))

        def walk(x):
            if isinstance(x, str):
                if len(x) > 80:
                    comm.append(x.strip() + "\n\n")
            elif isinstance(x, list):
                for y in x:
                    walk(y)
            elif isinstance(x, dict):
                for y in x.values():
                    walk(y)
        walk(d)
    # Bible Q&A style prompts (the Study Assistant's job): question + verse context
    qa = []
    for _ in range(600):
        bi = rnd.randrange(len(kjv))
        name = BOOKS[bi]
        if name in HELDOUT:
            continue
        ci = rnd.randrange(len(kjv[bi]))
        ch = kjv[bi][ci]
        vi = rnd.randrange(len(ch))
        q = rnd.choice(["What does {r} mean?", "Explain {r} in simple words.", "Who is speaking in {r} and why?",
                        "How does {r} apply to my life today?", "What is the context of {r}?"])
        r = f"{name} {ci + 1}:{vi + 1}"
        qa.append(f"Question: {q.format(r=r)}\nVerse: \"{ch[vi]}\"\nAnswer: {r} says that {ch[vi][:1].lower() + ch[vi][1:]}\n\n")
    rnd.shuffle(prof)
    rnd.shuffle(comm)
    # mix: 55% scripture, 30% commentary, 15% Q&A, capped
    parts, size = [], 0
    pools = [(prof, 0.55), (comm, 0.30), (qa, 0.15)]
    for pool, share in pools:
        budget = int(max_bytes * share)
        used = 0
        for t in pool:
            if used + len(t) > budget:
                break
            parts.append(t)
            used += len(t)
        size += used
    rnd.shuffle(parts)
    open(os.path.join(out, "profile.txt"), "w").write("".join(parts))
    open(os.path.join(out, "heldout.txt"), "w").write("".join(held))
    print(f"profile.txt {size / 1e6:.2f} MB ({len(parts)} pieces); heldout.txt {sum(map(len, held)) / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
