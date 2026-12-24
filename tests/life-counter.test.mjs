import test from "node:test";
import assert from "node:assert/strict";
import { createLifeCounter, lifeRhythm } from "../src/life-counter.js";
import { createAudioController } from "../src/audio.js";

test("LP feedback responds to changes, ignores redraws and resets on restart", t => {
  let next;
  globalThis.document = { hidden:false };
  globalThis.requestAnimationFrame = callback => { next = callback; return 1; };
  globalThis.cancelAnimationFrame = () => { next = null; };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  const panel = {dataset:{}};
  const label = {dataset:{}, closest:() => panel};
  const sounds = [];
  const motion = {matches:false};
  const update = createLifeCounter(label, (name, progress) => sounds.push([name,progress]), motion);
  update(4000, 1, true);
  assert.equal(sounds.length,0);
  const start = performance.now();
  update(3100, 1, true);
  assert.equal(panel.dataset.delta, "−900");
  assert.equal(label.dataset.count, "4000");
  update(3100, 1, true);
  assert.equal(sounds.length,0);
  assert.equal(lifeRhythm(-900).duration,1200);
  next(start+360);
  assert.equal(label.dataset.count, "3850");
  assert.deepEqual(sounds,[["lp-down",0]]);
  for (let i=1; i<6; i++) next(start+360+i*170);
  assert.equal(sounds.length,6);
  assert.equal(label.dataset.count, undefined);
  assert.deepEqual(sounds.at(-1),["lp-down",1]);
  motion.matches = true;
  update(4400, 1, true);
  assert.equal(label.dataset.count, "4400");
  assert.equal(panel.dataset.delta, "+1300");
  next(performance.now()+250);
  assert.deepEqual(sounds.at(-1),["lp-up",0]);
  update(0, 1, true);
  assert.equal(panel.dataset.delta, "−4400");
  update(4000, 2, true);
  assert.equal(next, null);
  assert.equal(panel.dataset.delta, undefined);
  assert.equal(label.dataset.count, undefined);
});

test("LP sounds descend for damage, ascend for recovery and respect mute", t => {
  const notes = [];
  let soundOn = true;
  globalThis.window = {AudioContext: class {
    currentTime = 0;
    createGain() { return {connect(){}, gain:{setValueAtTime(){}, exponentialRampToValueAtTime(){}}}; }
    createOscillator() { return {connect(){}, start(){}, stop(){}, frequency:{setValueAtTime: n => notes.push(n)}}; }
  }};
  t.after(() => { delete globalThis.window; });
  const {playSound} = createAudioController({getSettings:() => ({soundOn})});
  for (const name of ["lp-down","lp-up"]) {
    playSound(name,0);
    playSound(name,0.5);
  }
  assert.ok(notes[0] > notes[3] && notes[6] < notes[8]);
  soundOn = false;
  playSound("lp-down",1);
  assert.equal(notes.length,10);
});

test("decoded summon and LP samples follow the counter and stop on mute", async t => {
  const sources = [];
  const settings = {soundOn:true};
  t.mock.method(globalThis, "fetch", async url => ({ok:true, arrayBuffer:async () => url}));
  globalThis.window = {AudioContext: class {
    createGain() { return {connect(){}, gain:{}}; }
    async decodeAudioData(data) { return data; }
    createBufferSource() {
      const source = {connect(){}, playbackRate:{}, start(){}, stop(){this.stopped=true;}};
      sources.push(source);
      return source;
    }
  }};
  t.after(() => { delete globalThis.window; });
  const controller = createAudioController({getSettings:() => settings});
  controller.ensureAudio();
  await new Promise(resolve => setImmediate(resolve));
  for (const name of ["summon","lp-down","lp-down","lp-up","lp-up"]) {
    controller.playSound(name, sources.length % 2 ? 0 : 1);
  }
  assert.deepEqual(sources.map(s => s.buffer), ["summon","lp-down","lp-down","lp-up","lp-up"].map(n => `assets/sfx/${n}.wav`));
  assert.ok(sources[1].playbackRate.value > sources[2].playbackRate.value);
  assert.ok(sources[3].playbackRate.value < sources[4].playbackRate.value);
  controller.setVoiceOn(false);
  assert.ok(sources.every(s => !s.stopped));
  controller.setSoundOn(false);
  controller.playSound("summon");
  assert.equal(sources.length, 5);
  assert.ok(sources.every(s => s.stopped));
});
