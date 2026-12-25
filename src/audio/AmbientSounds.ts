/**
 * Procedural Web Audio API ambient soundscape:
 * - gentle low-passed breeze (pink-ish noise)
 * - soft meadow grass rustling (band-passed high-mid noise modulated by breeze)
 * - delicate airy shimmer when seeds disperse
 */
export class AmbientSounds {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private rustleGain: GainNode | null = null;
  private rustleFilter: BiquadFilterNode | null = null;
  private started = false;
  private enabled = true;
  private volume = 0.55;

  public start(): void {
    if (this.started) {
      this.ctx?.resume().catch(() => {});
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.enabled ? this.volume : 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Generate 4 seconds of soft pink-ish noise buffer
      const bufferSize = ctx.sampleRate * 4;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const out = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }

      // Gentle breeze layer
      const windSource = ctx.createBufferSource();
      windSource.buffer = noiseBuffer;
      windSource.loop = true;

      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 280;
      windFilter.Q.value = 0.7;

      const windGain = ctx.createGain();
      windGain.gain.value = 0.08;

      windSource.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSource.start();

      // Soft grass rustle layer
      const rustleSource = ctx.createBufferSource();
      rustleSource.buffer = noiseBuffer;
      rustleSource.loop = true;

      const rustleFilter = ctx.createBiquadFilter();
      rustleFilter.type = 'bandpass';
      rustleFilter.frequency.value = 1850;
      rustleFilter.Q.value = 1.4;

      const rustleGain = ctx.createGain();
      rustleGain.gain.value = 0.03;

      rustleSource.connect(rustleFilter);
      rustleFilter.connect(rustleGain);
      rustleGain.connect(master);
      rustleSource.start();

      this.windFilter = windFilter;
      this.windGain = windGain;
      this.rustleFilter = rustleFilter;
      this.rustleGain = rustleGain;
      this.started = true;
    } catch {
      // Silently fail if Web Audio is unavailable or blocked
    }
  }

  public update(windLevel: number, rustleLevel: number, elapsed: number): void {
    if (!this.started || !this.ctx || !this.windGain || !this.rustleGain || !this.windFilter || !this.rustleFilter) return;
    const now = this.ctx.currentTime;
    const breath = 0.8 + 0.2 * Math.sin(elapsed * 0.42);
    this.windGain.gain.setTargetAtTime(0.05 + windLevel * 0.22 * breath, now, 0.25);
    this.windFilter.frequency.setTargetAtTime(220 + windLevel * 320 * breath, now, 0.25);
    this.rustleGain.gain.setTargetAtTime(0.01 + rustleLevel * 0.085 * breath, now, 0.25);
    this.rustleFilter.frequency.setTargetAtTime(1400 + rustleLevel * 1200, now, 0.3);
  }

  public playSeedDispersal(): void {
    if (!this.started || !this.ctx || !this.masterGain || !this.enabled) return;
    const now = this.ctx.currentTime;

    // Subtle airy puff
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    const freq = 660 + Math.random() * 280;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.45, now + 0.45);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.025, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.6);
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(enabled ? this.volume : 0, this.ctx.currentTime, 0.12);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && this.enabled) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.08);
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }
  public suspend(): void{
    if(this.ctx && this.ctx.state==="running"){
      this.ctx.suspend().catch(()=> {});
    }
  }
  public resume(): void {
    if (this.ctx && this.ctx.state === 'suspended' && this.enabled) {
      this.ctx.resume().catch(() => {});
    }
  }
  public dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.started = false;
  }
}
