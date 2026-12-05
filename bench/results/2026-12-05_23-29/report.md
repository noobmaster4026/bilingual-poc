# Translation benchmark, 2026-12-05_23-29

28 sentences x 2 runs x 2 models = 112 calls. Latency includes the app's own overhead (a new API client per call), so it matches what a user of the web page sees.

## Summary

| metric | openai (gpt-4o-mini) | gemini (gemini-3.5-flash-lite) |
|---|---|---|
| calls | 56 | 56 |
| errors / timeouts | 0 | 0 |
| latency median (s) | 0.92 | 1.45 |
| latency p90 (s) | 1.19 | 2.59 |
| latency min / max (s) | 0.69 / 2.53 | 0.79 / 3.75 |
| direction correct | 56/56 | 56/56 |
| mixed-script glitches (e.g. আগkal) | 0 | 4 |
| untranslated English words in Bangla output | 0 | 2 |
| extra text beyond the translation | 0 | 0 |
| consistency | 22/28 sentences identical across runs | 14/28 sentences identical across runs |
| register used in Bangla output (apni/tumi/tui) | apni: 2, tumi: 12 | apni: 4, tumi: 9 |

## Median latency by category (s)

| category | openai | gemini |
|---|---|---|
| culture | 0.85 | 1.67 |
| daily | 0.98 | 1.25 |
| directions | 0.91 | 2.88 |
| emotion | 0.91 | 1.52 |
| formal | 0.81 | 1.05 |
| greeting | 1.84 | 1.81 |
| idiom | 1.02 | 1.95 |
| loanwords | 0.85 | 1.64 |
| long | 1.15 | 1.44 |
| medical | 1.09 | 1.72 |
| mixed | 0.89 | 1.27 |
| names | 0.89 | 2.39 |
| numbers | 0.96 | 1.40 |
| question | 0.96 | 1.72 |
| romanized | 0.98 | 1.65 |
| slang | 0.72 | 2.05 |

## Side by side (first run of each)

Rate naturalness yourself in the last column: which output would a native speaker actually say? Flags: DIR = wrong direction, MIX = mixed-script token, LAT = Latin words left in Bangla, XTRA = extra text, ERR = failed call.

| # | cat | input | openai | gemini | words only in openai / only in gemini | flags | better? |
|---|---|---|---|---|---|---|---|
| 1 | greeting | Good morning! Did you sleep well? | শুভ সকাল! তুমি কি ভালো ঘুমিয়েছ? | সুপ্রভাত! আপনি কি ভালোভাবে ঘুমাতে পেরেছেন? | ঘুমিয়েছ তুমি ভালো শুভ সকাল / আপনি ঘুমাতে পেরেছেন ভালোভাবে সুপ্রভাত |  |  |
| 2 | daily | I'll be 10 minutes late, sorry. Order me a tea. | আমি ১০ মিনিট দেরিতে আসব, দুঃখিত। আমার জন্য একটি চা অর্ডার করে দিও। | আমার ১০ মিনিট দেরি হবে, দুঃখিত। আমার জন্য এক কাপ চা অর্ডার করো। | আমি আসব একটি করে দিও দেরিতে / এক করো কাপ দেরি হবে |  |  |
| 3 | question | Where did you put the keys to the car? | তুমি গাড়ির চাবিগুলো কোথায় রেখেছ? | আপনি গাড়ির চাবি কোথায় রেখেছেন? | চাবিগুলো তুমি রেখেছ / আপনি চাবি রেখেছেন |  |  |
| 4 | numbers | The meeting is at 3:30 pm on Friday, room 204. | মিটিংটি শুক্রবার দুপুর ৩:৩০ টায়, রুম ২০৪-এ। | বৈঠকটি শুক্রবার বিকেল ৩:৩০ মিনিটে, রুম ২০৪-এ। | টায় দুপুর মিটিংটি / বিকেল বৈঠকটি মিনিটে |  |  |
| 5 | names | Please send the report to Mr. Karim by Friday. | দয়া করে রিপোর্টটি শুক্রবারের মধ্যে মি. করিমের কাছে পাঠান। | শুক্রবার Mr. Karim-এর কাছে রিপোর্টটি পাঠিয়ে দিন। | করিমের করে দয়া পাঠান মধ্যে মি শুক্রবারের / karim mr এর দিন পাঠিয়ে শুক্রবার | gemini:LAT |  |
| 6 | slang | Bro the exam was crazy hard, I'm done. | ভাই, পরীক্ষা ছিল খুব কঠিন, আমি শেষ। | দোস্ত, পরীক্ষাটা জাস্ট পিত্তি কাঁপানো কঠিন ছিল, আমার খেল খতম। | আমি খুব পরীক্ষা ভাই শেষ / আমার কাঁপানো খতম খেল জাস্ট দোস্ত পরীক্ষাটা পিত্তি |  |  |
| 7 | idiom | It's raining cats and dogs, let's wait it out. | বৃষ্টি হচ্ছে প্রচুর, চল অপেক্ষা করি। | মুধারে বৃষ্টি হচ্ছে, চলো বৃষ্টি কমা পর্যন্ত অপেক্ষা করি। | চল প্রচুর / কমা চলো পর্যন্ত মুধারে |  |  |
| 8 | emotion | I miss you so much. Call me when you're free. | আমি তোমাকে খুব মিস করছি। যখন তোমার ফ্রি সময় হবে আমাকে ফোন করো। | তোমার কথা খুব মনে পড়ছে। তুমি ফাঁকা থাকলে আমাকে কল দিও। | আমি করছি করো তোমাকে ফোন ফ্রি মিস যখন সময় হবে / কথা কল তুমি থাকলে দিও পড়ছে ফাঁকা মনে |  |  |
| 9 | medical | She has had a fever and a bad cough since Tuesday. | তার মঙ্গলবার থেকে জ্বর এবং খারাপ কাশি হয়েছে। | মঙ্গলবার থেকে তার জ্বর এবং তীব্র কাশি হয়েছে। | খারাপ হয়েছে / তীব্র হয়েছে |  |  |
| 10 | directions | Turn left after the mosque, then it's the second building on the right. | মসজিদের পরে বামে ঘুরুন, তারপর এটি ডান দিকে দ্বিতীয় ভবন। | মসজিদের পর বামে মোড় নেবেন, তারপর ডানপাশের দ্বিতীয় ভবনটি। | এটি ঘুরুন ডান দিকে দ্বিতীয় পরে ভবন / ডানপাশের দ্বিতীয় নেবেন পর ভবনটি মোড় |  |  |
| 11 | formal | We regret to inform you that your application was not successful. | আমরা দুঃখিত যে আপনাকে জানাতে হচ্ছে যে আপনার আবেদন সফল হয়নি। | আমরা অত্যন্ত দুঃখের সাথে জানাচ্ছি যে আপনার আবেদনটি সফল হয়নি। | আপনাকে আবেদন জানাতে দুঃখিত হচ্ছে হয়নি / অত্যন্ত আবেদনটি জানাচ্ছি দুঃখের সাথে হয়নি |  |  |
| 12 | long | If you can't make it to class tomorrow, let me know tonight so I can share the notes with you before the quiz. | যদি তুমি কাল ক্লাসে আসতে না পারো, তাহলে আমাকে আজ রাতে জানাও যাতে আমি কুইজের আগে তোমার সাথে নোটগুলো শেয়ার করতে পারি। | আগkal যদি ক্লাসে আসতে না পারো, তবে কুইজের আগে নোটগুলো তোমার সাথে শেয়ার করার জন্য আমাকে আজ রাতেই জানিয়ে দিও। | আমি করতে কাল জানাও তাহলে তুমি পারি যাতে রাতে / আগkal করার জন্য জানিয়ে তবে দিও রাতেই | gemini:MIX |  |
| 13 | daily | See you tomorrow at the library, bring your notes. | কাল লাইব্রেরিতে দেখা হবে, তোমার নোটস নিয়ে আসো। | আগkal লাইব্রেরিতে দেখা হবে, তোমার নোটগুলো সাথে এনো। | আসো কাল নিয়ে নোটস / আগkal এনো নোটগুলো সাথে | gemini:MIX |  |
| 14 | question | Didn't you say you'd already paid the electricity bill? | তুমি কি বলোনি যে তুমি ইতিমধ্যে বিদ্যুৎ বিল পরিশোধ করে দিয়েছ? | তুমি কি বলোনি যে তুমি আগেই বিদ্যুতের বিল দিয়ে দিয়েছ? | ইতিমধ্যে করে দিয়েছ পরিশোধ বিদ্যুৎ / আগেই দিয়ে দিয়েছ বিদ্যুতের |  |  |
| 15 | daily | আমার মাথা ব্যথা করছে, আজ ক্লাসে যাব না। | I have a headache, I won't go to class today. | I have a headache, I won't go to class today. |  /  |  |  |
| 16 | daily | আজ অনেক বৃষ্টি হচ্ছে, ছাতা নিয়ে যেও। | It's raining a lot today, take an umbrella. | It's raining a lot today, take an umbrella with you. |  / with you |  |  |
| 17 | slang | তুই কি পাগল হয়ে গেছিস? এত টাকা কে দেবে? | Are you crazy? Who will give that much money? | Have you gone mad? Who will pay so much money? | are crazy give that / gone have mad pay so |  |  |
| 18 | formal | দয়া করে আগামীকালের মধ্যে ফর্মটি পূরণ করে জমা দিন। | Please fill out and submit the form by tomorrow. | Please fill out and submit the form by tomorrow. |  /  |  |  |
| 19 | culture | ভাত খেয়েছ? না খেলে চলে এসো, একসাথে খাই। | Have you eaten rice? If not, come over, let's eat together. | Have you eaten rice? If not, come over and let's eat together. |  / and |  |  |
| 20 | loanwords | আমার বড় ভাই ঢাকায় একটা সফটওয়্যার কোম্পানিতে কাজ করে। | My elder brother works at a software company in Dhaka. | My older brother works at a software company in Dhaka. | elder / older |  |  |
| 21 | numbers | ঘড়িতে এখন সাড়ে তিনটা বাজে, বাস আসতে আরও বিশ মিনিট লাগবে। | It's half past three on the clock, and it will take another twenty minutes for the bus to arrive. | It is half past three by the watch, and the bus will take another twenty minutes to arrive. | clock for on s / by is watch |  |  |
| 22 | emotion | মন খারাপ করো না, সব ঠিক হয়ে যাবে। | Don't be sad, everything will be alright. | Don't be sad, everything will be fine. | alright / fine |  |  |
| 23 | idiom | সে তো মায়ের চোখের মণি, তাকে কিছু বলা যাবে না। | She is the apple of her mother's eye, nothing can be said to her. | He is the apple of his mother's eye, nothing can be said to him. | her she / he him his |  |  |
| 24 | romanized | ami bhalo achi, tumi kemon acho? | I am fine, how are you? | I am fine, how are you? |  /  |  |  |
| 25 | romanized | kal meeting ta 3 tay, thik ache? | The meeting is at 3 tomorrow, is that okay? | Tomorrow's meeting is at 3 PM, right? | okay that the / pm right s |  |  |
| 26 | romanized | amar phone e charge nai, pore call dibo. | My phone is out of charge, I'll call later. | My phone is out of charge, I will call you later. | ll / will you |  |  |
| 27 | mixed | Assignment ta kalke submit korte hobe, tumi ki finish korso? | The assignment has to be submitted by tomorrow, have you finished it? | The assignment has to be submitted tomorrow, have you finished it? | by /  |  |  |
| 28 | mixed | Can you send me the ছবি from yesterday? | Can you send me the picture from yesterday? | আপনি কি আমাকে গতকালের ছবিটা পাঠাতে পারেন? | can from me picture send the yesterday you / আপনি আমাকে কি গতকালের ছবিটা পাঠাতে পারেন |  |  |
