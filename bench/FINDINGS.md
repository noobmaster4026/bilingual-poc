# Findings: gpt-4o-mini vs gemini-3.5-flash-lite for English <-> Bangla

Date: 2026-12-05. Data: `bench/results/2026-12-05_23-29/` (28 sentences x 2 runs x 2 models
= 112 calls, run interleaved on the same evening, temperature 0, through the app's own
translate functions). Automated checks by `bench/bench.py`; the Bangla quality judgements
below are Claude's reading and still need confirmation by a native speaker.

## 1. Speed

| | gpt-4o-mini | gemini-3.5-flash-lite |
|---|---|---|
| median | 0.92 s | 1.45 s |
| p90 | 1.19 s | 2.59 s |
| min / max | 0.69 / 2.53 s | 0.79 / 3.75 s |
| errors | 0 / 56 | 0 / 56 |

- OpenAI is faster at every percentile and much more predictable: its slow calls are ~1.2 s,
  Gemini's are ~2.6 s, and Gemini's tail reaches 3.75 s.
- Both were far faster this evening than in earlier manual tries (2-5 s, one 30 s timeout on
  the larger `gemini-3.5-flash`). Latency moves with time of day and provider load, which is
  why single impressions mislead.
- "Gemini is faster for speech, OpenAI for text" cannot be a model property: the mic
  produces text in the browser and sends it to the same `/translate` call as typing. The
  model never sees audio. Any difference observed was run-to-run noise.
- Every call creates a new API client (TLS handshake included), so the app's own overhead is
  inside these numbers. Reusing clients would shave some off both.

## 2. Reliability

| | gpt-4o-mini | gemini-3.5-flash-lite |
|---|---|---|
| corrupted words | 0 | 3 distinct words in 4 outputs (see below) |
| identical output on the 2nd run | 22 / 28 sentences | 14 / 28 sentences |
| kind of run-to-run change | cosmetic (মি. / মিস্টার, I'll / I will); one he/she flip | substantive: register flips (আপনি -> তুমি), word swaps (রিপোর্ট / প্রতিবেদন, বৈঠক / মিটিং), rewritten clauses |

Gemini lite's corrupted words (counts include the 3-run re-check in section 7):
- `আগkal` for আগামীকাল ("tomorrow"): sentence 13 broken in **5 of 5** runs; sentence 12
  broken in 2 of 5. In every broken case the word was the first word of the output; in the
  clean runs of sentence 12 the output started with "তুমি যদি..." and আগামীকাল came out
  correctly. Looks like a start-of-output tokenisation glitch.
- `ডিনের` for ডানে / ডান দিকে ("on the right"): sentence 10, 2 of 5 runs.
- `মুধারে` for মুষলধারে ("torrentially"): sentence 7, 1 of 5 runs.

Only the first is catchable automatically (Latin letters inside a Bangla word). The other two
are plausible-looking Bangla strings that a reader has to spot. For a messaging app a
corrupted word is a hard failure, so this is the single most important result.

## 3. Vocabulary and style (the "which words do they use" question)

Per-sentence word differences are in the `words only in ...` column of `report.md`.
The pattern across the 14 English -> Bangla sentences:

**gpt-4o-mini: literal, safe, loanword-heavy.** It keeps English words that are common in
spoken Bangla (মিস করছি, ফ্রি, মিটিং, নোটস, রিপোর্ট) and follows English sentence shape.
Reads correct, sometimes flat or calqued: "খারাপ কাশি" (bad cough, word for word),
"আমরা দুঃখিত যে আপনাকে জানাতে হচ্ছে যে..." (double যে, clunky formal).

**gemini-3.5-flash-lite: idiomatic, richer, riskier.** It reaches for native phrasing:
"তোমার কথা খুব মনে পড়ছে" (for "I miss you"), "তীব্র কাশি", "বৈঠক", "মোড় নেবেন",
"আমরা অত্যন্ত দুঃখের সাথে জানাচ্ছি" (the standard formal regret phrase), "দোস্ত... আমার খেল খতম"
(slang). The cost is the corruption above and some expressions that may be invented:
"পিত্তি কাঁপানো কঠিন" appeared once and vanished on the re-run.

Both models:
- Convert digits to Bengali numerals (৩:৩০, ২০৪, ১০) without being asked.
- Handle romanized Bangla ("ami bhalo achi", "kal meeting ta 3 tay") correctly, all 3 cases.
- Translate Banglish ("Assignment ta kalke submit korte hobe") into clean English.
- Translate Bangla -> English near-identically; differences there are single words
  (elder/older, alright/fine, crazy/mad).

Judgement calls for a native speaker (not errors, but worth a verdict):
- 3:30 pm: OpenAI "দুপুর", Gemini "বিকেল".
- "I'm done": OpenAI "আমি শেষ", Gemini "আমার খেল খতম".
- Names: OpenAI transliterates ("মি. করিম"), Gemini keeps "Mr. Karim" in Latin.

## 4. Register (আপনি / তুমি / তুই)

Pronoun counts over the 28 Bangla outputs (imperative verb endings are not counted):
OpenAI আপনি 2, তুমি 12; Gemini আপনি 4, তুমি 9.

- Both default to তুমি for casual sentences and আপনি for the formal ones (5, 11).
- Gemini is inconsistent with itself: "Did you sleep well?" was আপনি on run 1 and তুমি on
  run 2; same for "Where did you put the keys?". OpenAI picked তুমি both times.
- English carries no register, so any choice is a guess. In the real app this must be a
  setting (who is talking to whom), not something the model infers per message.

## 5. Gaps the test exposed in the app itself (not the models)

- **Mixed-language input is undefined.** "Can you send me the ছবি from yesterday?" ->
  OpenAI answered in English, Gemini in Bangla. Both are defensible under the current
  prompt. In a two-person chat the target language should be the *recipient's* language,
  which the app knows; the prompt should say so instead of "detect".
- **Gender in Bangla -> English.** সে is genderless; OpenAI said "she", Gemini "he", and
  OpenAI flipped between runs. Conversation context would resolve this; single sentences cannot.
- **Idioms.** "Raining cats and dogs": OpenAI dropped the idiom (প্রচুর বৃষ্টি), Gemini used
  the Bangla equivalent (মুষলধারে) but corrupted it once.

## 6. Recommendation for the PoC

- Use **gpt-4o-mini as the default** translator: faster, stable, zero corrupted words. Its
  Bangla is plainer, which is acceptable for a communication app where clarity beats flair.
- Keep Gemini in the dropdown for comparison, but re-test with the larger
  `gemini-3.5-flash` before drawing conclusions about "Gemini": the corruption may be a
  lite-model problem. (`GEMINI_MODEL=gemini-3.5-flash` in `.env`, then run the bench with
  `--models gemini`.)
- Next prompt changes: pass the target language explicitly, pass a register setting, and
  pass the previous few messages for context.
- Cheap latency win: create the API clients once at startup instead of per call.

## 7. Manual tests by the author (native speaker), same evening

- Typed and spoke the 28 sentences through the web page; reported no broken words or wrong
  translations in the runs seen. (The API runs above did produce them; sentence 13 breaks
  on every Gemini call, so the page should show it too when that exact sentence is used.)
- Voice test: spoke "তুমি এখানে কি করতেছ" (colloquial Bangladeshi verb form, not textbook
  করছ). The browser recogniser transcribed it correctly and both models translated it
  correctly: Gemini 1.26 s, OpenAI 1.02 s. First evidence that the browser's Bangla speech
  recognition is usable for casual Dhaka speech.
- Re-check of the four sentences with corrupted words, Gemini only, 3 more runs each
  (`bench/results/` folder from 23:4x): sentence 13 broken 3/3, sentence 10 broken 1/3,
  sentences 7 and 12 clean 3/3. Register flipped again on sentence 12 (আপনি, then তুমি, তুমি).

## Caveats

28 sentences, 2 runs, one evening, one free-tier key. Enough to see patterns (the corruption
reproduced, the latency gap is consistent across all 16 categories), not enough for
percentages to be stable. The naturalness judgements need a native speaker's pass over the
`better?` column in `report.md`.
