import { AmbientSounds } from './AmbientSounds';

export type MusicStatus = 'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'unavailable';

export interface AudioStateSnapshot {
  musicStatus: MusicStatus;
  musicMuted: boolean;
  musicVolume: number;
  ambientEnabled: boolean;
  ambientVolume: number;
}

const AUDIO_CANDIDATES = [
  '/audio/dandelions.mp3',
  '/audio/dandelions-ruth-b.mp3',
  '/audio/Ruth B. - Dandelions (Audio).mp3',
];

export class AudioManager {
  public readonly ambient = new AmbientSounds();
  private audio: HTMLAudioElement;
  private status: MusicStatus = 'idle';
  private muted = false;
  private volume = 0.72;
  private ambientVolume = 0.55;
  private candidateIndex = 0;
  private objectUrl: string | null = null;
  private wantAutoPlay = false;
  private wasPlayingBeforeHide = false;
  private wasAmbientEnabledBeforeHide = false;
  private listeners = new Set<(state: AudioStateSnapshot) => void>();

  constructor() {
    this.audio = new Audio(AUDIO_CANDIDATES[0]);
    this.audio.loop = true;
    this.audio.preload = 'metadata';
    this.audio.volume = this.volume;

    this.audio.addEventListener('loadstart', () => {
      if (this.status === 'idle') {
        this.status = 'loading';
        this.emit();
      }
    });
    this.audio.addEventListener('canplay', () => {
      if (this.status === 'loading' || this.status === 'idle' || this.status === 'unavailable') {
        this.status = 'ready';
        this.emit();
      }
      if (this.wantAutoPlay && this.audio.paused) {
        this.wantAutoPlay = false;
        this.audio.play().catch(() => {});
      }
    });
    this.audio.addEventListener('playing', () => {
      this.status = 'playing';
      this.emit();
    });
    this.audio.addEventListener('pause', () => {
      if (this.status !== 'unavailable') {
        this.status = 'paused';
        this.emit();
      }
    });
    this.audio.addEventListener('error', () => {
      // Try next local candidate filename before marking unavailable
      if (!this.objectUrl && this.candidateIndex + 1 < AUDIO_CANDIDATES.length) {
        this.candidateIndex += 1;
        this.status = 'loading';
        this.audio.src = AUDIO_CANDIDATES[this.candidateIndex];
        this.audio.load();
        this.emit();
        return;
      }
      this.status = 'unavailable';
      this.emit();
    });

    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public getSnapshot(): AudioStateSnapshot {
    return {
      musicStatus: this.status,
      musicMuted: this.muted,
      musicVolume: this.volume,
      ambientEnabled: this.ambient.isEnabled(),
      ambientVolume: this.ambientVolume,
    };
  }

  public subscribe(fn: (s: AudioStateSnapshot) => void): () => void {
    this.listeners.add(fn);
    fn(this.getSnapshot());
    return () => this.listeners.delete(fn);
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public async startExperience(withAudio = true): Promise<void> {
    if (!withAudio) {
      this.ambient.setEnabled(false);
      this.emit();
      return;
    }

    this.ambient.start();
    this.ambient.setEnabled(true);
    this.ambient.setVolume(this.ambientVolume);

    if (this.status === 'loading' || this.status === 'idle') {
      this.wantAutoPlay = true;
    }

    if (this.status !== 'unavailable') {
      try {
        await this.audio.play();
        this.status = 'playing';
        this.wantAutoPlay = false;
      } catch {
        if (this.audio.error) this.status = 'unavailable';
        else this.status = 'paused';
      }
    }
    this.emit();
  }

  public async toggleMusic(): Promise<void> {
    if (this.status === 'unavailable') return;
    if (this.audio.paused) {
      try {
        await this.audio.play();
        this.status = 'playing';
      } catch {
        if (this.audio.error) this.status = 'unavailable';
      }
    } else {
      this.audio.pause();
      this.status = 'paused';
    }
    this.emit();
  }

  public async loadLocalFile(file: File): Promise<void> {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = URL.createObjectURL(file);
    this.status = 'loading';
    this.wantAutoPlay = true;
    this.audio.src = this.objectUrl;
    this.audio.load();
    this.emit();
    try {
      await this.audio.play();
      this.status = 'playing';
      this.wantAutoPlay = false;
    } catch {
      // Wait for canplay if still buffering
    }
    this.emit();
  }

  public toggleMute(): void {
    this.muted = !this.muted;
    this.audio.muted = this.muted;
    this.emit();
  }

  public setMusicVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.audio.volume = this.volume;
    if (this.volume > 0 && this.muted) {
      this.muted = false;
      this.audio.muted = false;
    }
    this.emit();
  }

  public toggleAmbient(): void {
    this.ambient.start();
    this.ambient.setEnabled(!this.ambient.isEnabled());
    this.emit();
  }

  public setAmbientVolume(v: number): void {
    this.ambientVolume = Math.max(0, Math.min(1, v));
    this.ambient.setVolume(this.ambientVolume);
    this.emit();
  }
  private handleVisibilityChange = (): void => {
    if(document.hidden){
      this.wasPlayingBeforeHide = !this.audio.paused && this.status === 'playing';
      this.wasAmbientEnabledBeforeHide = this.ambient.isEnabled();
      if(this.wasPlayingBeforeHide){
        this.audio.pause();
      }
      this.ambient.suspend();

    }else{
      if(this.wasPlayingBeforeHide){
        this.wasPlayingBeforeHide = false;
        this.audio.play().catch(() => {});
      }
      if (this.wasAmbientEnabledBeforeHide){
        this.wasAmbientEnabledBeforeHide= false;
        this.ambient.resume();
      }
    }
  };
  public dispose(): void {
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.audio.pause();
    this.audio.src = '';
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.ambient.dispose();
    this.listeners.clear();
  }
}
