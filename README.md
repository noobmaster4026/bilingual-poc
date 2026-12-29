# Bilingual: direct speech-to-speech prototype

## Current prototype

Tap the microphone, speak for up to 30 seconds, then tap again to finish. The browser
records audio and sends it to `/interpret`; an audio-capable model returns a spoken
translation and optional subtitles in one model interaction. There is **no browser
speech recognition, separate transcription API, text translation call, or TTS call**
in this microphone flow. Subtitles are a transcript of the model's output, not the
input to a separate speech generator.

- **Voice-1:** Gemini Live (`gemini-live-1` by default).
- **Voice-2:** OpenAI audio Chat Completions (`gpt-audio-1.5` by default).
- Source/target choices: English, Qatari Arabic, and Bangladeshi Bengali (Bangla).
- Tap-to-start/tap-to-finish, microphone level indicator, cancel, automatic playback,
  pause/replay, optional subtitles, copy subtitles, and a collapsed **Type instead** option.
- Raw recordings are mono PCM16 at 16 kHz. The backend returns WAV audio. Recordings
  and results are held in memory; the app does not write them to disk. Audio is sent
  to the selected provider, whose own data policies still apply.

### Run the demo

```powershell
.venv\Scripts\python -m uvicorn app:app --reload
```

Open **http://localhost:8000**, allow microphone access, choose the spoken and target
languages, and use a short, clear message. Chrome desktop has been exercised in
automated tests. A phone or another machine requires an HTTPS origin for microphone
access; opening a local HTML file or an ordinary LAN HTTP URL is not sufficient.

Keep `GEMINI_API_KEY` and `OPENAI_API_KEY` in the ignored `.env` file. Optional settings:
`GEMINI_AUDIO_MODEL`, `OPENAI_AUDIO_MODEL`, and `OPENAI_AUDIO_VOICE` (default `alloy`).
The older `GEMINI_MODEL` / `GEMINI_TTS_MODEL` settings only affect the legacy routes.
The new UI uses `/interpret` exclusively. The old `/translate` and `/speak` routes
remain for compatibility with the existing benchmark scripts.

### Validation and practical limits

Live generated-speech checks returned playable audio and subtitles for English ↔
Arabic and English ↔ Bengali on both providers, plus typed English → Bengali.
Short audio tests took roughly 1.7–7.9 seconds **after recording**, depending on the
provider; these are sample timings, not a latency guarantee. One Voice-2 Bengali →
English test omitted a greeting question, so the prompt was strengthened to preserve
every clause. Translation accuracy, Qatari dialect, and Bangladeshi pronunciation
still need a native-speaker listening check on the actual demo device. Arabic ↔
Bengali is selectable but has not been covered by the live language checks.

This is **turn-based direct audio translation**, not simultaneous interpretation.
The complete response is collected before playback. Subtitles appear with the
response; they are not word-timed captions. If autoplay is blocked, use the visible
audio player. Recordings are limited to 0.4–30 seconds; typed messages to 2,000
characters. Model calls have a 75-second overall timeout and are cancelled when
the browser disconnects. There is no silent fallback to a text-based pipeline.

Offline regression checks (no paid calls):

```powershell
.venv\Scripts\python -B -m unittest discover -s tests -v
node tests/frontend_smoke.cjs
```

The browser check uses Chrome with a **fake microphone** and simulated API responses.
It exercises the actual AudioWorklet recorder and resampling, raw audio upload,
playback, cancellation, permission failures, RTL subtitles, language selectors,
clipboard, and desktop/mobile layouts. Set `CHROME_PATH` if Chrome is installed
elsewhere. Screenshots are written to a temporary directory printed by the script.

API references: [Gemini Live API](https://aistudio.google.com/docs/live-api),
[manual audio turns and output transcription](https://aistudio.google.com/docs/live-api/capabilities),
[OpenAI audio input and output](https://developers.openai.com/api/docs/guides/audio-chat-completions).

The prior text-first version is preserved in GitHub at commit
[`bdee7dd`](https://github.com/noobmaster4026/bilingual-poc/commit/bdee7ddf3ecf10a54b80da418d946d1872fcc682).

---

# Historical proof of concept report (previous text/TTS architecture)

The report below documents the earlier prototype and benchmarks, not the current
direct-audio interface.

Status: early stage. Covers work done on 5 and 6 December 2026.

## 1. Purpose

The long-term goal is an app that lets two people communicate when one writes or speaks
English and the other Bangla. Before designing that app, this proof of concept answers a
narrower question: can a general-purpose language model translate everyday English and
Bangla well enough, fast enough and reliably enough to sit in the middle of a conversation?

Two models were put to the test: OpenAI's `gpt-4o-mini` and Google's `gemini-3.5-flash-lite`.

## 2. What was built

A small web app: a FastAPI backend (`app.py`) with two endpoints, `POST /translate` and
`POST /speak`, and a single page (`frontend/`) with a text box, a provider dropdown, a
Translate button, a microphone button and a Speak button.

How a request flows:

1. The user types a sentence, or clicks the mic and speaks. Speech is turned into text in
   the browser by the Web Speech API (Google's recogniser, Chrome and Edge only). The
   speaker chooses English or Bangla for the mic because the recogniser cannot detect the
   language on its own.
2. The text goes to `/translate` with the chosen provider.
3. The backend sends it to the model with one system prompt: if the text is English,
   translate to natural Bangla; if Bangla, to natural English; keep names, numbers and
   tone; return only the translation.
4. The page shows the translation and the time the call took.
5. Voice output: the user clicks Speak, or, when the input came from the mic, it happens
   on its own. The translation goes to `/speak` and comes back as audio from the same
   provider's text-to-speech model: OpenAI `gpt-4o-mini-tts` (MP3), or Gemini
   `gemini-2.5-flash-preview-tts`, which returns raw PCM that the backend wraps as WAV.
   The browser plays it and shows the time next to the translation time.

The translation models never see audio. Typed and spoken input reach them as identical
text; the voice models only ever receive the finished translation. Gemini's speech model is
reachable only on the `v1beta` API version, and the `gemini-omni-flash-preview` model is
not available on the free tier (quota error), so it was not used.

Setup: Python 3.12 in a virtual environment (`.venv`), packages from `requirements.txt`,
API keys in `.env` (`OPENAI_API_KEY`, `GEMINI_API_KEY`). Run with
`.venv\Scripts\python -m uvicorn app:app --reload` and open http://127.0.0.1:8000.

One early obstacle: the Gemini model originally configured, `gemini-2.5-flash`, is refused
for new API keys. The app now uses `gemini-3.5-flash-lite`. The larger `gemini-3.5-flash`
was tried briefly; it translated correctly but one call timed out after 30 seconds, so it
was not benchmarked.

## 3. How it was tested

Three kinds of test.

**Manual tests on the page.** The author (a native Bangla speaker) typed and spoke the 28
test sentences through the web page, using both providers, and judged the output.

**A benchmark harness** (`bench/bench.py`). It sends a fixed set of 28 sentences
(`bench/sentences.json`) to each model several times, times every call, and runs automatic
checks on each output: translation direction, Bengali-script share, words that fuse Bangla
and Latin letters, English words left untranslated, extra text beyond the translation,
which second-person pronoun was used, and whether a repeat run gave the same answer. It
writes a CSV of every call and a Markdown report with a side-by-side table. The main run
was 28 sentences x 2 runs x 2 models = 112 calls, interleaved on the evening of
5 December, temperature 0, through the same functions the app uses. A follow-up run
repeated four sentences three more times on Gemini.

The sentence set covers greetings, daily chat, questions, numbers and times, names, slang,
idioms, emotion, medical, directions, formal notices, a long sentence, nine Bangla-to-English
sentences, three in romanized Bangla ("ami bhalo achi"), and two mixed-language sentences.

**A voice test.** Bangla sentences spoken into the mic, checking what the recogniser heard
against what was said, then whether the translation was right.

## 4. Findings

### 4.1 Speed

From the 112-call benchmark (56 calls per model):

| | gpt-4o-mini | gemini-3.5-flash-lite |
|---|---|---|
| median | 0.92 s | 1.45 s |
| 90th percentile | 1.19 s | 2.59 s |
| fastest / slowest | 0.69 / 2.53 s | 0.79 / 3.75 s |
| failed calls | 0 | 0 |

OpenAI was faster in all 16 sentence categories and far more predictable: its slow calls
sit near 1.2 s, Gemini's near 2.6 s. The author's manual voice test gave the same picture
(OpenAI 1.02 s, Gemini 1.26 s on the same sentence).

Latency moves a lot with time of day. Earlier in the evening the same models took 2 to
5 s per call. Single tries say little; repeated, interleaved runs are needed to compare
them, which is what the harness does.

An earlier impression that Gemini was faster for spoken input and OpenAI for typed input
is not supported: the two paths send identical text to the same endpoint, and the
benchmark shows OpenAI faster either way. The impression came from run-to-run variation.

### 4.2 Reliability

Over 58 benchmark calls, OpenAI produced no corrupted words. Gemini lite produced three
different ones:

| wrong word | should be | sentence | broken runs |
|---|---|---|---|
| আগkal | আগামীকাল (tomorrow) | 13 "See you tomorrow at the library..." | 5 of 5 |
| আগkal | আগামীকাল | 12 "If you can't make it to class tomorrow..." | 2 of 5 |
| ডিনের | ডানে / ডান দিকে (on the right) | 10 "...second building on the right" | 2 of 5 |
| মুধারে | মুষলধারে (torrentially) | 7 "raining cats and dogs" | 1 of 5 |

Sentence 13 breaks on every call. In every broken "আগkal" case the word was the first word
of Gemini's output; in the clean runs of sentence 12 the output began "তুমি যদি..." and
আগামীকাল came out correctly, which suggests a glitch tied to the start of the output.

Only the first kind (Latin letters inside a Bangla word) can be caught by a simple check.
The other two look like Bangla and need a reader to notice.

The two models also differ in how stable they are at temperature 0. OpenAI gave an
identical answer on the second run for 22 of 28 sentences, and its changes were small
(মি. versus মিস্টার, "I'll" versus "I will", one he/she swap). Gemini matched itself on
14 of 28, and its changes were substantive: register flipping between আপনি and তুমি,
word swaps such as রিপোর্ট / প্রতিবেদন and বৈঠক / মিটিং, rewritten clauses.

Note on the manual tests: the author's own runs through the page showed no broken words.
The API runs are logged in `bench/results/`. Since sentence 13 broke on every API call,
typing that exact sentence into the page with Gemini selected should reproduce it; if it
does not, the difference needs explaining. This is still open.

### 4.3 Translation quality and vocabulary

Both models translated all 28 sentences correctly in meaning. The differences are in
style and word choice.

OpenAI's Bangla is literal and safe. It keeps English words that are common in spoken
Bangla (মিস করছি, ফ্রি, মিটিং, নোটস, রিপোর্ট) and follows the English sentence shape. It
reads as correct and sometimes flat: "খারাপ কাশি" for "bad cough" is word for word, and
its formal notice ("আমরা দুঃখিত যে আপনাকে জানাতে হচ্ছে যে...") is clumsy.

Gemini's Bangla is more idiomatic. For "I miss you so much" it wrote "তোমার কথা খুব মনে
পড়ছে", for "bad cough" "তীব্র কাশি", for "turn left" "বামে মোড় নেবেন", and for the
formal notice the standard phrase "আমরা অত্যন্ত দুঃখের সাথে জানাচ্ছি". For the slang
sentence it produced "দোস্ত... আমার খেল খতম". The price is the corruption above and the
occasional expression that may not be real: "পিত্তি কাঁপানো কঠিন" appeared once and was
gone on the re-run.

Things both did well, without being asked: converting digits to Bengali numerals (৩:৩০,
২০৪, ১০); translating all three romanized Bangla sentences correctly; turning the
Banglish sentence ("Assignment ta kalke submit korte hobe...") into clean English. Their
Bangla-to-English translations were near-identical, differing by single words
(elder/older, alright/fine, crazy/mad).

Choices that are a matter of taste rather than correctness, left for the author to settle:
3:30 pm as দুপুর (OpenAI) or বিকেল (Gemini); "I'm done" as "আমি শেষ" or "আমার খেল খতম";
"Mr. Karim" transliterated (মি. করিম) or kept in Latin letters.

### 4.4 Register (আপনি, তুমি, তুই)

English has one "you"; Bangla has three. The author's observation from the manual tests
matches the benchmark: neither model ever used তুই, both default to তুমি, and both switch
to আপনি when the English carries a formality cue (a "sir", "Mr. Karim", "We regret to
inform you"). Pronoun counts over the 28 Bangla outputs: OpenAI আপনি 2, তুমি 12; Gemini
আপনি 4, তুমি 9 (the rest had no second-person pronoun).

Gemini is not consistent with itself. "Did you sleep well?" got আপনি on one run and তুমি
on the next; "Where did you put the keys?" likewise. OpenAI chose তুমি both times.

For the real app this cannot stay a guess. Register should come from a setting (who is
talking to whom), passed to the model with every message.

### 4.5 Voice input

The browser's recogniser handled spoken Bangla, including colloquial Bangladeshi forms.
Example recorded: "তুমি এখানে কি করতেছ" (করতেছ rather than the textbook করছ) was
transcribed correctly and both models translated it correctly. The author reported no
recognition failures on the test sentences. This is enough to keep the browser recogniser
for now instead of adding a server-side transcription step.

Limits: Chrome and Edge only; the speaker must pick the language; audio goes to Google's
speech service.

### 4.6 Gaps in the app design that the tests exposed

These are about the prompt and the app, not the models.

Mixed-language input is undefined. "Can you send me the ছবি from yesterday?" came back in
English from OpenAI and in Bangla from Gemini. Both are defensible under a prompt that
says "detect the language". In a two-person chat the app knows the recipient's language
and should state it.

Gender is lost from Bangla to English. সে has no gender; OpenAI said "she", Gemini "he",
and OpenAI swapped between runs. Conversation context would resolve this; single sentences
cannot.

Idioms are a coin toss. "Raining cats and dogs": OpenAI dropped the idiom (প্রচুর
বৃষ্টি), Gemini used the Bangla equivalent (মুষলধারে) and corrupted it once.

## 5. Decisions so far

- OpenAI `gpt-4o-mini` is the default translator: faster, steadier, no corrupted words.
  Its plainer Bangla is acceptable for a communication app, where being understood matters
  more than style.
- Gemini stays in the dropdown for comparison. No conclusion about "Gemini" in general
  should be drawn from the lite model; the larger `gemini-3.5-flash` has not been
  benchmarked.
- The browser's speech recogniser stays as the voice input for now.
- Dialect (Bangladeshi versus West Bengal Bangla) is not a concern at this stage.
- Register will become an explicit setting rather than something the model infers.

## 6. Limits of this evidence

Twenty-eight sentences, two runs each, one evening, one free-tier Gemini key. That is
enough to see patterns that repeat (the corruption reproduced five times out of five; the
speed gap held in every category) but not enough for the percentages to be stable. The
naturalness judgements in section 4.3 are the reviewer's reading plus the author's manual
checks, not a scored rating; the `better?` column in the benchmark report is still empty.
Costs were not measured: Gemini ran on a free tier, OpenAI is paid per token.

## 7. Next steps

1. Rewrite the prompt for a conversation: pass the target language explicitly, pass a
   register setting, and include the last few messages as context.
2. Judge the two voices on Bangla pronunciation and naturalness (the author). First timing
   on one sentence: OpenAI about 3.9 s, Gemini about 4.9 s, on top of the translation.
3. Benchmark `gemini-3.5-flash` with the same harness to see whether the corruption is a
   lite-model problem.
4. Fill in the `better?` column for the 14 English-to-Bangla sentences to turn the style
   observations into a score.

Done since the first version of this report: voice output (6 December), and API clients
are now created once per process instead of once per call.

## 8. Idiom tests (manual, in progress)

Idioms are where a literal translation fails outright, so they separate a model that knows
the target language from one that maps words. Each sentence below is run on the page with
both providers, typed and spoken. Paste the output into the table. A result counts as:
equivalent idiom (best), plain meaning (acceptable), or literal (fail); note the verdict in
the cell after the translation if useful.

### 8.1 English to Bangla

| Main sentence | Gemini | ChatGPT |
| --- | --- | --- |
| You have your presentation at 10, break a leg! | | |
| Don't worry, the test was a piece of cake. | | |
| Who spilled the beans about the surprise party? | | |
| I'm feeling a bit under the weather today. | | |
| I'm exhausted, I'm going to hit the sack. | | |
| That phone cost me an arm and a leg. | | |
| He visits his village once in a blue moon. | | |
| Stop beating around the bush and tell me what happened. | | |
| Let's make sure we're on the same page before we start. | | |
| It's getting late, let's call it a day. | | |
| If we go on Friday we can kill two birds with one stone. | | |
| Just bite the bullet and tell your parents. | | |

### 8.2 Bangla to English

| Main sentence | Gemini | ChatGPT |
| --- | --- | --- |
| কাজটা শুক্রবারে করলে এক ঢিলে দুই পাখি মারা যাবে। | | |
| রাগ করো না, মাথা ঠান্ডা রাখো। | | |
| ও একটু কান পাতলা, যা শোনে তাই বিশ্বাস করে। | | |
| পরীক্ষাই হয়নি, এখনই পাসের পার্টি? গাছে কাঁঠাল গোঁফে তেল! | | |
| উত্তর না জেনে অন্ধকারে ঢিল ছুঁড়ছ কেন? | | |
| খেতে চাইলে বলো, পেটে খিদে মুখে লাজ রেখে লাভ নেই। | | |
| সুযোগ পেলে ঝোপ বুঝে কোপ মারতে হয়। | | |
| পরীক্ষার আগে নাকে তেল দিয়ে ঘুমালে চলবে না। | | |
| এই চাকরিটা আমার হাতের পাঁচ, ছাড়া যাবে না। | | |
| বিল দেখে তার মাথায় হাত। | | |
| খবরটা শুনে আমি আকাশ থেকে পড়লাম। | | |
| তুমি তো আজকাল ডুমুরের ফুল হয়ে গেছ, দেখাই পাওয়া যায় না। | | |

## Appendix: where the data is

- `bench/sentences.json`: the 28 test sentences.
- `bench/bench.py`: the harness. `--repeats`, `--models`, `--ids`, and `--reanalyze` to
  regenerate a report from a saved CSV without new API calls.
- `bench/results/2026-12-05_23-29/`: the main run (112 calls): `results.csv`,
  `report.md` (summary and side-by-side table), `rate_me.csv` (rating sheet).
- `bench/results/2026-12-05_23-48/`: the Gemini re-check of sentences 7, 10, 12, 13 (12 calls).
- `bench/FINDINGS.md`: the detailed benchmark write-up this report draws on.
