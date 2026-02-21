// Procedural Audio Engine - Background music & sound effects using Web Audio API

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext();
  }
  return audioContext;
}

// Pentatonic scale notes (traditional East Asian feel)
const PENTATONIC_NOTES = [
  261.63, 293.66, 329.63, 392.0, 440.0,   // C4, D4, E4, G4, A4
  523.25, 587.33, 659.25, 783.99, 880.0,   // C5, D5, E5, G5, A5
];

const BASS_NOTES = [
  65.41, 73.42, 82.41, 98.0, 110.0,        // C2, D2, E2, G2, A2
  130.81, 146.83, 164.81, 196.0, 220.0,    // C3, D3, E3, G3, A3
];

class MusicEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isPlaying = false;
  private nextNoteTime = 0;
  private schedulerTimer: number | null = null;
  private volume = 0.3;
  private reverbNode: ConvolverNode | null = null;

  // Pre-composed melody patterns (intervals in pentatonic scale)
  private melodyPatterns = [
    [0, 2, 4, 3, 2, 1, 0, 2],
    [4, 3, 2, 0, 1, 2, 3, 4],
    [0, 1, 2, 4, 5, 4, 2, 1],
    [5, 4, 3, 2, 1, 0, 1, 2],
    [2, 3, 4, 5, 6, 5, 4, 3],
    [0, 4, 2, 5, 3, 1, 0, 2],
  ];

  private currentPattern = 0;
  private noteIndex = 0;
  private tempo = 72; // BPM - slow, meditative

  async init() {
    this.ctx = getAudioContext();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.volume;

    // Create reverb for ambient feel
    this.reverbNode = await this.createReverb();
    this.masterGain.connect(this.reverbNode);
    this.reverbNode.connect(this.ctx.destination);

    // Also direct connection for clarity
    const dryGain = this.ctx.createGain();
    dryGain.gain.value = 0.6;
    this.masterGain.connect(dryGain);
    dryGain.connect(this.ctx.destination);
  }

  private async createReverb(): Promise<ConvolverNode> {
    const ctx = this.ctx!;
    const convolver = ctx.createConvolver();
    const rate = ctx.sampleRate;
    const length = rate * 3; // 3 second reverb
    const impulse = ctx.createBuffer(2, length, rate);

    for (let channel = 0; channel < 2; channel++) {
      const channelData = impulse.getChannelData(channel);
      for (let i = 0; i < length; i++) {
        channelData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.5);
      }
    }

    convolver.buffer = impulse;
    return convolver;
  }

  private playTone(
    frequency: number,
    startTime: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.15
  ) {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.value = frequency;

    // ADSR envelope
    gain.gain.setValueAtTime(0, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.05);
    gain.gain.exponentialRampToValueAtTime(volume * 0.7, startTime + duration * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  private playKoto(frequency: number, startTime: number, duration: number) {
    if (!this.ctx || !this.masterGain) return;

    // Koto-like plucked string using harmonics
    const harmonics = [1, 2, 3, 4, 5];
    const amplitudes = [0.12, 0.06, 0.03, 0.015, 0.008];

    harmonics.forEach((h, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'sine';
      osc.frequency.value = frequency * h;

      const amp = amplitudes[i];
      gain.gain.setValueAtTime(0, startTime);
      gain.gain.linearRampToValueAtTime(amp, startTime + 0.01);
      gain.gain.exponentialRampToValueAtTime(amp * 0.3, startTime + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(startTime);
      osc.stop(startTime + duration + 0.1);
    });
  }

  private scheduleNotes() {
    if (!this.ctx || !this.isPlaying) return;

    const secondsPerBeat = 60.0 / this.tempo;

    while (this.nextNoteTime < this.ctx.currentTime + 0.2) {
      const pattern = this.melodyPatterns[this.currentPattern];
      const noteIdx = pattern[this.noteIndex % pattern.length];

      // Melody note (koto-like)
      if (Math.random() > 0.15) {
        this.playKoto(PENTATONIC_NOTES[noteIdx], this.nextNoteTime, secondsPerBeat * 1.8);
      }

      // Bass drone every 4 beats
      if (this.noteIndex % 4 === 0) {
        const bassIdx = noteIdx % BASS_NOTES.length;
        this.playTone(BASS_NOTES[bassIdx], this.nextNoteTime, secondsPerBeat * 4, 'sine', 0.08);
      }

      // Ambient pad every 8 beats
      if (this.noteIndex % 8 === 0) {
        const padFreq = PENTATONIC_NOTES[noteIdx] * 0.5;
        this.playTone(padFreq, this.nextNoteTime, secondsPerBeat * 8, 'sine', 0.04);
        this.playTone(padFreq * 1.5, this.nextNoteTime, secondsPerBeat * 8, 'sine', 0.025);
      }

      this.noteIndex++;

      // Change pattern periodically
      if (this.noteIndex % 16 === 0) {
        this.currentPattern = Math.floor(Math.random() * this.melodyPatterns.length);
      }

      this.nextNoteTime += secondsPerBeat;
    }

    this.schedulerTimer = window.setTimeout(() => this.scheduleNotes(), 100);
  }

  async start() {
    if (this.isPlaying) return;

    if (!this.ctx) {
      await this.init();
    }

    if (this.ctx!.state === 'suspended') {
      await this.ctx!.resume();
    }

    this.isPlaying = true;
    this.nextNoteTime = this.ctx!.currentTime + 0.1;
    this.scheduleNotes();
  }

  stop() {
    this.isPlaying = false;
    if (this.schedulerTimer !== null) {
      clearTimeout(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain) {
      this.masterGain.gain.value = this.volume;
    }
  }

  getVolume(): number {
    return this.volume;
  }

  getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

// Sound effects
export function playStoneSound(isCapture: boolean = false) {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') ctx.resume();

  const now = ctx.currentTime;

  if (isCapture) {
    // Capture sound - deeper, more resonant
    [220, 165, 130].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.15, now + i * 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3 + i * 0.05);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.05);
      osc.stop(now + 0.4 + i * 0.05);
    });
  } else {
    // Stone placement - crisp click
    const bufferSize = ctx.sampleRate * 0.08;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < bufferSize; i++) {
      const t = i / ctx.sampleRate;
      // Sharp attack with rapid decay - like stone on wood
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 60) * 0.5
        + Math.sin(2 * Math.PI * 800 * t) * Math.exp(-t * 40) * 0.3
        + Math.sin(2 * Math.PI * 1200 * t) * Math.exp(-t * 50) * 0.2;
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const gain = ctx.createGain();
    gain.gain.value = 0.4;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.start(now);
  }
}

export function playUISound(type: 'click' | 'hover' | 'success' | 'error') {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') ctx.resume();

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  let stopTime = now + 0.1;

  switch (type) {
    case 'click':
      osc.frequency.value = 600;
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      stopTime = now + 0.15;
      break;
    case 'hover':
      osc.frequency.value = 800;
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      stopTime = now + 0.1;
      break;
    case 'success':
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.1);
      osc.frequency.setValueAtTime(784, now + 0.2);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      stopTime = now + 0.5;
      break;
    case 'error':
      osc.frequency.value = 200;
      osc.type = 'sawtooth';
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      stopTime = now + 0.3;
      break;
  }

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(stopTime);
}

export const musicEngine = new MusicEngine();
