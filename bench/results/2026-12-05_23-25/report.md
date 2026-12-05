# Translation benchmark, 2026-12-05_23-25

2 sentences x 1 runs x 2 models = 4 calls. Latency includes the app's own overhead (a new API client per call), so it matches what a user of the web page sees.

## Summary

| metric | openai (gpt-4o-mini) | gemini (gemini-3.5-flash-lite) |
|---|---|---|
| calls | 2 | 2 |
| errors / timeouts | 0 | 0 |
| latency median (s) | 2.54 | 1.84 |
| latency p90 (s) | 1.66 | 0.9 |
| latency min / max (s) | 1.66 / 3.43 | 0.9 / 2.78 |
| direction correct | 2/2 | 2/2 |
| mixed-script glitches (e.g. আগkal) | 0 | 1 |
| untranslated English words in Bangla output | 0 | 0 |
| extra text beyond the translation | 0 | 0 |
| consistency | n/a (1 run) | n/a (1 run) |
| register used in Bangla output (apni/tumi/tui) | tumi: 1 | tumi: 1 |

## Median latency by category (s)

| category | openai | gemini |
|---|---|---|
| daily | 2.54 | 1.84 |

## Side by side (first run of each)

Rate naturalness yourself in the last column: which output would a native speaker actually say? Flags: DIR = wrong direction, MIX = mixed-script token, LAT = Latin words left in Bangla, XTRA = extra text, ERR = failed call.

| # | cat | input | openai | gemini | words only in openai / only in gemini | flags | better? |
|---|---|---|---|---|---|---|---|
| 13 | daily | See you tomorrow at the library, bring your notes. | কাল লাইব্রেরিতে দেখা হবে, তোমার নোটগুলো নিয়ে আসো। | আগkal লাইব্রেরিতে দেখা হবে, তোমার নোটগুলো সাথে এনো। | আসো কাল নিয়ে / আগkal এনো সাথে | gemini:MIX |  |
| 16 | daily | আজ অনেক বৃষ্টি হচ্ছে, ছাতা নিয়ে যেও। | It's raining a lot today, take an umbrella. | It's raining a lot today, take an umbrella with you. |  / with you |  |  |
