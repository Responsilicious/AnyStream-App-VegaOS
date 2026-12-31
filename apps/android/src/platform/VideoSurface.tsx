import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Video, { type OnBufferData, type OnLoadData, type OnProgressData, type OnVideoErrorData, type VideoRef } from 'react-native-video';
import { playerOptions, type PlayerOptions, type VideoSurfaceProps } from '@anystream/core';
import { elementStore, reportTime, type AndroidVideoElement } from './videoElement';

/** How often ExoPlayer reports its position. The engine only shows whole seconds. */
const PROGRESS_INTERVAL_MS = 500;

/**
 * ExoPlayer (Media3), through react-native-video, following whichever element the engine has live. There is no
 * separate captions view: ExoPlayer renders the stream's subtitle tracks itself (HLS WebVTT, or burned-in).
 */
export function VideoSurface({ onSurfaceViewCreated, onSurfaceViewDestroyed }: VideoSurfaceProps) {
  const [element, setElement] = useState<AndroidVideoElement | null>(elementStore.current);
  const [, setVersion] = useState(0);
  const ref = useRef<VideoRef>(null);
  const [options, setOptions] = useState<PlayerOptions>(playerOptions.get());
  useEffect(() => playerOptions.subscribe(setOptions), []);

  // The surface is "created" as soon as it mounts; the engine waits for this before loading.
  useEffect(() => {
    onSurfaceViewCreated('fireos-video');
    return () => onSurfaceViewDestroyed('fireos-video');
  }, [onSurfaceViewCreated, onSurfaceViewDestroyed]);

  useEffect(() => elementStore.subscribe(() => setElement(elementStore.current)), []);

  useEffect(() => {
    if (!element) {
      return;
    }
    const stop = element.watch(() => setVersion(v => v + 1));
    element.seekTo = seconds => ref.current?.seek(seconds);
    return () => {
      stop();
      if (element.seekTo) {
        element.seekTo = null;
      }
    };
  }, [element]);

  if (!element || !element.view.uri) {
    return <View style={StyleSheet.absoluteFill} />;
  }
  const { uri, paused } = element.view;

  const onLoad = (data: OnLoadData) => {
    element.duration = data.duration;
    reportTime(element, data.currentTime);
    element.dispatch('loadedmetadata');
    const pending = element.takePendingSeek();
    if (pending !== null) {
      ref.current?.seek(pending);
    }
    element.dispatch('canplay');
  };

  const onProgress = (data: OnProgressData) => {
    reportTime(element, data.currentTime);
    if (data.seekableDuration > 0 && data.seekableDuration !== element.duration) {
      element.duration = data.seekableDuration;
    }
    element.dispatch('timeupdate');
  };

  const onBuffer = (data: OnBufferData) => {
    element.dispatch(data.isBuffering ? 'waiting' : 'canplay');
  };

  const onPlaybackStateChanged = (data: { isPlaying: boolean }) => {
    if (data.isPlaying) {
      element.dispatch('playing');
    } else if (!element.ended && element.paused) {
      element.dispatch('pause');
    }
  };

  const onEnd = () => {
    element.ended = true;
    element.paused = true;
    element.dispatch('ended');
  };

  const onError = (data: OnVideoErrorData) => {
    const detail = data.error as { errorString?: string; errorCode?: string; code?: number } | undefined;
    element.error = { code: 4, message: detail?.errorString ?? detail?.errorCode ?? 'Playback failed' };
    element.dispatch('error');
  };

  return (
    <>
      <Video
        key={uri}
        ref={ref}
        style={StyleSheet.absoluteFill}
        source={{ uri, metadata: options.metadata }}
        paused={paused}
        volume={element.volume}
        resizeMode={options.resizeMode}
        rate={options.rate}
        controls={false}
        // Media3 extras: the media notification and lock-screen controls (MediaSession), audio carrying on
        // when the app goes to the background (Settings > Playback), and picture in picture on leaving.
        showNotificationControls={options.notification}
        playInBackground={options.background}
        playWhenInactive={options.background}
        enterPictureInPictureOnLeave={options.pictureInPicture}
        onPictureInPictureStatusChanged={e => playerOptions.reportPip(e.isActive)}
        progressUpdateInterval={PROGRESS_INTERVAL_MS}
        onLoad={onLoad}
        onProgress={onProgress}
        onBuffer={onBuffer}
        onPlaybackStateChanged={onPlaybackStateChanged}
        onSeek={() => element.dispatch('seeked')}
        onEnd={onEnd}
        onError={onError}
      />
    </>
  );
}
