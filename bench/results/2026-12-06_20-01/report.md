# Translation benchmark, 2026-12-06_20-01

2 sentences x 1 runs x 2 models = 4 calls. Latency includes the app's own overhead (a new API client per call), so it matches what a user of the web page sees.

## Summary

| metric | openai (gpt-4o-mini) | gemini (gemini-3.5-flash-lite) |
|---|---|---|
| calls | 2 | 2 |
| errors / timeouts | 0 | 0 |
| latency median (s) | 1.55 | 1.1 |
| latency p90 (s) | 2.29 | 1.69 |
| latency min / max (s) | 0.81 / 2.29 | 0.51 / 1.69 |
| direction correct | 2/2 | 2/2 |
| mixed-script glitches (e.g. আগkal) | 0 | 0 |
| untranslated English words in Bangla output | 0 | 0 |
| extra text beyond the translation | 0 | 0 |
| consistency | n/a (1 run) | n/a (1 run) |
| register used in Bangla output (apni/tumi/tui) | tumi: 1 | tumi: 1 |

## Median latency by category (s)

| category | openai | gemini |
|---|---|---|
| daily | 0.81 | 0.51 |
| greeting | 2.29 | 1.69 |

## Side by side (first run of each)

Rate naturalness yourself in the last column: which output would a native speaker actually say? Flags: DIR = wrong direction, MIX = mixed-script token, LAT = Latin words left in Bangla, XTRA = extra text, ERR = failed call.

| # | cat | input | openai | gemini | words only in openai / only in gemini | flags | better? |
|---|---|---|---|---|---|---|---|
| 1 | greeting | Good morning! Did you sleep well? | শুভ সকাল! তুমি ভালো ঘুমিয়েছ? | সুপ্রভাত! তোমার কি ভালো ঘুম হয়েছে? | ঘুমিয়েছ তুমি শুভ সকাল / কি ঘুম তোমার সুপ্রভাত হয়েছে |  |  |
| 15 | daily | আমার মাথা ব্যথা করছে, আজ ক্লাসে যাব না। | I have a headache, I won't go to class today. | I have a headache, I won't go to class today. |  /  |  |  |
