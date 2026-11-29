import { FXSettings } from '../types';

const WORKLET_CODE = `
class NanoTuneFXProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pcmL = null;
    this.pcmR = null;
    this.totalFrames = 0;
    this.sampleRateIn = 44100;
    this.cursor = 0;
    this.playedFrames = 0;
    this.playing = false;
    this.ended = false;

    // Smooth clickless envelope (~14ms ramp)
    this.ampEnv = 0.0;
    this.targetEnv = 0.0;
    this.envStep = 1.0 / Math.max(64, sampleRate * 0.014);

    this.speed = 1.0;
    this.pitch = 0.0;
    this.linkPitch = true;

    this.sSpeed = 1.0;
    this.sPitch = 0.0;

    // Granular overlap-add state for independent speed & pitch
    this.BLOCK = 1024;
    this.HALF = 512;
    this.grainTailL = new Float32Array(this.HALF);
    this.grainTailR = new Float32Array(this.HALF);
    this.blockOutL = new Float32Array(this.BLOCK);
    this.blockOutR = new Float32Array(this.BLOCK);
    this.blockReadPos = this.BLOCK;
    this.hann = new Float32Array(this.BLOCK);
    for (let i = 0; i < this.BLOCK; i++) {
      this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (this.BLOCK - 1)));
    }
    this.samplesSincePos = 0;
    this.posIntervalSamples = Math.max(256, Math.round(sampleRate * 0.05));

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (msg.type === 'load') {
        this.pcmL = msg.left;
        this.pcmR = msg.right;
        this.totalFrames = msg.left.length;
        this.sampleRateIn = msg.sampleRate || 44100;
        this.cursor = Math.max(0, Math.min(this.totalFrames, (msg.startMs / 1000) * this.sampleRateIn));
        this.playedFrames = this.cursor;
        this.playing = Boolean(msg.playing);
        this.ampEnv = 0.0;
        this.targetEnv = this.playing ? 1.0 : 0.0;
        this.ended = false;
        this.blockReadPos = this.BLOCK;
        this.grainTailL.fill(0);
        this.grainTailR.fill(0);
        this.samplesSincePos = 0;
      } else if (msg.type === 'play') {
        if (this.pcmL && !this.ended) {
          this.playing = true;
          this.targetEnv = 1.0;
        }
      } else if (msg.type === 'pause') {
        this.targetEnv = 0.0;
      } else if (msg.type === 'stop') {
        this.targetEnv = 0.0;
        this.ended = false;
      } else if (msg.type === 'seek') {
        if (this.pcmL) {
          this.cursor = Math.max(0, Math.min(this.totalFrames, (msg.ms / 1000) * this.sampleRateIn));
          this.playedFrames = this.cursor;
          this.ended = false;
          this.ampEnv = 0.0;
          this.targetEnv = this.playing ? 1.0 : 0.0;
          this.blockReadPos = this.BLOCK;
          this.grainTailL.fill(0);
          this.grainTailR.fill(0);
        }
      } else if (msg.type === 'params') {
        this.speed = msg.speed;
        this.pitch = msg.pitch;
        this.linkPitch = msg.linkPitch;
      }
    };
  }

  sampleAt(arr, idx) {
    if (idx < 0 || idx >= this.totalFrames - 1) return 0;
    const i0 = Math.floor(idx);
    const frac = idx - i0;
    return arr[i0] * (1 - frac) + arr[i0 + 1] * frac;
  }

  renderGranularBlock() {
    const srScale = this.sampleRateIn / sampleRate;
    const pitchFactor = Math.pow(2, this.sPitch / 12) * srScale;
    const hopIn = this.HALF * this.sSpeed * srScale;

    for (let i = 0; i < this.HALF; i++) {
      const g0Idx = this.cursor + i * pitchFactor;
      const g0L = this.sampleAt(this.pcmL, g0Idx) * this.hann[i];
      const g0R = this.sampleAt(this.pcmR, g0Idx) * this.hann[i];
      this.blockOutL[i] = this.grainTailL[i] + g0L;
      this.blockOutR[i] = this.grainTailR[i] + g0R;
    }

    for (let i = 0; i < this.HALF; i++) {
      const g0Idx = this.cursor + (this.HALF + i) * pitchFactor;
      const g0L = this.sampleAt(this.pcmL, g0Idx) * this.hann[this.HALF + i];
      const g0R = this.sampleAt(this.pcmR, g0Idx) * this.hann[this.HALF + i];

      const g1Idx = this.cursor + hopIn + i * pitchFactor;
      const g1L = this.sampleAt(this.pcmL, g1Idx) * this.hann[i];
      const g1R = this.sampleAt(this.pcmR, g1Idx) * this.hann[i];

      this.blockOutL[this.HALF + i] = g0L + g1L;
      this.blockOutR[this.HALF + i] = g0R + g1R;
    }

    for (let i = 0; i < this.HALF; i++) {
      const g1Idx = this.cursor + hopIn + (this.HALF + i) * pitchFactor;
      this.grainTailL[i] = this.sampleAt(this.pcmL, g1Idx) * this.hann[this.HALF + i];
      this.grainTailR[i] = this.sampleAt(this.pcmR, g1Idx) * this.hann[this.HALF + i];
    }

    this.cursor += hopIn * 2.0;
    this.playedFrames += hopIn * 2.0;
    this.blockReadPos = 0;
  }

  stepEnv() {
    if (this.ampEnv < this.targetEnv) {
      this.ampEnv = Math.min(this.targetEnv, this.ampEnv + this.envStep);
    } else if (this.ampEnv > this.targetEnv) {
      this.ampEnv = Math.max(this.targetEnv, this.ampEnv - this.envStep);
    }
    return this.ampEnv;
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const outL = out[0];
    const outR = out[1] || out[0];

    if ((!this.playing && this.ampEnv <= 0.0001) || !this.pcmL || this.ended) {
      outL.fill(0);
      if (outR !== outL) outR.fill(0);
      return true;
    }

    this.sSpeed += (this.speed - this.sSpeed) * 0.15;
    const targetPitch = this.linkPitch ? 0 : this.pitch;
    this.sPitch += (targetPitch - this.sPitch) * 0.15;

    const srScale = this.sampleRateIn / sampleRate;
    const useGranular = !this.linkPitch && Math.abs(this.sPitch) > 0.05;

    if (!useGranular) {
      const step = Math.max(0.35, Math.min(2.2, this.sSpeed * srScale));
      for (let i = 0; i < outL.length; i++) {
        if (this.cursor >= this.totalFrames) {
          outL.fill(0, i);
          if (outR !== outL) outR.fill(0, i);
          this.ended = true;
          this.playing = false;
          this.ampEnv = 0.0;
          this.targetEnv = 0.0;
          this.port.postMessage({ type: 'ended' });
          break;
        }
        const env = this.stepEnv();
        if (this.targetEnv === 0.0 && env <= 0.0001) {
          outL.fill(0, i);
          if (outR !== outL) outR.fill(0, i);
          this.playing = false;
          break;
        }
        outL[i] = this.sampleAt(this.pcmL, this.cursor) * env;
        outR[i] = this.sampleAt(this.pcmR, this.cursor) * env;
        this.cursor += step;
        this.playedFrames += step;
      }
      this.blockReadPos = this.BLOCK;
    } else {
      for (let i = 0; i < outL.length; i++) {
        if (this.cursor >= this.totalFrames) {
          outL.fill(0, i);
          if (outR !== outL) outR.fill(0, i);
          this.ended = true;
          this.playing = false;
          this.ampEnv = 0.0;
          this.targetEnv = 0.0;
          this.port.postMessage({ type: 'ended' });
          break;
        }
        const env = this.stepEnv();
        if (this.targetEnv === 0.0 && env <= 0.0001) {
          outL.fill(0, i);
          if (outR !== outL) outR.fill(0, i);
          this.playing = false;
          break;
        }
        if (this.blockReadPos >= this.BLOCK) {
          this.renderGranularBlock();
        }
        outL[i] = this.blockOutL[this.blockReadPos] * env;
        outR[i] = this.blockOutR[this.blockReadPos] * env;
        this.blockReadPos++;
      }
    }

    this.samplesSincePos += outL.length;
    if (this.playing && this.samplesSincePos >= this.posIntervalSamples && this.sampleRateIn > 0) {
      this.samplesSincePos = 0;
      this.port.postMessage({
        type: 'pos',
        ms: Math.round((this.playedFrames / this.sampleRateIn) * 1000),
      });
    }
    return true;
  }
}
registerProcessor('nanotune-fx-processor', NanoTuneFXProcessor);
`;

function createSoftClipCurve(): Float32Array<ArrayBuffer> {
  const n = 2048;
  const buf = new ArrayBuffer(n * 4);
  const curve = new Float32Array(buf);
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = Math.tanh(x * 0.86) / 0.86;
  }
  return curve;
}

function createHallImpulse(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const len = Math.floor(sr * 0.84);
  const buf = ctx.createBuffer(2, len, sr);
  for (let ch = 0; ch < 2; ch++) {
    const data = buf.getChannelData(ch);
    let prev = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = Math.exp(-t * 3.8);
      const fadeIn = Math.min(1.0, t / 0.025);
      const white = Math.random() * 2 - 1;
      prev = 0.55 * white + 0.45 * prev;
      data[i] = prev * env * fadeIn * 0.42;
    }
  }
  return buf;
}

export class NanoTuneAudioEngine {
  private ctx: AudioContext | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private workletReady = false;
  private workletLoading: Promise<void> | null = null;

  // DSP nodes
  private inputNode: GainNode | null = null;
  private bassFilter: BiquadFilterNode | null = null;
  private headroomGain: GainNode | null = null;
  private dryGain: GainNode | null = null;
  private convolver: ConvolverNode | null = null;
  private wetGain: GainNode | null = null;
  private shaper: WaveShaperNode | null = null;
  private lofiFilter: BiquadFilterNode | null = null;
  private masterGain: GainNode | null = null;

  // Fallback AudioBufferSourceNode mode if AudioWorklet unavailable
  private decodedBuffer: AudioBuffer | null = null;
  private fallbackSource: AudioBufferSourceNode | null = null;
  private fallbackStartCtxTime = 0;
  private fallbackStartOffsetSec = 0;

  // Small LRU decode cache (up to 3 tracks) for instant prev/next replay
  private bufferCache = new Map<string, AudioBuffer>();

  private isPlaying = false;
  private currentPosMs = 0;
  private lastPosPerfMs = 0;
  private durationMs = 0;
  private volume = 0.85;
  private fx: FXSettings = {
    speed: 1.0,
    pitch: 0.0,
    linkPitch: true,
    bass: 0.0,
    reverb: 0.0,
    lofi: false,
  };

  private onPosCallback?: (ms: number) => void;
  private onEndedCallback?: () => void;
  private onStateCallback?: (playing: boolean) => void;
  private loadGen = 0;
  private fallbackTimer: number | null = null;

  public setCallbacks(cbs: {
    onPosition?: (ms: number) => void;
    onEnded?: () => void;
    onStateChange?: (playing: boolean) => void;
  }) {
    this.onPosCallback = cbs.onPosition;
    this.onEndedCallback = cbs.onEnded;
    this.onStateCallback = cbs.onStateChange;
  }

  private async ensureContext(): Promise<AudioContext> {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildDspChain(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
    }
    if (!this.workletReady && !this.workletLoading && this.ctx.audioWorklet) {
      this.workletLoading = (async () => {
        try {
          const blob = new Blob([WORKLET_CODE], { type: 'application/javascript' });
          const url = URL.createObjectURL(blob);
          await this.ctx!.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          this.workletNode = new AudioWorkletNode(this.ctx!, 'nanotune-fx-processor', {
            numberOfInputs: 0,
            numberOfOutputs: 1,
            outputChannelCount: [2],
          });
          this.workletNode.port.onmessage = (e) => {
            const msg = e.data;
            if (msg.type === 'pos') {
              this.currentPosMs = Math.min(this.durationMs || msg.ms, msg.ms);
              this.lastPosPerfMs = performance.now();
              this.onPosCallback?.(this.currentPosMs);
            } else if (msg.type === 'ended') {
              this.isPlaying = false;
              this.currentPosMs = this.durationMs;
              this.lastPosPerfMs = performance.now();
              this.onStateCallback?.(false);
              this.onEndedCallback?.();
            }
          };
          this.workletNode.connect(this.inputNode!);
          this.workletReady = true;
        } catch {
          this.workletReady = false;
        }
      })();
    }
    if (this.workletLoading) {
      await this.workletLoading;
    }
    return this.ctx;
  }

  private buildDspChain(ctx: AudioContext) {
    this.inputNode = ctx.createGain();
    this.headroomGain = ctx.createGain();
    this.bassFilter = ctx.createBiquadFilter();
    this.bassFilter.type = 'lowshelf';
    this.bassFilter.frequency.value = 155;
    this.bassFilter.gain.value = 0;

    this.dryGain = ctx.createGain();
    this.dryGain.gain.value = 1.0;

    this.convolver = ctx.createConvolver();
    this.convolver.buffer = createHallImpulse(ctx);

    this.wetGain = ctx.createGain();
    this.wetGain.gain.value = 0.0;

    this.shaper = ctx.createWaveShaper();
    this.shaper.curve = createSoftClipCurve();
    this.shaper.oversample = 'none';

    this.lofiFilter = ctx.createBiquadFilter();
    this.lofiFilter.type = 'lowpass';
    this.lofiFilter.frequency.value = 22000;
    this.lofiFilter.Q.value = 0.7071;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.volume;

    this.inputNode.connect(this.headroomGain);
    this.headroomGain.connect(this.bassFilter);

    this.bassFilter.connect(this.dryGain);
    this.bassFilter.connect(this.convolver);
    this.convolver.connect(this.wetGain);

    this.dryGain.connect(this.shaper);
    this.wetGain.connect(this.shaper);

    this.shaper.connect(this.lofiFilter);
    this.lofiFilter.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    this.applyDspParams();
  }

  public updateFx(nextFx: FXSettings) {
    this.fx = { ...nextFx };
    if (this.workletNode && this.workletReady) {
      this.workletNode.port.postMessage({
        type: 'params',
        speed: this.fx.speed,
        pitch: this.fx.pitch,
        linkPitch: this.fx.linkPitch,
      });
    } else if (this.fallbackSource) {
      this.fallbackSource.playbackRate.value = this.fx.speed;
      this.fallbackSource.detune.value = this.fx.linkPitch ? 0 : this.fx.pitch * 100;
    }
    this.applyDspParams();
  }

  private applyDspParams() {
    if (
      !this.ctx ||
      !this.bassFilter ||
      !this.headroomGain ||
      !this.dryGain ||
      !this.wetGain ||
      !this.lofiFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    this.bassFilter.gain.setTargetAtTime(this.fx.bass * 12.5, now, 0.02);
    this.headroomGain.gain.setTargetAtTime(1.0 - 0.18 * this.fx.bass, now, 0.02);
    this.dryGain.gain.setTargetAtTime(1.0 - 0.12 * this.fx.reverb, now, 0.02);
    this.wetGain.gain.setTargetAtTime(this.fx.reverb * 0.72, now, 0.02);
    const targetFreq = this.fx.lofi ? 1400 : 21000;
    this.lofiFilter.frequency.setTargetAtTime(targetFreq, now, 0.03);
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  private stopFallbackSource() {
    if (this.fallbackTimer !== null) {
      window.clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.fallbackSource) {
      this.fallbackSource.onended = null;
      try {
        this.fallbackSource.stop();
      } catch {
        // ignore
      }
      this.fallbackSource.disconnect();
      this.fallbackSource = null;
    }
  }

  private startFallbackFromMs(ms: number, autoPlay: boolean) {
    if (!this.ctx || !this.decodedBuffer || !this.inputNode) return;
    this.stopFallbackSource();
    this.fallbackStartOffsetSec = Math.max(0, Math.min(this.decodedBuffer.duration, ms / 1000));
    if (!autoPlay) {
      this.isPlaying = false;
      this.onStateCallback?.(false);
      return;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.decodedBuffer;
    src.playbackRate.value = this.fx.speed;
    src.detune.value = this.fx.linkPitch ? 0 : this.fx.pitch * 100;
    src.connect(this.inputNode);
    const gen = this.loadGen;
    src.onended = () => {
      if (gen === this.loadGen && this.isPlaying) {
        this.isPlaying = false;
        this.onStateCallback?.(false);
        this.onEndedCallback?.();
      }
    };
    this.fallbackStartCtxTime = this.ctx.currentTime;
    this.lastPosPerfMs = performance.now();
    src.start(0, this.fallbackStartOffsetSec);
    this.fallbackSource = src;
    this.isPlaying = true;
    this.onStateCallback?.(true);

    this.fallbackTimer = window.setInterval(() => {
      if (!this.ctx || !this.isPlaying) return;
      const elapsed = (this.ctx.currentTime - this.fallbackStartCtxTime) * this.fx.speed;
      this.currentPosMs = Math.min(
        this.durationMs,
        Math.round((this.fallbackStartOffsetSec + elapsed) * 1000),
      );
      this.lastPosPerfMs = performance.now();
      this.onPosCallback?.(this.currentPosMs);
    }, 50);
  }

  private cacheBuffer(url: string, buf: AudioBuffer) {
    if (this.bufferCache.has(url)) {
      this.bufferCache.delete(url);
    }
    this.bufferCache.set(url, buf);
    if (this.bufferCache.size > 3) {
      const oldestKey = this.bufferCache.keys().next().value;
      if (oldestKey) this.bufferCache.delete(oldestKey);
    }
  }

  public clearCache() {
    this.stopFallbackSource();
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'stop' });
    }
    this.isPlaying = false;
    this.decodedBuffer = null;
    this.currentPosMs = 0;
    this.durationMs = 0;
    this.bufferCache.clear();
    this.onStateCallback?.(false);
  }

  public async loadAndPlay(audioUrl: string, startPlaying: boolean = true): Promise<number> {
    const gen = ++this.loadGen;
    // Immediately stop any currently playing audio cleanly before decoding next track
    this.stopFallbackSource();
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'stop' });
    }
    this.isPlaying = false;
    this.currentPosMs = 0;
    this.lastPosPerfMs = performance.now();
    this.onStateCallback?.(false);

    const ctx = await this.ensureContext();
    if (gen !== this.loadGen) return 0;

    let audioBuf = this.bufferCache.get(audioUrl);
    if (!audioBuf) {
      const resp = await fetch(audioUrl);
      const arrayBuf = await resp.arrayBuffer();
      if (gen !== this.loadGen) return 0;

      audioBuf = await ctx.decodeAudioData(arrayBuf);
      if (gen !== this.loadGen) return 0;
      this.cacheBuffer(audioUrl, audioBuf);
    }

    this.decodedBuffer = audioBuf;
    this.durationMs = Math.round(audioBuf.duration * 1000);

    if (this.workletReady && this.workletNode) {
      const left = audioBuf.getChannelData(0).slice();
      const right = (
        audioBuf.numberOfChannels > 1 ? audioBuf.getChannelData(1) : audioBuf.getChannelData(0)
      ).slice();

      this.workletNode.port.postMessage({
        type: 'params',
        speed: this.fx.speed,
        pitch: this.fx.pitch,
        linkPitch: this.fx.linkPitch,
      });
      // Transfer buffers for zero-copy instant handoff to audio thread
      this.workletNode.port.postMessage(
        {
          type: 'load',
          left,
          right,
          sampleRate: audioBuf.sampleRate,
          startMs: 0,
          playing: startPlaying,
        },
        [left.buffer, right.buffer],
      );
      this.isPlaying = startPlaying;
      this.lastPosPerfMs = performance.now();
      this.onStateCallback?.(startPlaying);
    } else {
      this.startFallbackFromMs(0, startPlaying);
    }

    return this.durationMs;
  }

  public async play() {
    if (!this.decodedBuffer) return;
    await this.ensureContext();
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'play' });
      this.isPlaying = true;
      this.lastPosPerfMs = performance.now();
      this.onStateCallback?.(true);
    } else {
      this.startFallbackFromMs(this.currentPosMs, true);
    }
  }

  public pause() {
    if (!this.isPlaying) return;
    this.currentPosMs = this.getPositionMs();
    this.isPlaying = false;
    this.onStateCallback?.(false);

    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'pause' });
    } else if (this.ctx) {
      this.stopFallbackSource();
    }
  }

  public seekMs(ms: number) {
    const clamped = Math.max(0, Math.min(this.durationMs, ms));
    this.currentPosMs = clamped;
    this.lastPosPerfMs = performance.now();
    this.onPosCallback?.(clamped);
    if (this.workletReady && this.workletNode) {
      this.workletNode.port.postMessage({ type: 'seek', ms: clamped });
    } else if (this.decodedBuffer) {
      this.startFallbackFromMs(clamped, this.isPlaying);
    }
  }

  public getPositionMs(): number {
    if (!this.isPlaying || !this.lastPosPerfMs) {
      return this.currentPosMs;
    }
    // Smooth 60fps interpolation between 50ms worklet ticks for crisp .ELRC lyrics
    const dt = Math.max(0, performance.now() - this.lastPosPerfMs) * this.fx.speed;
    return Math.min(this.durationMs || this.currentPosMs + dt, this.currentPosMs + dt);
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public hasLoadedBuffer(): boolean {
    return this.decodedBuffer !== null;
  }
}
