"""
Translation benchmark: run a fixed sentence set through each provider several
times, time every call, and check the outputs automatically.

Run from the project root with the venv:
  .venv\\Scripts\\python bench\\bench.py                  # all sentences, 2 runs each, both models
  .venv\\Scripts\\python bench\\bench.py --repeats 3
  .venv\\Scripts\\python bench\\bench.py --ids 1,6,24 --repeats 1
  .venv\\Scripts\\python bench\\bench.py --models gemini

Output: bench/results/<timestamp>/results.csv  (every call, one row)
        bench/results/<timestamp>/report.md    (summary + side-by-side table)

It calls the same translate_openai / translate_gemini functions the web app
uses, so the numbers reflect what the app's users would see.
"""
import argparse
import csv
import json
import os
import re
import statistics
import sys
import threading
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import app  # noqa: E402  loads .env and defines the translate functions

PROVIDERS = {
    "openai": (app.translate_openai, app.OPENAI_MODEL),
    "gemini": (app.translate_gemini, app.GEMINI_MODEL),
}
# Minimum seconds between two call *starts* per provider. Gemini's free tier
# has a low requests-per-minute cap; 4.5s keeps us around 13 RPM.
MIN_INTERVAL = {"openai": 0.0, "gemini": 4.5}

# ---------------------------------------------------------------- text checks
BN = re.compile(r"[\u0980-\u09FF]")
LATIN = re.compile(r"[A-Za-z]")
TOKEN = re.compile(r"\S+")
WORD = re.compile(r"[\w\u0980-\u09FF]+")


def bengali_ratio(s: str) -> float:
    """Share of letters that are Bengali script (0 = all Latin, 1 = all Bengali)."""
    letters = [c for c in s if c.isalpha()]
    if not letters:
        return 0.0
    return round(sum(1 for c in letters if BN.match(c)) / len(letters), 3)


def mixed_tokens(s: str) -> list:
    """Tokens that fuse Bengali and Latin letters inside one word, e.g. the
    'আগkal' glitch. A Latin name with a hyphenated Bengali suffix ('Karim-এর')
    is normal written Bangla, so hyphen-separated parts are checked on their own."""
    return [t for t in TOKEN.findall(s)
            if any(BN.search(p) and LATIN.search(p) for p in t.split("-"))]


def latin_tokens(s: str) -> list:
    """Tokens written entirely in Latin letters (untranslated words in a Bangla output)."""
    return [t for t in TOKEN.findall(s) if LATIN.search(t) and not BN.search(t)]


def formality(s: str) -> str:
    """Which second-person register(s) a Bangla text uses."""
    found = []
    if re.search(r"আপন(ি|ার|াকে|াদের)", s):
        found.append("apni")
    if re.search(r"তুমি|তোমা(র|কে|দের)", s):
        found.append("tumi")
    if re.search(r"তুই|তোর|তোকে|তোদের", s):
        found.append("tui")
    return "+".join(found)


def direction_ok(expect: str, out: str) -> bool:
    r = bengali_ratio(out)
    if expect == "bn":
        return r >= 0.6  # a name kept in Latin ('Mr. Karim') must not count as wrong direction
    if expect == "en":
        return r <= 0.05
    return True  # "any": we only observe what the model chose


def extra_text(out: str) -> bool:
    """True if the model added more than the translation (explanations, labels)."""
    return "\n" in out.strip() or bool(re.search(r"(?i)\btranslation\b|অনুবাদ\s*:", out))


def words(s: str) -> set:
    return {w.lower() for w in WORD.findall(s)}


def checks(expect: str, out: str, err: str) -> dict:
    """All automatic checks for one output, as CSV columns."""
    return {
        "direction_ok": direction_ok(expect, out) if not err else False,
        "bengali_ratio": bengali_ratio(out),
        "mixed_tokens": " ".join(mixed_tokens(out)),
        "latin_tokens": " ".join(latin_tokens(out)),
        "formality": formality(out),
        "extra_text": extra_text(out) if not err else False,
    }


# ------------------------------------------------------------------- calling
_locks = {p: threading.Lock() for p in PROVIDERS}
_last_start = {p: 0.0 for p in PROVIDERS}


def call(provider: str, text: str):
    """Returns (output, seconds, error). Throttles per provider; retries on rate limits."""
    fn, _ = PROVIDERS[provider]
    with _locks[provider]:
        wait = MIN_INTERVAL[provider] - (time.time() - _last_start[provider])
        if wait > 0:
            time.sleep(wait)
        _last_start[provider] = time.time()
    for attempt in range(3):
        t = time.time()
        try:
            return fn(text), round(time.time() - t, 2), ""
        except Exception as e:  # noqa: BLE001  we want every failure recorded
            msg = str(e)
            rate_limited = "429" in msg or "RESOURCE_EXHAUSTED" in msg or "rate limit" in msg.lower()
            if rate_limited and attempt < 2:
                time.sleep(20 * (attempt + 1))
                continue
            return "", round(time.time() - t, 2), f"{type(e).__name__}: {msg[:200]}"


# ------------------------------------------------------------------- report
def p90(values):
    if not values:
        return 0.0
    v = sorted(values)
    return v[min(len(v) - 1, round(0.9 * (len(v) - 1)))]


def summarize(rows, sentences, models, repeats, stamp):
    L = []
    by_model = {m: [r for r in rows if r["model"] == m] for m in models}
    names = {m: f"{m} ({PROVIDERS[m][1]})" for m in models}

    L.append(f"# Translation benchmark, {stamp}\n")
    L.append(f"{len(sentences)} sentences x {repeats} runs x {len(models)} models = {len(rows)} calls. "
             "Latency includes the app's own overhead (a new API client per call), "
             "so it matches what a user of the web page sees.\n")

    # -- overall metrics
    L.append("## Summary\n")
    L.append("| metric | " + " | ".join(names[m] for m in models) + " |")
    L.append("|---|" + "---|" * len(models))

    def row(label, fn):
        L.append(f"| {label} | " + " | ".join(str(fn(by_model[m])) for m in models) + " |")

    ok = lambda rs: [r for r in rs if not r["error"]]  # noqa: E731
    lat = lambda rs: [r["seconds"] for r in ok(rs)]  # noqa: E731
    row("calls", len)
    row("errors / timeouts", lambda rs: sum(1 for r in rs if r["error"]))
    row("latency median (s)", lambda rs: round(statistics.median(lat(rs)), 2) if lat(rs) else "-")
    row("latency p90 (s)", lambda rs: round(p90(lat(rs)), 2) if lat(rs) else "-")
    row("latency min / max (s)", lambda rs: f"{min(lat(rs))} / {max(lat(rs))}" if lat(rs) else "-")
    row("direction correct", lambda rs: f"{sum(1 for r in ok(rs) if r['direction_ok'])}/{len(ok(rs))}")
    row("mixed-script glitches (e.g. আগkal)", lambda rs: sum(1 for r in ok(rs) if r["mixed_tokens"]))
    row("untranslated English words in Bangla output",
        lambda rs: sum(len(r["latin_tokens"].split()) for r in ok(rs) if r["expect"] == "bn" and r["latin_tokens"]))
    row("extra text beyond the translation", lambda rs: sum(1 for r in ok(rs) if r["extra_text"]))

    def consistency(rs):
        groups = defaultdict(set)
        for r in ok(rs):
            groups[r["id"]].add(r["output"])
        multi = [g for g in groups.values()]
        if repeats < 2 or not multi:
            return "n/a (1 run)"
        same = sum(1 for g in multi if len(g) == 1)
        return f"{same}/{len(multi)} sentences identical across runs"
    row("consistency", consistency)

    def register(rs):
        c = defaultdict(int)
        for r in ok(rs):
            if r["expect"] == "bn" and r["formality"]:
                c[r["formality"]] += 1
        return ", ".join(f"{k}: {v}" for k, v in sorted(c.items())) or "-"
    row("register used in Bangla output (apni/tumi/tui)", register)
    L.append("")

    # -- latency by category
    L.append("## Median latency by category (s)\n")
    cats = sorted({s["category"] for s in sentences})
    L.append("| category | " + " | ".join(models) + " |")
    L.append("|---|" + "---|" * len(models))
    for c in cats:
        vals = []
        for m in models:
            v = [r["seconds"] for r in by_model[m] if r["category"] == c and not r["error"]]
            vals.append(f"{statistics.median(v):.2f}" if v else "-")
        L.append(f"| {c} | " + " | ".join(vals) + " |")
    L.append("")

    # -- side by side
    L.append("## Side by side (first run of each)\n")
    L.append("Rate naturalness yourself in the last column: which output would a native speaker "
             "actually say? Flags: DIR = wrong direction, MIX = mixed-script token, "
             "LAT = Latin words left in Bangla, XTRA = extra text, ERR = failed call.\n")
    L.append("| # | cat | input | " + " | ".join(models) + " | words only in " +
             " / only in ".join(models) + " | flags | better? |")
    L.append("|---|---|---|" + "---|" * len(models) + "---|---|---|")
    first = {}
    for r in rows:
        first.setdefault((r["id"], r["model"]), r)
    for s in sentences:
        outs, flags = [], []
        for m in models:
            r = first.get((s["id"], m))
            if r is None:
                outs.append("-")
                continue
            if r["error"]:
                outs.append(f"ERR: {r['error']}")
                flags.append(f"{m}:ERR")
                continue
            outs.append(r["output"].replace("|", "\\|").replace("\n", " / "))
            f = []
            if not r["direction_ok"]:
                f.append("DIR")
            if r["mixed_tokens"]:
                f.append("MIX")
            if r["expect"] == "bn" and r["latin_tokens"]:
                f.append("LAT")
            if r["extra_text"]:
                f.append("XTRA")
            if f:
                flags.append(f"{m}:" + "+".join(f))
        vocab = ""
        if len(models) == 2:
            a, b = (first.get((s["id"], m)) for m in models)
            if a and b and not a["error"] and not b["error"]:
                wa, wb = words(a["output"]), words(b["output"])
                vocab = " ".join(sorted(wa - wb)) + " / " + " ".join(sorted(wb - wa))
        L.append(f"| {s['id']} | {s['category']} | {s['text'].replace('|', '\\|')} | " +
                 " | ".join(outs) + f" | {vocab} | {' '.join(flags)} |  |")
    L.append("")
    return "\n".join(L)


# --------------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--repeats", type=int, default=2, help="runs per sentence per model (default 2)")
    ap.add_argument("--models", default="openai,gemini", help="comma list from: " + ",".join(PROVIDERS))
    ap.add_argument("--ids", default="", help="comma list of sentence ids to run (default all)")
    ap.add_argument("--workers", type=int, default=2, help="parallel calls (default 2)")
    ap.add_argument("--reanalyze", metavar="RESULTS_CSV",
                    help="no API calls: recompute the checks and the report from an earlier results.csv")
    args = ap.parse_args()
    if args.reanalyze:
        reanalyze(args.reanalyze)
        return

    models = [m.strip() for m in args.models.split(",") if m.strip()]
    for m in models:
        if m not in PROVIDERS:
            sys.exit(f"unknown model '{m}', choose from {list(PROVIDERS)}")

    with open(os.path.join(ROOT, "bench", "sentences.json"), encoding="utf-8") as f:
        sentences = json.load(f)
    if args.ids:
        keep = {int(x) for x in args.ids.split(",")}
        sentences = [s for s in sentences if s["id"] in keep]

    # Interleave models and runs so time-of-day effects hit both equally.
    jobs = [(s, run, m) for s in sentences for run in range(1, args.repeats + 1) for m in models]
    print(f"{len(sentences)} sentences x {args.repeats} runs x {models} = {len(jobs)} calls")

    done = 0
    lock = threading.Lock()

    def work(job):
        nonlocal done
        s, run, m = job
        out, secs, err = call(m, s["text"])
        with lock:
            done += 1
            status = f"ERR {err[:60]}" if err else f"{secs}s"
            print(f"[{done}/{len(jobs)}] #{s['id']:>2} {m:<6} run{run} {status}", flush=True)
        return {
            "id": s["id"], "category": s["category"], "expect": s["expect"], "text": s["text"],
            "model": m, "model_name": PROVIDERS[m][1], "run": run, "seconds": secs,
            "output": out, "error": err, **checks(s["expect"], out, err),
        }

    t0 = time.time()
    with ThreadPoolExecutor(max_workers=args.workers) as ex:
        rows = list(ex.map(work, jobs))
    print(f"finished in {time.time() - t0:.0f}s")

    stamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    out_dir = os.path.join(ROOT, "bench", "results", stamp)
    os.makedirs(out_dir, exist_ok=True)
    write_outputs(rows, sentences, models, args.repeats, stamp, out_dir)


def write_outputs(rows, sentences, models, repeats, stamp, out_dir):
    csv_path = os.path.join(out_dir, "results.csv")
    with open(csv_path, "w", newline="", encoding="utf-8-sig") as f:  # -sig: Excel shows Bangla correctly
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)
    md_path = os.path.join(out_dir, "report.md")
    with open(md_path, "w", encoding="utf-8") as f:
        f.write(summarize(rows, sentences, models, repeats, stamp))
    print(f"\nwrote {csv_path}\nwrote {md_path}")


def reanalyze(csv_path: str):
    """Recompute the check columns and the report from an existing results.csv
    (no API calls), e.g. after improving a check."""
    with open(csv_path, encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(f))
    for r in rows:
        r["id"], r["run"], r["seconds"] = int(r["id"]), int(r["run"]), float(r["seconds"])
        r.update(checks(r["expect"], r["output"], r["error"]))
    models = list(dict.fromkeys(r["model"] for r in rows))
    repeats = max(r["run"] for r in rows)
    sentences, seen = [], set()
    for r in rows:
        if r["id"] not in seen:
            seen.add(r["id"])
            sentences.append({k: r[k] for k in ("id", "category", "expect", "text")})
    out_dir = os.path.dirname(os.path.abspath(csv_path))
    write_outputs(rows, sentences, models, repeats, os.path.basename(out_dir), out_dir)


if __name__ == "__main__":
    main()
