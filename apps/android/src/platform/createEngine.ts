import {
  DEFAULT_CAPABILITIES,
  DIRECT_PLAY_START_TIMEOUT_MS,
  SEEK_DEBOUNCE_MS,
  PlayerEngine,
  type DeviceCapabilities,
  type MediaElementLike,
} from '@anystream/core';
import { native } from './display';
import { AndroidVideoElement } from './videoElement';

export function createPlayerEngine(): PlayerEngine {
  return new PlayerEngine({
    directPlayTimeoutMs: DIRECT_PLAY_START_TIMEOUT_MS,
    seekDebounceMs: SEEK_DEBOUNCE_MS,
    createElement: () => new AndroidVideoElement(),
    // ExoPlayer (Media3) plays HLS itself, so the "adaptive loader" just hands the playlist to the element.
    createAdaptiveLoader: element => ({
      load: content => {
        element.autoplay = true;
        element.src = content.uri;
      },
      unload: () => {
        element.src = '';
      },
    }),
  });
}

/**
 * What this phone or tablet decodes, from Android's own decoder list (MediaCodecList, through WindowModule).
 * Media3 reads MP4, MKV, WebM and MPEG-TS itself. HEVC and AV1 are used only where the device has a decoder,
 * and AC3 / E-AC3 only where it decodes them (many phones don't; the server then converts the audio).
 */
export function androidCapabilities(types: string[], screenLongPx: number): DeviceCapabilities {
  const has = (mime: string) => types.includes(mime);
  const video = ['h264'];
  if (has('video/hevc')) video.push('hevc');
  if (has('video/x-vnd.on2.vp9')) video.push('vp9');
  if (has('video/av01')) video.push('av1');
  const audio = ['aac', 'mp3', 'flac', 'opus', 'vorbis'];
  if (has('audio/ac3')) audio.push('ac3');
  if (has('audio/eac3')) audio.push('eac3');
  if (has('audio/vnd.dts')) audio.push('dts');
  const uhd = screenLongPx >= 2400 && video.includes('hevc');
  return {
    ...DEFAULT_CAPABILITIES,
    videoCodecs: video,
    audioCodecs: audio,
    directPlayContainers: ['mp4', 'm4v', 'mkv', 'mov', 'webm'],
    hlsContainer: 'ts',
    hlsVideoCodecs: video.includes('hevc') ? ['h264', 'hevc'] : ['h264'],
    hlsAudioCodecs: audio.filter(a => a === 'aac' || a === 'ac3' || a === 'eac3' || a === 'mp3'),
    maxWidth: uhd ? 3840 : 1920,
    maxHeight: uhd ? 2160 : 1080,
  };
}

export async function probeDeviceCapabilities(): Promise<DeviceCapabilities> {
  try {
    const found = await native?.getDecoders();
    if (found) {
      return androidCapabilities(found.types, found.screenLongPx);
    }
  } catch {
    // fall through to the safe defaults
  }
  return androidCapabilities([], 1920);
}

export type { MediaElementLike };
