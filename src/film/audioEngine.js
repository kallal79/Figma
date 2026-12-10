/**
 * Procedural Web Audio API Cinematic Score Engine for "The Last Thought".
 * Generates evolving ambient synth pads, chapter harmonic progressions,
 * tactile clay-touch chimes, heartbeat/clockwork SFX, and optional voice narration.
 */

export const MODE_CHORDS = {
  void: [110.0, 164.81, 220.0, 329.63],
  brain: [130.81, 196.0, 246.94, 329.63],
  airplane: [146.83, 220.0, 277.18, 369.99],
  book: [123.47, 185.0, 246.94, 293.66],
  clock: [130.81, 174.61, 220.0, 293.66],
  heart: [174.61, 220.0, 261.63, 329.63],
  city: [146.83, 220.0, 261.63, 392.0],
  impermanence: [110.0, 130.81, 164.81, 246.94],
  star: [130.81, 196.0, 261.63, 392.0],
};

export class CinematicAudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.padFilter = null;
    this.padVoices = [];
    this.enabled = false;
    this.volume = 0.45;
    this.currentMode = 'void';
    this.chimeTimer = null;
    this.sfxTimer = null;
    this.narrationEnabled = false;
    this.lastSpokenChapter = -1;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0, this.ctx.currentTime);

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 128;
    this.analyserData = new Uint8Array(this.analyser.frequencyBinCount);

    this.masterGain.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);

    try {
      this.mediaDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.mediaDest);
    } catch {
      this.mediaDest = null;
    }

    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.setValueAtTime(520, this.ctx.currentTime);
    this.padFilter.Q.setValueAtTime(1.2, this.ctx.currentTime);

    const delay = this.ctx.createDelay(1.0);
    delay.delayTime.setValueAtTime(0.38, this.ctx.currentTime);
    const delayFeedback = this.ctx.createGain();
    delayFeedback.gain.setValueAtTime(0.32, this.ctx.currentTime);
    const delayWet = this.ctx.createGain();
    delayWet.gain.setValueAtTime(0.28, this.ctx.currentTime);

    this.padFilter.connect(this.masterGain);
    this.padFilter.connect(delay);
    delay.connect(delayFeedback);
    delayFeedback.connect(delay);
    delay.connect(delayWet);
    delayWet.connect(this.masterGain);

    const chord = MODE_CHORDS.void;
    chord.forEach((freq, i) => {
      const oscA = this.ctx.createOscillator();
      const oscB = this.ctx.createOscillator();
      const voiceGain = this.ctx.createGain();

      oscA.type = i === 0 ? 'triangle' : 'sine';
      oscB.type = 'sine';
      oscA.frequency.setValueAtTime(freq, this.ctx.currentTime);
      oscB.frequency.setValueAtTime(freq * 1.004, this.ctx.currentTime);

      voiceGain.gain.setValueAtTime(i === 0 ? 0.22 : 0.12, this.ctx.currentTime);

      oscA.connect(voiceGain);
      oscB.connect(voiceGain);
      voiceGain.connect(this.padFilter);

      oscA.start();
      oscB.start();
      this.padVoices.push({ oscA, oscB, voiceGain });
    });

    this.startChimeLoop();
    this.startSceneSfxLoop();
  }

  startChimeLoop() {
    if (this.chimeTimer) clearInterval(this.chimeTimer);
    this.chimeTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      const chord = MODE_CHORDS[this.currentMode] || MODE_CHORDS.void;
      const baseFreq = chord[Math.floor(Math.random() * chord.length)] * (Math.random() > 0.4 ? 2 : 4);
      this.playChime(baseFreq, 0.045, 2.4);
    }, 2600);
  }

  startSceneSfxLoop() {
    if (this.sfxTimer) clearInterval(this.sfxTimer);
    this.sfxTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      if (this.currentMode === 'clock') {
        this.playClockTick();
      } else if (this.currentMode === 'heart') {
        this.playHeartbeat();
      }
    }, 900);
  }

  playClockTick() {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.03);
    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.045);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  playHeartbeat() {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const triggerPulse = (offset, peak) => {
      const now = this.ctx.currentTime + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(76, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.16);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.24);
    };
    triggerPulse(0, 0.18);
    triggerPulse(0.18, 0.12);
  }

  playChime(freq, peak = 0.06, duration = 2.0) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.padFilter);

    osc.start(now);
    osc.stop(now + duration + 0.05);
  }

  playTouchChime() {
    if (!this.enabled) return;
    const chord = MODE_CHORDS[this.currentMode] || MODE_CHORDS.void;
    const freq = chord[Math.floor(Math.random() * chord.length)] * 2;
    this.playChime(freq, 0.075, 1.4);
  }

  setVolume(val) {
    this.volume = Math.max(0, Math.min(1, val));
    if (this.enabled && this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.15);
    }
  }

  setEnabled(shouldEnable) {
    this.enabled = shouldEnable;
    if (shouldEnable) {
      this.init();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.8);
      }
    } else if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0.0, this.ctx.currentTime, 0.35);
    }
  }

  setNarrationEnabled(enabled) {
    this.narrationEnabled = enabled;
    if (!enabled && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  speakChapterSubtitle(chapterIndex, text) {
    if (!this.narrationEnabled || !('speechSynthesis' in window)) return;
    if (this.lastSpokenChapter === chapterIndex) return;
    this.lastSpokenChapter = chapterIndex;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.86;
      utter.pitch = 0.94;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {}
  }

  setChapterMode(mode) {
    if (this.currentMode === mode) return;
    this.currentMode = mode;

    if (!this.ctx || !this.padVoices.length) return;
    const now = this.ctx.currentTime;
    const chord = MODE_CHORDS[mode] || MODE_CHORDS.void;

    this.padVoices.forEach((v, idx) => {
      const target = chord[idx % chord.length];
      v.oscA.frequency.setTargetAtTime(target, now, 1.1);
      v.oscB.frequency.setTargetAtTime(target * 1.004, now, 1.1);
    });

    const brightnessMap = {
      void: 420,
      brain: 620,
      airplane: 920,
      book: 680,
      clock: 740,
      heart: 860,
      city: 980,
      impermanence: 460,
      star: 1200,
    };
    this.padFilter.frequency.setTargetAtTime(brightnessMap[mode] || 600, now, 1.2);

    if (this.enabled) {
      this.playChime(chord[2] * 2, 0.06, 2.8);
    }
  }

  getSpectrumData() {
    if (!this.analyser || !this.analyserData || !this.enabled) return null;
    this.analyser.getByteFrequencyData(this.analyserData);
    return this.analyserData;
  }

  getAudioEnergy() {
    const bins = this.getSpectrumData();
    if (!bins) return 0;
    let sum = 0;
    const len = Math.min(24, bins.length);
    for (let i = 0; i < len; i++) sum += bins[i];
    return sum / (len * 255);
  }

  playHarmonicNote(degreeIndex = 0) {
    const chord = MODE_CHORDS[this.currentMode] || MODE_CHORDS.void;
    const base = chord[degreeIndex % chord.length];
    const mult = degreeIndex >= chord.length ? 2 : 1;
    if (!this.enabled) {
      this.setEnabled(true);
    }
    this.playChime(base * mult * 2, 0.11, 2.2);
    return Math.round(base * mult * 2);
  }

  getAudioStream() {
    return this.mediaDest ? this.mediaDest.stream : null;
  }

  dispose() {
    if (this.chimeTimer) clearInterval(this.chimeTimer);
    if (this.sfxTimer) clearInterval(this.sfxTimer);
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
    }
  }
}
