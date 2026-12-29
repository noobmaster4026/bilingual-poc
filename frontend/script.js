const API_URL = "";
const $ = id => document.getElementById(id);
const textEl = $("text");
const providerEl = $("provider");
const outEl = $("out");
const player = $("player");
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let lastTranslation = "";
let lastProvider = "";
let translationRequest = null;
let audioRequest = null;
let audioUrl = "";
let recognition = null;
let revision = 0;
let voiceTimer = null;
let copyTimer = null;

function voiceName(provider) {
  return Array.from(providerEl.options).find(option => option.value === provider)?.textContent || "Selected voice";
}

function feedback(message = "") {
  $("feedback").textContent = message;
  $("feedback").hidden = !message;
}

function updateControls() {
  const listening = Boolean(recognition);
  $("btn").disabled = !textEl.value.trim() || Boolean(translationRequest) || listening;
  $("translate-label").textContent = translationRequest ? "Translating…" : "Translate";
  $("btn").classList.toggle("working", Boolean(translationRequest));
  $("clearbtn").disabled = !textEl.value && !lastTranslation && !listening;
  $("speakbtn").disabled = !lastTranslation || Boolean(audioRequest) || listening;
  $("speakbtn").classList.toggle("working", Boolean(audioRequest));
  $("speak-label").textContent = audioRequest ? "Preparing…" : !player.paused ? "Pause" : audioUrl ? "Listen again" : "Listen";
  $("copybtn").disabled = !lastTranslation;
  $("micbtn").disabled = !SpeechRecognition;
  $("micbtn").classList.toggle("listening", listening);
  $("micbtn").setAttribute("aria-pressed", String(listening));
  $("micbtn").setAttribute("aria-label", listening ? "Stop microphone" : "Start microphone");
  $("miclang").disabled = listening;
  providerEl.disabled = listening;
  textEl.readOnly = listening;
  document.querySelectorAll("[data-example]").forEach(button => { button.disabled = listening; });
  $("output-panel").setAttribute("aria-busy", String(Boolean(translationRequest)));
}

function resetResult() {
  revision++;
  translationRequest?.abort();
  audioRequest?.abort();
  translationRequest = null;
  audioRequest = null;
  clearInterval(voiceTimer);
  clearTimeout(copyTimer);
  player.pause();
  player.removeAttribute("src");
  player.load();
  player.hidden = true;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = "";
  lastTranslation = "";
  lastProvider = "";
  outEl.textContent = "";
  outEl.hidden = true;
  $("empty-state").hidden = false;
  $("meta").textContent = "";
  $("voicestatus").textContent = "";
  $("result-language").textContent = "Ready when you are";
  $("copy-label").textContent = "Copy";
  feedback();
  updateControls();
}

async function translate(fromVoice = false) {
  const text = textEl.value.trim();
  if (!text || translationRequest || recognition) return;
  resetResult();
  const currentRevision = revision;
  const controller = new AbortController();
  translationRequest = controller;
  $("empty-state").hidden = true;
  outEl.hidden = false;
  outEl.textContent = "Finding the right words…";
  $("result-language").textContent = "Translating";
  updateControls();
  try {
    const response = await fetch(API_URL + "/translate", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, provider: providerEl.value }), signal: controller.signal,
    });
    if (!response.ok) throw new Error("translation");
    const data = await response.json();
    if (currentRevision !== revision) return;
    if (!data.translation?.trim()) throw new Error("empty");
    lastTranslation = data.translation;
    lastProvider = data.provider;
    outEl.textContent = lastTranslation;
    const isArabic = /[\u0600-\u06ff]/.test(lastTranslation);
    outEl.lang = isArabic ? "ar-QA" : "en";
    $("result-language").textContent = isArabic ? "Qatari Arabic" : "English";
    $("meta").textContent = `${voiceName(lastProvider)} · ${data.seconds}s`;
  } catch (error) {
    if (currentRevision !== revision || error.name === "AbortError") return;
    outEl.hidden = true;
    $("empty-state").hidden = false;
    $("result-language").textContent = "Try again";
    feedback("We couldn’t translate that just now. Check your connection and try again, or choose another voice.");
  } finally {
    if (currentRevision === revision) {
      translationRequest = null;
      updateControls();
    }
  }
  if (currentRevision === revision && lastTranslation && fromVoice && $("autoplay").checked) speak();
}

async function playAudio(currentRevision) {
  try {
    await player.play();
    if (currentRevision === revision) $("voicestatus").textContent = "Use the player to pause or replay your translation.";
  } catch (error) {
    if (currentRevision !== revision) return;
    $("voicestatus").textContent = error.name === "NotAllowedError"
      ? "Your audio is ready. Press play below to listen."
      : "Audio couldn’t play. Try the player below or translate again.";
  }
  updateControls();
}

async function speak() {
  if (!lastTranslation || audioRequest || recognition) return;
  if (!player.paused) { player.pause(); return; }
  const currentRevision = revision;
  if (audioUrl) { await playAudio(currentRevision); return; }
  feedback();
  const controller = new AbortController();
  audioRequest = controller;
  const started = Date.now();
  const updateWait = () => {
    const seconds = Math.floor((Date.now() - started) / 1000);
    $("voicestatus").textContent = seconds < 10
      ? `Preparing your audio with ${voiceName(lastProvider)}…`
      : `Still preparing your audio · ${seconds}s. You can keep reading while you wait.`;
  };
  updateWait();
  voiceTimer = setInterval(updateWait, 1000);
  updateControls();
  try {
    const response = await fetch(API_URL + "/speak", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: lastTranslation, provider: lastProvider }), signal: controller.signal,
    });
    if (!response.ok) throw new Error("voice");
    const blob = await response.blob();
    if (currentRevision !== revision) return;
    if (!blob.size || !blob.type.startsWith("audio/")) throw new Error("empty audio");
    clearInterval(voiceTimer);
    audioUrl = URL.createObjectURL(blob);
    player.src = audioUrl;
    player.hidden = false;
    await playAudio(currentRevision);
  } catch (error) {
    if (currentRevision !== revision || error.name === "AbortError") return;
    $("voicestatus").textContent = "Audio couldn’t be prepared. Press Listen to try again.";
  } finally {
    if (currentRevision === revision) {
      clearInterval(voiceTimer);
      audioRequest = null;
      updateControls();
    }
  }
}

function stopListening() {
  if (!recognition) return;
  const active = recognition;
  recognition = null;
  active.abort();
  $("micstatus").textContent = "";
  updateControls();
}

function startListening() {
  if (!SpeechRecognition) return;
  resetResult();
  const active = new SpeechRecognition();
  recognition = active;
  active.lang = $("miclang").value;
  active.interimResults = true;
  active.continuous = false;
  let heard = "";
  let hadError = false;
  active.onstart = () => {
    if (recognition !== active) return;
    $("micstatus").textContent = "Listening… speak now. Press the microphone again to finish.";
  };
  active.onresult = event => {
    if (recognition !== active) return;
    // Rebuild the transcript: interim events also include previous final results.
    heard = Array.from(event.results, result => result[0].transcript).join(" ");
    textEl.value = heard;
    updateControls();
  };
  active.onerror = event => {
    if (recognition !== active) return;
    hadError = true;
    const messages = {
      "not-allowed": "Microphone access is blocked. Allow it in your browser’s site settings.",
      "service-not-allowed": "Speech recognition is unavailable in this browser. You can still type your message.",
      "no-speech": "No speech detected. Press the microphone to try again.",
      "audio-capture": "No microphone found. Connect one or type your message.",
      "network": "The speech service couldn’t connect. Check your connection and try again.",
    };
    $("micstatus").textContent = messages[event.error] || "The microphone stopped. Try again or type your message.";
  };
  active.onend = () => {
    if (recognition !== active) return;
    recognition = null;
    updateControls();
    if (!hadError && heard.trim()) {
      $("micstatus").textContent = "";
      translate(true);
    } else if (!hadError) {
      $("micstatus").textContent = "We didn’t catch anything. Press the microphone to try again.";
    }
  };
  updateControls();
  try { active.start(); } catch {
    recognition = null;
    $("micstatus").textContent = "The microphone couldn’t start. Try again or type your message.";
    updateControls();
  }
}

$("btn").addEventListener("click", () => translate());
$("speakbtn").addEventListener("click", speak);
$("micbtn").addEventListener("click", () => recognition ? recognition.stop() : startListening());
$("clearbtn").addEventListener("click", () => {
  stopListening();
  textEl.value = "";
  resetResult();
  $("micstatus").textContent = SpeechRecognition ? "" : "Microphone input isn’t supported here. You can still type your message.";
  textEl.focus();
});
textEl.addEventListener("input", resetResult);
providerEl.addEventListener("change", resetResult);
textEl.addEventListener("keydown", event => {
  if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); translate(); }
});
document.querySelectorAll("[data-example]").forEach(button => {
  button.addEventListener("click", () => {
    textEl.value = button.dataset.example;
    resetResult();
    textEl.focus();
  });
});
$("copybtn").addEventListener("click", async () => {
  if (!lastTranslation) return;
  const currentRevision = revision;
  try {
    await navigator.clipboard.writeText(lastTranslation);
    if (currentRevision !== revision) return;
    $("copy-label").textContent = "Copied!";
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { $("copy-label").textContent = "Copy"; }, 2000);
  } catch {
    if (currentRevision === revision) feedback("Copy isn’t available here. Select the translation text and copy it manually.");
  }
});
["play", "pause", "ended"].forEach(event => player.addEventListener(event, updateControls));
if (!SpeechRecognition) $("micstatus").textContent = "Microphone input isn’t supported here. You can still type your message.";
updateControls();
