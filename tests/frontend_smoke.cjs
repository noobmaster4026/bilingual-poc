// Dependency-free browser regression checks using Chrome and simulated model responses.
// Run from the repository root: node tests/frontend_smoke.cjs
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const {spawn} = require('node:child_process');
const assert = require('node:assert/strict');
const root = process.cwd();
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'bilingual-speech-ui-'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let mode = 'success', delay = 0;
const calls = [];
const wav = Buffer.alloc(44 + 48000);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ',8); wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22); wav.writeUInt32LE(24000,24); wav.writeUInt32LE(48000,28); wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34); wav.write('data',36); wav.writeUInt32LE(48000,40);
const server = http.createServer(async (req,res) => {
  if (req.method === 'POST') {
    assert.equal(req.url, '/interpret', 'No chained translation/TTS endpoints may be called');
    let body = ''; for await (const chunk of req) body += chunk;
    const data = JSON.parse(body), requestMode = mode;
    calls.push(data);
    await sleep(delay);
    res.setHeader('Content-Type','application/json');
    if (requestMode === 'error') {res.statusCode=502;res.end(JSON.stringify({detail:'Test voice unavailable. Please try again.'}));return;}
    res.end(JSON.stringify({audio:wav.toString('base64'),mime_type:'audio/wav',subtitles:requestMode==='no-subtitles'?'':data.target==='bn-BD'?'আপনি কেমন আছেন?':data.target==='ar-QA'?'هلا، شلونك؟':'Hello, how are you?',provider:data.provider,target:data.target,seconds:2.4,mode:data.audio?'speech-to-speech':'text-to-speech'}));
    return;
  }
  const name=req.url==='/'?'index.html':req.url.slice(1);
  if(!['index.html','style.css','script.js','capture-worklet.js'].includes(name)){res.writeHead(404);res.end();return;}
  res.setHeader('Content-Type',name.endsWith('.css')?'text/css':name.endsWith('.js')?'text/javascript':'text/html');
  res.end(fs.readFileSync(path.join(root,'frontend',name)));
});
let chrome,ws;
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port;
  const executable=process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  chrome=spawn(executable,['--headless=new','--remote-debugging-port=0',`--user-data-dir=${path.join(output,'profile')}`,'--no-first-run','--no-default-browser-check','--disable-background-networking','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','about:blank'],{windowsHide:true,stdio:'ignore'});
  const active=path.join(output,'profile','DevToolsActivePort');
  for(let i=0;i<100&&!fs.existsSync(active);i++)await sleep(100);
  const debugPort=fs.readFileSync(active,'utf8').split('\n')[0];
  const targets=await(await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);
  await new Promise(r=>ws.addEventListener('open',r,{once:true}));
  let next=0;const pending=new Map(), errors=[];
  ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id){const p=pending.get(msg.id);pending.delete(msg.id);msg.error?p.reject(msg.error):p.resolve(msg.result);}else if(msg.method==='Runtime.exceptionThrown')errors.push(msg.params.exceptionDetails.text);});
  const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++next;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
  const run=async expression=>{const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw new Error(JSON.stringify(r.exceptionDetails));return r.result.value;};
  const wait=async expression=>{for(let i=0;i<120;i++){if(await run(expression))return;await sleep(50);}throw new Error('Timed out: '+expression);};
  const shot=async name=>{const r=await cdp('Page.captureScreenshot',{format:'png',captureBeyondViewport:true});fs.writeFileSync(path.join(output,name),Buffer.from(r.data,'base64'));};
  const click=async id=>run(`document.getElementById('${id}').click()`);
  await cdp('Runtime.enable');await cdp('Page.enable');await cdp('Emulation.setFocusEmulationEnabled',{enabled:true});
  await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:1050,deviceScaleFactor:1,mobile:false});
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/`});
  await wait(`document.readyState==='complete' && !!document.getElementById('micbtn')`);
  assert.equal(await run(`document.getElementById('type-panel').open`),false);
  await shot('desktop.png');
  // Real browser media capture/AudioWorklet/resampling, with a fake microphone.
  await click('micbtn');
  await wait(`document.getElementById('voice-stage').dataset.state==='recording'`);
  await sleep(1300);
  await shot('recording.png');
  await click('micbtn');
  await wait(`!document.getElementById('playback').hidden`);
  assert.equal(calls.length,1);
  assert.equal(calls[0].provider,'gemini');
  assert.ok(calls[0].audio && !('text' in calls[0]));
  assert.ok(Buffer.from(calls[0].audio,'base64').length>=12800);
  assert.equal(await run(`getComputedStyle(document.getElementById('out')).direction`),'rtl');
  assert.equal(await run(`recording === null`),true,'Microphone must be released after recording');
  await sleep(1200);await click('replaybtn');await sleep(50);
  assert.equal(calls.length,1,'Replay must not call the model');
  await shot('translated.png');
  await cdp('Browser.grantPermissions',{origin:`http://127.0.0.1:${port}`,permissions:['clipboardReadWrite','clipboardSanitizedWrite']});
  await click('copybtn');await wait(`document.getElementById('copy-label').textContent==='Copied!'`);
  await click('showsubtitles');assert.equal(await run(`document.getElementById('subtitle-section').hidden`),true);await click('showsubtitles');
  // Bengali typed alternative and Voice-2 mapping.
  await run(`document.getElementById('provider').value='openai';document.getElementById('provider').dispatchEvent(new Event('change'));document.getElementById('target').value='bn-BD';document.getElementById('target').dispatchEvent(new Event('change'));document.getElementById('type-panel').open=true;document.getElementById('text').value='Hello';document.getElementById('text').dispatchEvent(new Event('input'));document.getElementById('autoplay').checked=false`);
  await click('typebtn');await wait(`document.getElementById('voice-stage').dataset.state==='ready'`);
  assert.equal(calls.at(-1).provider,'openai');assert.equal(calls.at(-1).target,'bn-BD');assert.equal(calls.at(-1).text,'Hello');
  await click('swapbtn');assert.equal(await run(`document.getElementById('source').value`),'bn-BD');assert.equal(await run(`document.getElementById('target').value`),'en');
  // Cancellation must discard a late provider response.
  delay=350;await click('typebtn');await click('cancelbtn');await sleep(500);
  assert.equal(await run(`document.getElementById('playback').hidden`),true);
  delay=0;mode='error';await click('typebtn');await wait(`!document.getElementById('feedback').hidden`);
  assert.equal(await run(`document.getElementById('micbtn').disabled`),false);
  mode='no-subtitles';await click('typebtn');await wait(`!document.getElementById('playback').hidden`);
  assert.equal(await run(`document.getElementById('subtitle-note').hidden`),false);
  assert.equal(await run(`document.getElementById('copybtn').disabled`),true);
  // Cancel an active recording; no upload and no live mic afterward.
  const before=calls.length;await click('micbtn');await wait(`document.getElementById('voice-stage').dataset.state==='recording'`);await click('cancelbtn');await sleep(100);
  assert.equal(calls.length,before);assert.equal(await run(`recording===null`),true);
  // Permission denial is recoverable.
  await run(`window.savedGetMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('denied','NotAllowedError')}`);
  await click('micbtn');await wait(`document.getElementById('voice-stage').dataset.state==='error'`);
  assert.ok(await run(`document.getElementById('feedback').textContent.includes('blocked')`));
  await run(`navigator.mediaDevices.getUserMedia=window.savedGetMedia;reset();document.getElementById('type-panel').open=false`);
  for(const width of [390,320,768]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:1100,deviceScaleFactor:1,mobile:false});assert.equal(await run(`document.documentElement.scrollWidth<=window.innerWidth`),true,`Overflow at ${width}px`);if(width===390)await shot('mobile.png');}
  assert.deepEqual(errors,[]);
  console.log('PASS: real microphone capture with fake device, PCM upload, direct endpoint only, RTL, replay, subtitles, clipboard, Bengali, Voice-2, cancellation, errors, permissions, responsive layout.');
  console.log('Screenshots: '+output);
  await cdp('Browser.close');
})().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();server.close();});
