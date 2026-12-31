/**
 * What the mobile player asks of the video view beyond play and pause (Android app): speed, how the picture
 * fills the screen, the media notification and its metadata, background audio and picture in picture. The
 * player screen writes it; the platform's VideoSurface reads it and passes it to Media3.
 */
export type ResizeMode = 'contain' | 'cover' | 'stretch';

export interface PlayerOptions {
  rate: number;
  resizeMode: ResizeMode;
  /** Show the media notification and lock-screen controls (MediaSession). */
  notification: boolean;
  /** Keep the sound playing when the app goes to the background or the screen turns off. */
  background: boolean;
  /** Shrink into picture in picture when the user leaves the app mid-video. */
  pictureInPicture: boolean;
  metadata?: { title?: string; subtitle?: string; description?: string; imageUri?: string };
}

const DEFAULTS: PlayerOptions = {
  rate: 1,
  resizeMode: 'contain',
  notification: true,
  background: false,
  pictureInPicture: true,
};

class Store {
  private value: PlayerOptions = DEFAULTS;
  private subscribers = new Set<(o: PlayerOptions) => void>();
  private pipSubscribers = new Set<(active: boolean) => void>();
  pipActive = false;

  get(): PlayerOptions {
    return this.value;
  }

  set(change: Partial<PlayerOptions>): void {
    this.value = { ...this.value, ...change };
    this.subscribers.forEach(s => s(this.value));
  }

  reset(): void {
    this.value = DEFAULTS;
    this.subscribers.forEach(s => s(this.value));
  }

  subscribe(callback: (o: PlayerOptions) => void): () => void {
    this.subscribers.add(callback);
    return () => this.subscribers.delete(callback);
  }

  reportPip(active: boolean): void {
    this.pipActive = active;
    this.pipSubscribers.forEach(s => s(active));
  }

  subscribePip(callback: (active: boolean) => void): () => void {
    this.pipSubscribers.add(callback);
    return () => this.pipSubscribers.delete(callback);
  }
}

export const playerOptions = new Store();
