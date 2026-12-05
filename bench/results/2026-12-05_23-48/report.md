# Translation benchmark, 2026-12-05_23-48

4 sentences x 3 runs x 1 models = 12 calls. Latency includes the app's own overhead (a new API client per call), so it matches what a user of the web page sees.

## Summary

| metric | gemini (gemini-3.5-flash-lite) |
|---|---|
| calls | 12 |
| errors / timeouts | 0 |
| latency median (s) | 1.25 |
| latency p90 (s) | 1.94 |
| latency min / max (s) | 0.88 / 2.11 |
| direction correct | 12/12 |
| mixed-script glitches (e.g. আগkal) | 3 |
| untranslated English words in Bangla output | 0 |
| extra text beyond the translation | 0 |
| consistency | 0/4 sentences identical across runs |
| register used in Bangla output (apni/tumi/tui) | apni: 1, tumi: 5 |

## Median latency by category (s)

| category | gemini |
|---|---|
| daily | 1.04 |
| directions | 1.94 |
| idiom | 1.31 |
| long | 1.20 |

## Side by side (first run of each)

Rate naturalness yourself in the last column: which output would a native speaker actually say? Flags: DIR = wrong direction, MIX = mixed-script token, LAT = Latin words left in Bangla, XTRA = extra text, ERR = failed call.

| # | cat | input | gemini | words only in gemini | flags | better? |
|---|---|---|---|---|---|---|
| 7 | idiom | It's raining cats and dogs, let's wait it out. | মুষলধারে বৃষ্টি হচ্ছে, চলো বৃষ্টি কমা পর্যন্ত অপেক্ষা করি। |  |  |  |
| 10 | directions | Turn left after the mosque, then it's the second building on the right. | মসজিদ পার হয়ে বামে ঘুরুন, তারপর ডিনের দ্বিতীয় বিল্ডিংটি। |  |  |  |
| 12 | long | If you can't make it to class tomorrow, let me know tonight so I can share the notes with you before the quiz. | আপনি যদি কাল ক্লাসে আসতে না পারেন, তবে আজ রাতেই আমাকে জানান যাতে কুইজের আগে নোটগুলো আপনার সাথে শেয়ার করতে পারি। |  |  |  |
| 13 | daily | See you tomorrow at the library, bring your notes. | আগkal লাইব্রেরিতে দেখা হবে, তোমার নোটগুলো নিয়ে এসো। |  | gemini:MIX |  |
