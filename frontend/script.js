const $ = id => document.getElementById(id);
const player = $('player');
const languageNames = { en: 'English', 'ar-QA': 'Qatari Arabic', 'bn-BD': 'Bangladeshi Bangla' };
let state = 'idle';
let revision = 0;
let recording = null;
let request = null;
let audioUrl = '';
let subtitles = '';
let interval = null;
let animation = null;
let copyTimer = null;
let started = 0;

function setState(next, title, hint) {
  state = next;
  $('voice-stage').dataset.state = state;
  const defaults = {
    idle: ['Tap to speak', 'Speak your message, then tap again to translate.'],
    requesting: ['Opening your microphone…', 'Allow microphone access when your browser asks.'],
    recording: ['Listening to you', 'Tap the stop button when you’ve finished speaking.'],
    processing: ['Translating your voice…', 'Your spoken translation is on its way.'],
    ready: ['Your translation is ready', 'Listen below, or tap the microphone for your next message.'],
    playing: ['Listen to the translation', 'Tap the microphone whenever you’re ready to speak again.'],
    error: ['Let’s try that again', 'Tap the microphone to record a new message.'],
  };
  $('status-title').textContent = title || defaults[state][0];
  $('status-hint').textContent = hint || defaults[state][1];
  updateControls();
}

function updateControls() {
  const busy = ['requesting', 'recording', 'processing'].includes(state);
  ['source', 'target', 'provider', 'swapbtn'].forEach(id => { $(id).disabled = busy; });
  $('micbtn').disabled = state === 'requesting' || state === 'processing';
  $('micbtn').setAttribute('aria-pressed', String(state === 'recording'));
  $('micbtn').setAttribute('aria-label', state === 'recording' ? 'Finish recording and translate' : 'Start recording');
  $('mic-icon').setAttribute('href', state === 'recording' ? '#i-stop' : '#i-mic');
  $('cancelbtn').hidden = !busy;
  $('typebtn').disabled = busy || !$('text').value.trim();
  $('text').disabled = busy;
  $('copybtn').disabled = !subtitles;
  $('replay-label').textContent = !player.paused ? 'Pause' : 'Replay';
  $('result').setAttribute('aria-busy', String(state === 'processing'));
}

function feedback(message = '') {
  $('feedback').textContent = message;
  $('feedback').hidden = !message;
}

function stopClock() {
  clearInterval(interval);
  cancelAnimationFrame(animation);
  $('waveform').style.setProperty('--level', 0);
}

function startClock() {
  started = Date.now();
  clearInterval(interval);
  interval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - started) / 1000);
    if (state === 'recording') {
      $('timer').textContent = `${elapsed}s / 30s`;
      if (elapsed >= 30) finishRecording();
    } else if (state === 'processing') {
      $('timer').textContent = `${elapsed}s elapsed`;
      if (elapsed >= 10) $('status-hint').textContent = 'Still translating. Longer messages can take a little more time.';
    }
  }, 250);
}

async function releaseCapture(capture) {
  if (!capture) return;
  if (recording === capture) recording = null;
  capture.stream?.getTracks().forEach(track => { track.onended = null; track.stop(); });
  capture.node?.disconnect();
  capture.source?.disconnect();
  capture.analyser?.disconnect();
  capture.gain?.disconnect();
  if (capture.context && capture.context.state !== 'closed') await capture.context.close().catch(() => {});
}

function clearOutput() {
  player.pause();
  player.removeAttribute('src');
  player.load();
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = '';
  subtitles = '';
  clearTimeout(copyTimer);
  $('copy-label').textContent = 'Copy subtitles';
  $('playback').hidden = true;
  $('playback-hint').textContent = '';
  $('result-meta').textContent = '';
  $('out').textContent = 'Your translated words will appear here.';
  $('out').classList.add('empty');
  $('subtitle-note').hidden = true;
}

function reset() {
  revision++;
  request?.abort();
  request = null;
  stopClock();
  releaseCapture(recording);
  setState('idle');
  clearOutput();
  $('timer').textContent = 'Ready when you are';
  feedback();
  updateControls();
}

function showLevel(capture) {
  if (recording !== capture || state !== 'recording') return;
  const data = new Uint8Array(capture.analyser.fftSize);
  capture.analyser.getByteTimeDomainData(data);
  const volume = Math.sqrt(data.reduce((sum, value) => sum + ((value - 128) / 128) ** 2, 0) / data.length);
  $('waveform').style.setProperty('--level', Math.min(1, volume * 8).toFixed(3));
  animation = requestAnimationFrame(() => showLevel(capture));
}

async function startRecording() {
  reset();
  const currentRevision = revision;
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    feedback('Microphone recording needs a supported browser on HTTPS or localhost. You can use “Type instead” below.');
    setState('error');
    return;
  }
  setState('requesting');
  const capture = { chunks: [], frames: 0 };
  recording = capture;
  try {
    capture.stream = await navigator.mediaDevices.getUserMedia({audio: {channelCount: 1, echoCancellation: true, noiseSuppression: true}, video: false});
    if (currentRevision !== revision) { await releaseCapture(capture); return; }
    capture.context = new AudioContext();
    await capture.context.resume();
    await capture.context.audioWorklet.addModule('capture-worklet.js');
    if (currentRevision !== revision) { await releaseCapture(capture); return; }
    capture.node = new AudioWorkletNode(capture.context, 'microphone-capture');
    capture.node.port.onmessage = event => {
      if (recording !== capture) return;
      if (event.data.flushed) { capture.onFlushed?.(); return; }
      if (event.data.samples) {
        const remaining = 30 * capture.context.sampleRate - capture.frames;
        const chunk = event.data.samples.subarray(0, Math.max(0, remaining));
        if (chunk.length) { capture.chunks.push(chunk); capture.frames += chunk.length; }
        if (capture.frames >= 30 * capture.context.sampleRate && state === 'recording') finishRecording();
      }
    };
    capture.source = capture.context.createMediaStreamSource(capture.stream);
    capture.analyser = capture.context.createAnalyser();
    capture.analyser.fftSize = 256;
    capture.gain = capture.context.createGain();
    capture.gain.gain.value = 0;
    capture.source.connect(capture.analyser).connect(capture.node).connect(capture.gain).connect(capture.context.destination);
    capture.stream.getAudioTracks()[0].onended = () => {
      if (recording !== capture) return;
      reset();
      feedback('The microphone disconnected. Reconnect it and try again.');
      setState('error');
    };
    setState('recording');
    $('timer').textContent = '0s / 30s';
    startClock();
    showLevel(capture);
  } catch (error) {
    await releaseCapture(capture);
    if (currentRevision !== revision) return;
    const messages = {
      NotAllowedError: 'Microphone access was blocked. Allow it in your browser’s site settings, then try again.',
      NotFoundError: 'No microphone was found. Connect one, or use “Type instead”.',
      NotReadableError: 'The microphone is busy or unavailable. Close other recording apps and try again.',
    };
    feedback(messages[error.name] || 'The microphone couldn’t start. Try again, or use “Type instead”.');
    setState('error');
  }
}

async function pcmBase64(capture) {
  const rate = capture.context.sampleRate;
  if (capture.frames < rate * 0.4) throw new Error('That recording was too short. Speak for at least a moment, then tap stop.');
  const samples = new Float32Array(capture.frames);
  let offset = 0, energy = 0;
  for (const chunk of capture.chunks) {
    samples.set(chunk, offset);
    offset += chunk.length;
    for (const sample of chunk) energy += sample * sample;
  }
  if (Math.sqrt(energy / samples.length) < 0.0005) throw new Error('The recording was silent. Check your microphone and try again.');
  const context = new OfflineAudioContext(1, Math.min(480000, Math.floor(samples.length * 16000 / rate)), 16000);
  const buffer = context.createBuffer(1, samples.length, rate);
  buffer.copyToChannel(samples, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  const rendered = (await context.startRendering()).getChannelData(0);
  const bytes = new Uint8Array(rendered.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < rendered.length; i++) {
    const sample = Math.max(-1, Math.min(1, rendered[i]));
    view.setInt16(i * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}

async function finishRecording() {
  if (state !== 'recording' || !recording) return;
  const capture = recording;
  const currentRevision = revision;
  setState('processing');
  stopClock();
  startClock();
  try {
    await new Promise(resolve => {
      const timeout = setTimeout(resolve, 1000);
      capture.onFlushed = () => { clearTimeout(timeout); resolve(); };
      capture.node.port.postMessage('flush');
    });
    await releaseCapture(capture);
    if (currentRevision !== revision) return;
    const audio = await pcmBase64(capture);
    if (currentRevision !== revision) return;
    await interpret({ audio }, currentRevision);
  } catch (error) {
    await releaseCapture(capture);
    if (currentRevision !== revision) return;
    stopClock();
    feedback(error.message || 'The recording couldn’t be prepared. Please try again.');
    setState('error');
    $('timer').textContent = 'Ready to try again';
  }
}

async function play() {
  if (!audioUrl) return;
  if (!player.paused) { player.pause(); return; }
  const currentRevision = revision;
  try { await player.play(); } catch {
    if (currentRevision !== revision) return;
    setState('ready');
    $('playback-hint').textContent = 'Your audio is ready. Press play in the player below to listen.';
  }
}

async function interpret(input, currentRevision) {
  const controller = new AbortController();
  request = controller;
  const timeout = setTimeout(() => controller.abort(), 85000);
  const provider = $('provider').value;
  const target = $('target').value;
  const voiceLabel = $('provider').selectedOptions[0].textContent;
  try {
    const response = await fetch('/interpret', {
      method: 'POST', headers: {'Content-Type': 'application/json'}, signal: controller.signal,
      body: JSON.stringify({...input, provider, source: $('source').value, target}),
    });
    const data = await response.json();
    if (currentRevision !== revision) return;
    if (!response.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Check the selected languages and record a message of up to 30 seconds.');
    if (!data.audio || data.mime_type !== 'audio/wav') throw new Error('No playable translation was returned. Please try again.');
    const bytes = Uint8Array.from(atob(data.audio), char => char.charCodeAt(0));
    audioUrl = URL.createObjectURL(new Blob([bytes], {type: data.mime_type}));
    player.src = audioUrl;
    subtitles = data.subtitles || '';
    $('out').textContent = subtitles;
    $('out').lang = target;
    $('out').classList.remove('empty');
    $('subtitle-note').hidden = Boolean(subtitles);
    $('result-meta').textContent = `${voiceLabel} · ${languageNames[target]} · ${data.seconds}s`;
    $('playback').hidden = false;
    $('timer').textContent = 'Translation complete';
    stopClock();
    setState('ready');
    if ($('autoplay').checked) await play();
  } catch (error) {
    if (currentRevision !== revision) return;
    feedback(error.name === 'AbortError' ? 'The translation took too long. Try a shorter message or select another voice.' : error instanceof TypeError ? 'We couldn’t reach the server. Check your connection and try again.' : error.message);
    stopClock();
    setState('error');
    $('timer').textContent = 'Ready to try again';
  } finally {
    clearTimeout(timeout);
    if (currentRevision === revision) { request = null; updateControls(); }
  }
}

$('micbtn').addEventListener('click', () => state === 'recording' ? finishRecording() : startRecording());
$('cancelbtn').addEventListener('click', reset);
$('clearbtn').addEventListener('click', reset);
$('replaybtn').addEventListener('click', play);
$('typebtn').addEventListener('click', () => {
  const text = $('text').value.trim();
  if (!text || ['requesting', 'recording', 'processing'].includes(state)) return;
  reset();
  setState('processing', 'Translating your message…');
  startClock();
  interpret({text}, revision);
});
$('text').addEventListener('input', updateControls);
$('text').addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {event.preventDefault(); $('typebtn').click();}
});
$('source').addEventListener('change', () => {
  if ($('source').value === $('target').value) $('target').value = ['en', 'ar-QA', 'bn-BD'].find(code => code !== $('source').value);
  reset();
});
$('target').addEventListener('change', () => {
  if ($('target').value === $('source').value) $('source').value = ['en', 'ar-QA', 'bn-BD'].find(code => code !== $('target').value);
  reset();
});
$('provider').addEventListener('change', reset);
$('swapbtn').addEventListener('click', () => {
  const source = $('source').value;
  $('source').value = $('target').value;
  $('target').value = source;
  reset();
});
$('showsubtitles').addEventListener('change', () => { $('subtitle-section').hidden = !$('showsubtitles').checked; });
$('copybtn').addEventListener('click', async () => {
  if (!subtitles) return;
  const currentRevision = revision;
  try {
    await navigator.clipboard.writeText(subtitles);
    if (currentRevision !== revision) return;
    $('copy-label').textContent = 'Copied!';
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => { $('copy-label').textContent = 'Copy subtitles'; }, 2000);
  } catch {
    if (currentRevision === revision) feedback('Copy isn’t available here. Select the subtitles and copy them manually.');
  }
});
player.addEventListener('play', () => { if (audioUrl) { $('playback-hint').textContent = ''; setState('playing'); } });
player.addEventListener('pause', () => { if (state === 'playing') setState('ready'); });
player.addEventListener('ended', () => { if (audioUrl) setState('ready'); });
player.addEventListener('error', () => {
  if (audioUrl) { setState('ready'); $('playback-hint').textContent = 'This audio couldn’t play. Record again or try another voice.'; }
});
window.addEventListener('pagehide', () => { revision++; request?.abort(); releaseCapture(recording); player.pause(); stopClock(); });
setState('idle');
