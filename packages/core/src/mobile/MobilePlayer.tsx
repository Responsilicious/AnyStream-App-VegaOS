import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { ActivityIndicator, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import { platform, usePictureInPicture, usePosture, useSafeInsets } from '../platform';
import {
  classifyDrag,
  DOUBLE_TAP_MS,
  DRAG_START,
  dragLevel,
  sessionBrightness,
  sessionVolume,
  tapSide,
  type TapSide,
  touchTapAction,
  veilOpacity,
} from '../player/gestures';
import { usePlayback } from '../player/usePlayback';
import { episodeCode, formatSeekDelta, nextEpisodeAfter, skipPromptAt, swipeSeekDelta } from '../player/skip';
import { describeError, isJellyfinError } from '../providers/jellyfin';
import type { MediaItem, MediaProvider, MediaSegment, StartChoice, TrackSelection } from '../providers/types';
import { SEEK_STEP_MS, UP_NEXT_COUNTDOWN_MS } from '../config';
import { formatClock } from '../util/ticks';
import { formatRuntime } from '../util/format';
import { useBack } from '../useBack';
import { Icon, type IconName } from './Icon';
import { playerOptions, type ResizeMode } from './playerOptions';
import { bitrateFor, useSettings } from './settings';
import { radius, space, TARGET, TARGET_LARGE, useTheme } from './theme';
import { Artwork, Btn, IconBtn, Sheet, Txt } from './ui';

interface Props {
  provider: MediaProvider;
  item: MediaItem;
  /** The version and tracks chosen on the title page, if any. */
  choice?: StartChoice;
  onExit: () => void;
  /** Up Next and the episode list: replace this viewing with another episode. */
  onPlayNext: (item: MediaItem) => void;
}

/** Controls hide after this long without a touch. */
const CONTROLS_HIDE_MS = 4000;
/** How long the double-tap ripple stays after the last tap. */
const RIPPLE_MS = 700;
/** The screen brightness picked with a swipe this session (Android app), or null for the system's own. */
let chosenScreenBrightness: number | null = null;

/** How long the brightness or volume level stays after the finger lifts. */
const LEVEL_LINGER_MS = 800;
/** How long the unlock button stays when the locked screen is tapped. */
const UNLOCK_SHOWN_MS = 3000;
/** Treat the end as reached this close to it: the last frames can report `ended` a little early or late. */
const END_SLACK_MS = 5000;
/** Pinch this far out (or in) to fill (or fit) the screen. */
const PINCH_OUT = 1.15;
const PINCH_IN = 0.87;

const WHITE = '#FFFFFF';
const WHITE_MUTED = 'rgba(255,255,255,0.75)';
const SCRIM = 'rgba(0,0,0,0.5)';
const SCRIM_STRONG = 'rgba(0,0,0,0.72)';

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const ASPECTS: { mode: ResizeMode; label: string; detail: string }[] = [
  { mode: 'contain', label: 'Fit', detail: 'The whole picture, with bars if needed' },
  { mode: 'cover', label: 'Fill', detail: 'Fills the screen, cropping the edges' },
  { mode: 'stretch', label: 'Stretch', detail: 'Fills the screen, stretching the picture' },
];
const SLEEP_MINUTES = [15, 30, 60];

type SleepTimer = { kind: 'off' } | { kind: 'time'; endsAt: number; minutes: number } | { kind: 'episode' };
type SheetName = 'more' | 'speed' | 'aspect' | 'sleep' | 'tracks' | 'episodes';

/**
 * Episodes played in a row without a touch on the screen, across player mounts. Any touch resets it; "Still
 * watching?" asks once it reaches the setting.
 */
let unattendedEpisodes = 0;

/**
 * The Android app's player (docs/android-app.md): the video full screen with Material 3 controls over a scrim,
 * phone-player gestures, Skip Intro and Up Next, a sleep timer, speed and aspect, and a tabletop layout on
 * foldables. Orientation and immersive mode are set by the app around it. Try again remounts the body.
 */
export function MobilePlayer(props: Props) {
  const [attempt, setAttempt] = useState(0);
  return <PlayerBody key={attempt} {...props} onRetry={() => setAttempt(a => a + 1)} />;
}

function PlayerBody({ provider, item, choice, onExit, onPlayNext, onRetry }: Props & { onRetry: () => void }) {
  const { VideoSurface } = platform();
  const CastButton = castButton();
  const settings = useSettings();
  const [maxBitrate] = useState(() => bitrateFor(settings.qualityWifi));
  const playback = usePlayback(provider, item, choice, maxBitrate);
  const { c } = useTheme();
  const insets = useSafeInsets();
  const win = useWindowDimensions();
  const posture = usePosture();
  const pip = usePictureInPicture();
  const tabletop = posture.posture === 'tabletop' && posture.hingeStart > 0;
  // The part of the window the picture (and so the gestures) cover.
  const videoHeight = tabletop ? posture.hingeStart : win.height;

  const [rate, setRate] = useState(1);
  const [resizeMode, setResizeMode] = useState<ResizeMode>('contain');
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [stats, setStats] = useState(false);
  const [locked, setLocked] = useState(false);
  const [unlockShown, setUnlockShown] = useState(false);
  const [sleep, setSleep] = useState<SleepTimer>({ kind: 'off' });
  const [stillAsk, setStillAsk] = useState(
    () => settings.stillWatchingAfter > 0 && item.kind === 'episode' && unattendedEpisodes >= settings.stillWatchingAfter,
  );

  // ---- Screen and media session ---------------------------------------------------------------------------

  // Cast: when a Cast session starts mid-video, hand the stream to the receiver at the current position and pause
  // here. The phone becomes the remote (the Cast notification and the Cast button's own controller).
  const cast = platform().cast;
  const castConnected = cast ? cast.useConnected() : false;
  const castLoaded = useRef(false);
  useEffect(() => {
    if (!cast || !castConnected || castLoaded.current) {
      if (!castConnected) {
        castLoaded.current = false;
      }
      return;
    }
    const url = playback.streamUrl();
    if (!url) {
      return;
    }
    castLoaded.current = true;
    void cast
      .load({
        url,
        title: item.title,
        subtitle: item.kind === 'episode' ? [item.seriesTitle, episodeCode(item)].filter(Boolean).join(' · ') : undefined,
        imageUrl: item.backdropUrl ?? item.posterUrl,
        startSeconds: Math.floor(playback.positionMs / 1000),
        contentType: url.includes('.m3u8') ? 'application/x-mpegURL' : 'video/mp4',
      })
      .then(ok => {
        if (ok && playback.state === 'playing') {
          playback.togglePlayPause();
        }
      });
    // Position is read at the moment the session starts, not tracked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cast, castConnected, playback.state]);


  useEffect(() => {
    platform().display?.setKeepAwake?.(true);
    return () => platform().display?.setKeepAwake?.(false);
  }, []);

  useEffect(() => {
    const code = episodeCode(item);
    playerOptions.set({
      notification: true,
      metadata: {
        title: item.title,
        subtitle: item.kind === 'episode' ? [item.seriesTitle, code].filter(Boolean).join(' · ') : item.year ? String(item.year) : undefined,
        description: item.overview,
        imageUri: item.kind === 'episode' ? item.thumbUrl ?? item.posterUrl : item.posterUrl ?? item.backdropUrl,
      },
    });
  }, [item]);
  useEffect(() => {
    playerOptions.set({ background: settings.backgroundAudio, pictureInPicture: settings.pictureInPicture });
  }, [settings.backgroundAudio, settings.pictureInPicture]);
  useEffect(() => {
    playerOptions.set({ rate, resizeMode });
  }, [rate, resizeMode]);
  useEffect(() => () => playerOptions.reset(), []);

  // ---- Markers, the season and the next episode -----------------------------------------------------------

  const [segments, setSegments] = useState<MediaSegment[]>([]);
  const [episodes, setEpisodes] = useState<MediaItem[]>([]);
  const [nextEpisode, setNextEpisode] = useState<MediaItem | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    provider.getSegments(item.id, controller.signal).then(
      found => !controller.signal.aborted && setSegments(found),
      () => undefined,
    );
    if (item.kind === 'episode' && item.seriesId) {
      provider.getEpisodes(item.seriesId).then(
        found => {
          if (!controller.signal.aborted) {
            setEpisodes(found);
            setNextEpisode(nextEpisodeAfter(found, item));
          }
        },
        () => undefined,
      );
    }
    return () => controller.abort();
  }, [provider, item]);
  const seasonEpisodes = useMemo(
    () => (item.seasonIndex === undefined ? episodes : episodes.filter(e => e.seasonIndex === item.seasonIndex)),
    [episodes, item.seasonIndex],
  );

  // ---- Controls visibility --------------------------------------------------------------------------------

  const [controls, setControls] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [scrubMs, setScrubMs] = useState<number | null>(null);
  // Read by the hide timer: the controls stay while paused, while a sheet is open or the bar is being dragged.
  const holdControls = useRef(false);
  holdControls.current = playback.state === 'paused' || sheet !== null || scrubMs !== null;
  const scheduleHide = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
    }
    hideTimer.current = setTimeout(function hide() {
      if (holdControls.current) {
        hideTimer.current = setTimeout(hide, CONTROLS_HIDE_MS);
      } else {
        setControls(false);
      }
    }, CONTROLS_HIDE_MS);
  }, []);
  const showControls = useCallback(() => {
    setControls(true);
    scheduleHide();
  }, [scheduleHide]);
  const hideControls = useCallback(() => {
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
    }
    setControls(false);
  }, []);
  useEffect(() => {
    scheduleHide();
    return () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
    };
  }, [scheduleHide]);

  const playing = playback.state === 'playing';
  const pause = useCallback(() => {
    if (playback.state === 'playing' || playback.state === 'buffering') {
      playback.togglePlayPause();
    }
  }, [playback]);
  const resume = useCallback(() => {
    if (playback.state === 'paused') {
      playback.togglePlayPause();
    }
  }, [playback]);

  // ---- Skipping -------------------------------------------------------------------------------------------

  const stepMs = settings.skipSeconds * 1000;
  const [ripple, setRipple] = useState<{ side: 'left' | 'right'; totalMs: number } | null>(null);
  const rippleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const doubleTapSkip = useCallback(
    (side: 'left' | 'right') => {
      const delta = side === 'left' ? -stepMs : stepMs;
      playback.seekBy(delta);
      setRipple(prev => (prev && prev.side === side ? { side, totalMs: prev.totalMs + stepMs } : { side, totalMs: stepMs }));
      if (rippleTimer.current) {
        clearTimeout(rippleTimer.current);
      }
      rippleTimer.current = setTimeout(() => setRipple(null), RIPPLE_MS);
    },
    [playback, stepMs],
  );
  useEffect(
    () => () => {
      if (rippleTimer.current) {
        clearTimeout(rippleTimer.current);
      }
    },
    [],
  );

  // ---- Tracks ---------------------------------------------------------------------------------------------

  const [trackBusy, setTrackBusy] = useState(false);
  const [trackError, setTrackError] = useState<string | null>(null);
  const chooseTracks = useCallback(
    async (change: Partial<TrackSelection>) => {
      setTrackBusy(true);
      setTrackError(null);
      try {
        await playback.changeTracks(change);
        setSheet(null);
      } catch (e) {
        setTrackError(isJellyfinError(e) ? describeError(e) : 'That track could not be played. The current one is still playing.');
      } finally {
        setTrackBusy(false);
      }
    },
    [playback],
  );
  const closeSheet = useCallback(() => {
    setSheet(null);
    setTrackError(null);
  }, []);

  // ---- Sleep timer ----------------------------------------------------------------------------------------

  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (sleep.kind !== 'time') {
      return;
    }
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [sleep]);
  useEffect(() => {
    if (sleep.kind === 'time' && now >= sleep.endsAt) {
      setSleep({ kind: 'off' });
      pause();
      showControls();
    }
  }, [sleep, now, pause, showControls]);
  const sleepLabel =
    sleep.kind === 'off'
      ? 'Off'
      : sleep.kind === 'episode'
        ? 'End of episode'
        : `${Math.max(1, Math.ceil((sleep.endsAt - now) / 60000))} min left`;

  // ---- Skip Intro / Skip Recap and Up Next ----------------------------------------------------------------

  const prompt = useMemo(
    () => (playback.error ? null : skipPromptAt(segments, playback.positionMs, playback.durationMs, !!nextEpisode)),
    [segments, playback.positionMs, playback.durationMs, playback.error, nextEpisode],
  );
  const upNextShowing = prompt?.kind === 'upNext';
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [countdownMs, setCountdownMs] = useState(UP_NEXT_COUNTDOWN_MS);
  const upNextCard = upNextShowing && !upNextDismissed && sheet === null && !locked && !stillAsk;
  // The countdown plays the next episode by itself only when autoplay is on and no sleep timer waits for the end.
  const autoplay = settings.autoplayNext && sleep.kind !== 'episode';

  useEffect(() => {
    if (!upNextShowing) {
      setUpNextDismissed(false);
      setCountdownMs(UP_NEXT_COUNTDOWN_MS);
    }
  }, [upNextShowing]);

  const playNext = useCallback(
    (byItself: boolean) => {
      if (!nextEpisode) {
        return;
      }
      if (byItself) {
        unattendedEpisodes += 1;
      }
      onPlayNext(nextEpisode);
    },
    [nextEpisode, onPlayNext],
  );

  useEffect(() => {
    if (!upNextCard || !playing || !autoplay) {
      return;
    }
    const timer = setInterval(() => setCountdownMs(ms => Math.max(0, ms - 1000)), 1000);
    return () => clearInterval(timer);
  }, [upNextCard, playing, autoplay]);
  useEffect(() => {
    if (upNextCard && autoplay && countdownMs <= 0) {
      playNext(true);
    }
  }, [upNextCard, autoplay, countdownMs, playNext]);

  // At the very end: the next episode when autoplay allows it, a stop for the sleep timer, otherwise leave.
  useEffect(() => {
    if (playback.state !== 'ended') {
      return;
    }
    if (playback.durationMs > 0 && playback.positionMs < playback.durationMs - END_SLACK_MS) {
      return;
    }
    if (sleep.kind === 'episode') {
      setSleep({ kind: 'off' });
      showControls();
      return;
    }
    if (nextEpisode && !upNextDismissed && autoplay) {
      playNext(true);
    } else {
      onExit();
    }
    // Only the arrival at 'ended' matters, not later position ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback.state]);

  const pressSkip = useCallback(() => {
    if (prompt?.kind === 'skip') {
      playback.seekTo(prompt.targetMs);
    }
  }, [prompt, playback]);

  // ---- Still watching? ------------------------------------------------------------------------------------

  // Hold the episode paused behind the question.
  useEffect(() => {
    if (stillAsk && playing) {
      playback.togglePlayPause();
    }
  }, [stillAsk, playing, playback]);
  const keepWatching = useCallback(() => {
    unattendedEpisodes = 0;
    setStillAsk(false);
    resume();
    showControls();
  }, [resume, showControls]);

  // ---- Back -----------------------------------------------------------------------------------------------

  useBack(() => {
    if (sheet) {
      closeSheet();
      return true;
    }
    if (locked) {
      setUnlockShown(true);
      return true;
    }
    onExit();
    return true;
  });

  // ---- Lock -----------------------------------------------------------------------------------------------

  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!unlockShown) {
      return;
    }
    if (unlockTimer.current) {
      clearTimeout(unlockTimer.current);
    }
    unlockTimer.current = setTimeout(() => setUnlockShown(false), UNLOCK_SHOWN_MS);
    return () => {
      if (unlockTimer.current) {
        clearTimeout(unlockTimer.current);
      }
    };
  }, [unlockShown]);
  const lock = () => {
    setLocked(true);
    setUnlockShown(true);
    hideControls();
  };
  const unlock = () => {
    setLocked(false);
    setUnlockShown(false);
    showControls();
  };

  // ---- Gestures on the picture ----------------------------------------------------------------------------
  // Tap: show the controls; with them showing, the middle third plays or pauses and the sides hide them.
  // Double tap a side third: skip. Drag sideways: seek. Drag up or down: brightness (left) or volume (right).
  // Pinch out: fill the screen; pinch in: fit.

  const [swipe, setSwipe] = useState<{ baseMs: number; deltaMs: number } | null>(null);
  // Brightness drives the real screen backlight where the shell can (Android app), else a veil over the
  // picture. The level chosen is kept for the next video this session; leaving the player hands the screen
  // back to the system's own brightness.
  const screenControl = platform().display?.setBrightness ? platform().display : undefined;
  const [brightness, setBrightness] = useState(screenControl ? (chosenScreenBrightness ?? 1) : sessionBrightness.get());
  const brightnessNow = useRef(brightness);
  brightnessNow.current = brightness;
  useEffect(() => {
    if (!screenControl) {
      return;
    }
    if (chosenScreenBrightness !== null) {
      screenControl.setBrightness?.(chosenScreenBrightness);
    } else {
      void screenControl.getBrightness?.().then(level => setBrightness(level));
    }
    return () => screenControl.setBrightness?.(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Volume: the phone's own media volume where the shell can set it (the same as the volume keys), else the
  // player's. Read again at the start of each swipe, since the keys may have changed it.
  const volumeControl = platform().display?.setMediaVolume ? platform().display : undefined;
  const [volume, setVolumeShown] = useState(volumeControl ? 1 : sessionVolume.get());
  const volumeNow = useRef(volume);
  volumeNow.current = volume;
  const readMediaVolume = useCallback(() => {
    void volumeControl?.getMediaVolume?.().then(level => {
      volumeNow.current = level;
      setVolumeShown(level);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (volumeControl) {
      playback.setVolume(1);
      readMediaVolume();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [levelShown, setLevelShown] = useState<'brightness' | 'volume' | null>(null);
  const levelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ at: number; side: TapSide } | null>(null);
  const pendingTap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPendingTap = () => {
    if (pendingTap.current) {
      clearTimeout(pendingTap.current);
      pendingTap.current = null;
    }
  };
  useEffect(
    () => () => {
      cancelPendingTap();
      if (levelTimer.current) {
        clearTimeout(levelTimer.current);
      }
    },
    [],
  );

  const singleTap = (side: TapSide) => {
    const l = live.current;
    if (!l.controls) {
      l.showControls();
    } else if (side === 'middle') {
      l.playback.togglePlayPause();
      l.showControls();
    } else {
      l.hideControls();
    }
  };
  const onTap = (x: number) => {
    const l = live.current;
    if (l.locked) {
      setUnlockShown(shown => !shown);
      return;
    }
    const side = tapSide(x, l.width);
    const at = Date.now();
    const action = touchTapAction(side, lastTap.current, at);
    lastTap.current = { at, side };
    cancelPendingTap();
    if (action === 'skipBack' || action === 'skipForward') {
      l.doubleTapSkip(action === 'skipBack' ? 'left' : 'right');
    } else if (action === 'toggle') {
      singleTap(side);
    } else {
      // A side tap waits to see whether a second one follows.
      pendingTap.current = setTimeout(() => {
        pendingTap.current = null;
        singleTap(side);
      }, DOUBLE_TAP_MS);
    }
  };

  const live = useRef({
    playback,
    controls,
    locked,
    width: win.width,
    height: videoHeight,
    swipeGestures: settings.swipeGestures,
    showControls,
    hideControls,
    doubleTapSkip,
    onTap,
  });
  live.current = {
    playback,
    controls,
    locked,
    width: win.width,
    height: videoHeight,
    swipeGestures: settings.swipeGestures,
    showControls,
    hideControls,
    doubleTapSkip,
    onTap,
  };

  const dragRef = useRef<
    | { kind: 'seek'; baseMs: number; deltaMs: number }
    | { kind: 'brightness' | 'volume'; startLevel: number }
    | { kind: 'pinch'; startDistance: number }
    | { kind: 'none' }
    | null
  >(null);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragRef.current = null;
          readMediaVolume();
        },
        onPanResponderMove: (e, g) => {
          const l = live.current;
          if (l.locked) {
            return;
          }
          const touches = e.nativeEvent.touches;
          // A second finger turns any gesture into a pinch.
          if (touches.length >= 2) {
            const distance = Math.hypot(touches[0].pageX - touches[1].pageX, touches[0].pageY - touches[1].pageY);
            const current = dragRef.current;
            if (!current || current.kind !== 'pinch') {
              if (current?.kind === 'seek') {
                setSwipe(null);
              }
              dragRef.current = { kind: 'pinch', startDistance: Math.max(1, distance) };
              return;
            }
            const ratio = distance / current.startDistance;
            if (ratio > PINCH_OUT) {
              setResizeMode(mode => (mode === 'contain' ? 'cover' : mode));
            } else if (ratio < PINCH_IN) {
              setResizeMode('contain');
            }
            return;
          }
          let drag = dragRef.current;
          if (drag?.kind === 'pinch' || drag?.kind === 'none') {
            return;
          }
          if (!drag) {
            const kind = classifyDrag(g.dx, g.dy, g.x0, g.y0, l.width, l.height);
            if (!kind) {
              if (Math.abs(g.dy) > DRAG_START) {
                dragRef.current = { kind: 'none' };
              }
              return;
            }
            if (kind === 'seek') {
              drag = { kind, baseMs: l.playback.positionMs, deltaMs: 0 };
              setSwipe({ baseMs: drag.baseMs, deltaMs: 0 });
            } else if (!l.swipeGestures) {
              dragRef.current = { kind: 'none' };
              return;
            } else {
              drag = {
                kind,
                startLevel: kind === 'brightness' ? brightnessNow.current : volumeControl ? volumeNow.current : sessionVolume.get(),
              };
              if (levelTimer.current) {
                clearTimeout(levelTimer.current);
              }
              setLevelShown(kind);
            }
            dragRef.current = drag;
          }
          if (drag.kind === 'seek') {
            // 20 steps of 10 s across the width.
            let deltaMs = swipeSeekDelta(g.dx, l.width / 20, SEEK_STEP_MS);
            if (l.playback.durationMs > 0) {
              deltaMs = Math.min(deltaMs, l.playback.durationMs - 1000 - drag.baseMs);
            }
            deltaMs = Math.max(deltaMs, -drag.baseMs);
            if (deltaMs !== drag.deltaMs) {
              drag.deltaMs = deltaMs;
              setSwipe({ baseMs: drag.baseMs, deltaMs });
            }
          } else if (drag.kind === 'brightness') {
            const level = dragLevel(drag.startLevel, g.dy, l.height);
            const screen = platform().display;
            if (screen?.setBrightness) {
              chosenScreenBrightness = level;
              screen.setBrightness(level);
            } else {
              sessionBrightness.set(level);
            }
            setBrightness(level);
          } else if (drag.kind === 'volume') {
            const level = dragLevel(drag.startLevel, g.dy, l.height);
            const media = platform().display;
            if (media?.setMediaVolume) {
              media.setMediaVolume(level);
              volumeNow.current = level;
            } else {
              l.playback.setVolume(level);
            }
            setVolumeShown(level);
          }
        },
        onPanResponderRelease: (_e, g) => {
          const drag = dragRef.current;
          dragRef.current = null;
          if (!drag) {
            live.current.onTap(g.x0);
            return;
          }
          if (drag.kind === 'seek') {
            setSwipe(null);
            if (drag.deltaMs !== 0) {
              live.current.playback.seekTo(drag.baseMs + drag.deltaMs);
            }
          } else if (drag.kind === 'brightness' || drag.kind === 'volume') {
            levelTimer.current = setTimeout(() => setLevelShown(null), LEVEL_LINGER_MS);
          }
        },
        onPanResponderTerminate: () => {
          dragRef.current = null;
          setSwipe(null);
          setLevelShown(null);
        },
      }),
    [],
  );

  // ---- Seek bar -------------------------------------------------------------------------------------------

  const barWidth = useRef(1);
  const scrubStart = useRef<number | null>(null);
  const atX = (x: number) => {
    const d = live.current.playback.durationMs;
    return Math.max(0, Math.min(d - 1000, Math.min(1, x / barWidth.current) * d));
  };
  const scrubber = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e: GestureResponderEvent) => {
          if (live.current.playback.durationMs <= 0) {
            return;
          }
          scrubStart.current = e.nativeEvent.locationX;
          setScrubMs(atX(scrubStart.current));
          live.current.showControls();
        },
        onPanResponderMove: (_e, g) => {
          if (scrubStart.current === null) {
            return;
          }
          setScrubMs(atX(scrubStart.current + g.dx));
        },
        onPanResponderRelease: (_e, g) => {
          const start = scrubStart.current;
          scrubStart.current = null;
          setScrubMs(null);
          if (start !== null && live.current.playback.durationMs > 0) {
            live.current.playback.seekTo(atX(start + g.dx));
          }
          live.current.showControls();
        },
        onPanResponderTerminate: () => {
          scrubStart.current = null;
          setScrubMs(null);
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // ---- Drawing --------------------------------------------------------------------------------------------

  const { durationMs } = playback;
  const shownMs = scrubMs ?? (swipe ? swipe.baseMs + swipe.deltaMs : playback.positionMs);
  const progress = durationMs > 0 ? Math.min(1, Math.max(0, shownMs / durationMs)) : 0;
  const busy = playback.state === 'loading' || playback.state === 'buffering';
  const code = episodeCode(item);
  const subtitle = item.kind === 'episode' ? [item.seriesTitle, code].filter(Boolean).join(' · ') : item.year ? String(item.year) : '';
  const hasTracks = !!playback.tracks && (playback.tracks.audio.length > 1 || playback.tracks.subtitles.length > 0);
  const accent = c.accent as string;

  const video = (
    <VideoSurface
      onSurfaceViewCreated={playback.onSurfaceViewCreated}
      onSurfaceViewDestroyed={playback.onSurfaceViewDestroyed}
      onCaptionViewCreated={playback.onCaptionViewCreated}
      onCaptionViewDestroyed={playback.onCaptionViewDestroyed}
      captionsStyle={styles.captions}
    />
  );

  // Picture in picture: the picture and nothing else. Same two Views around the video as full screen below,
  // so React keeps the one video view (a different tree would remount it and the stream restarts at 0).
  if (pip) {
    return (
      <View style={styles.screen}>
        <View style={StyleSheet.absoluteFill}>{video}</View>
      </View>
    );
  }

  if (playback.error) {
    return (
      <View style={[styles.screen, styles.errorScreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <Icon name="info" color={WHITE} size={40} />
        <Txt variant="headline" color={WHITE} center style={{ marginTop: space.l }}>
          Playback problem
        </Txt>
        <Txt variant="body" color={WHITE_MUTED} center style={{ marginTop: space.s, maxWidth: 520 }}>
          {playback.error}
        </Txt>
        <View style={styles.errorButtons}>
          <Btn label="Try again" onPress={onRetry} />
          <ScrimButton label="Back" onPress={onExit} />
        </View>
      </View>
    );
  }

  // ---- Control pieces, arranged for full screen or tabletop below ----

  const topBar = (
    <View style={styles.topBar}>
      <IconBtn icon="back" label="Back" onPress={onExit} tone="scrim" style={styles.flatBtn} />
      <View style={{ flex: 1, marginHorizontal: space.s }}>
        <Txt variant="titleSmall" color={WHITE} lines={1}>
          {item.title}
        </Txt>
        {subtitle ? (
          <Txt variant="bodySmall" color={WHITE_MUTED} lines={1}>
            {subtitle}
          </Txt>
        ) : null}
      </View>
      {CastButton ? (
        <View style={styles.castBox}>
          <CastButton style={styles.castButton} tintColor={WHITE} />
        </View>
      ) : null}
      <IconBtn icon="moreVert" label="More options" onPress={() => setSheet('more')} tone="scrim" style={styles.flatBtn} />
    </View>
  );

  const paused = playback.state === 'paused' || playback.state === 'ended';
  const centre = (
    <View style={styles.centreRow} pointerEvents="box-none">
      <RoundButton
        icon="replay10"
        label={`Back ${settings.skipSeconds} seconds`}
        size={TARGET_LARGE}
        caption={`${settings.skipSeconds}`}
        onPress={() => {
          playback.seekBy(-stepMs);
          showControls();
        }}
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={paused ? 'Play' : 'Pause'}
        onPress={() => {
          playback.togglePlayPause();
          showControls();
        }}
        android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true, radius: 40 }}
        style={({ pressed }) => [styles.playButton, { opacity: pressed ? 0.8 : 1 }]}>
        {busy ? <ActivityIndicator color={WHITE} size="large" /> : <Icon name={paused ? 'play' : 'pause'} color={WHITE} size={40} filled />}
      </Pressable>
      <RoundButton
        icon="forward10"
        label={`Forward ${settings.skipSeconds} seconds`}
        size={TARGET_LARGE}
        caption={`${settings.skipSeconds}`}
        onPress={() => {
          playback.seekBy(stepMs);
          showControls();
        }}
      />
    </View>
  );

  const seekBar = (
    <View>
      <View
        style={styles.barHit}
        onLayout={e => {
          barWidth.current = Math.max(1, e.nativeEvent.layout.width);
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Position"
        accessibilityValue={{ text: `${formatClock(shownMs)} of ${formatClock(durationMs)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={e => playback.seekBy(e.nativeEvent.actionName === 'increment' ? stepMs : -stepMs)}
        {...scrubber.panHandlers}>
        <View style={styles.barTrack}>
          <View style={[styles.barFill, { width: `${progress * 100}%`, backgroundColor: accent }]} />
          {durationMs > 0
            ? segments.map(s => (
                <View
                  key={`${s.kind}-${s.startMs}`}
                  pointerEvents="none"
                  style={[
                    styles.segment,
                    {
                      left: `${(Math.max(0, s.startMs) / durationMs) * 100}%`,
                      width: `${(Math.max(0, Math.min(durationMs, s.endMs) - s.startMs) / durationMs) * 100}%`,
                    },
                  ]}
                />
              ))
            : null}
        </View>
        <View
          pointerEvents="none"
          style={[styles.thumb, { left: `${progress * 100}%`, backgroundColor: accent }, scrubMs !== null && styles.thumbActive]}
        />
        {scrubMs !== null ? (
          <View pointerEvents="none" style={[styles.bubbleWrap, { left: `${progress * 100}%` }]}>
            <View style={styles.bubble}>
              <Text style={styles.bubbleText}>{formatClock(scrubMs)}</Text>
              {segmentAt(segments, scrubMs) ? <Text style={styles.bubbleSub}>{segmentAt(segments, scrubMs)}</Text> : null}
            </View>
          </View>
        ) : null}
      </View>
      <View style={styles.times}>
        <Txt variant="labelSmall" color={WHITE}>
          {formatClock(shownMs)}
        </Txt>
        <Txt variant="labelSmall" color={WHITE_MUTED}>
          {durationMs > 0 ? `−${formatClock(durationMs - shownMs)}` : ''}
        </Txt>
      </View>
    </View>
  );

  const buttonRow = (
    <View style={styles.buttonRow}>
      <RowButton icon="lock" label="Lock" onPress={lock} />
      {hasTracks ? <RowButton icon="captions" label="Audio & subtitles" onPress={() => setSheet('tracks')} /> : null}
      {item.kind === 'episode' && seasonEpisodes.length > 0 ? (
        <RowButton icon="series" label="Episodes" onPress={() => setSheet('episodes')} />
      ) : null}
      {rate !== 1 ? <RowButton icon="speed" label={`${rate}×`} onPress={() => setSheet('speed')} /> : null}
      {sleep.kind !== 'off' ? <RowButton icon="timer" label={sleepLabel} onPress={() => setSheet('sleep')} /> : null}
      <View style={{ flex: 1 }} />
      {nextEpisode ? <RowButton icon="next" label="Next episode" onPress={() => playNext(false)} /> : null}
    </View>
  );

  const seekLabel = swipe && swipe.deltaMs !== 0 ? formatSeekDelta(swipe.deltaMs) : null;
  const level = levelShown === 'brightness' ? brightness : volume;
  const showOverlay = !locked && !stillAsk && (tabletop || controls);

  return (
    <View
      style={styles.screen}
      onTouchStart={() => {
        unattendedEpisodes = 0;
      }}>
      <View style={tabletop ? { height: videoHeight, overflow: 'hidden' } : StyleSheet.absoluteFill}>
        {video}

        {/* Brightness without screen control (not the Android app): a dark veil over the picture. */}
        {!screenControl && brightness < 1 ? (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veilOpacity(brightness) }]} />
        ) : null}

        <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />

        {busy && !swipe && !(showOverlay && !tabletop) ? (
          <View style={styles.centreFill} pointerEvents="none">
            <ActivityIndicator color={WHITE} size="large" />
          </View>
        ) : null}

        {ripple ? (
          <View pointerEvents="none" style={[styles.ripple, ripple.side === 'left' ? styles.rippleLeft : styles.rippleRight]}>
            <Icon name={ripple.side === 'left' ? 'replay10' : 'forward10'} color={WHITE} size={32} />
            <Text style={styles.rippleText}>
              {ripple.side === 'left' ? '−' : '+'}
              {Math.round(ripple.totalMs / 1000)} s
            </Text>
          </View>
        ) : null}

        {seekLabel ? (
          <View style={styles.centreFill} pointerEvents="none">
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{seekLabel}</Text>
              <Text style={styles.badgeSub}>
                {formatClock(shownMs)}
                {durationMs > 0 ? ` / ${formatClock(durationMs)}` : ''}
              </Text>
            </View>
          </View>
        ) : null}

        {levelShown ? (
          <View pointerEvents="none" style={[styles.level, levelShown === 'brightness' ? { left: insets.left + space.xl } : { right: insets.right + space.xl }]}>
            <Icon name={levelShown === 'brightness' ? 'sun' : 'volume'} color={WHITE} size={22} />
            <View style={styles.levelTrack}>
              <View style={[styles.levelFill, { height: `${Math.round(level * 100)}%`, backgroundColor: accent }]} />
            </View>
            <Text style={styles.levelText}>{Math.round(level * 100)}%</Text>
          </View>
        ) : null}

        {/* Full screen: the controls over a scrim. */}
        {showOverlay && !tabletop ? (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]} />
            <View style={{ paddingTop: insets.top + space.xs, paddingLeft: insets.left + space.s, paddingRight: insets.right + space.s }}>
              {topBar}
            </View>
            <View style={styles.centreFill} pointerEvents="box-none">
              {centre}
            </View>
            <View
              style={[
                styles.bottom,
                { paddingBottom: insets.bottom + space.s, paddingLeft: insets.left + space.l, paddingRight: insets.right + space.l },
              ]}>
              {seekBar}
              {buttonRow}
            </View>
          </View>
        ) : null}

        {/* Skip Intro / Skip Recap / Skip Credits. */}
        {prompt?.kind === 'skip' && !locked && !stillAsk ? (
          <View
            style={[
              styles.corner,
              { right: insets.right + space.xl, bottom: (showOverlay && !tabletop ? 150 : space.xl) + (tabletop ? 0 : insets.bottom) },
            ]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={prompt.label}
              onPress={pressSkip}
              android_ripple={{ color: 'rgba(0,0,0,0.15)' }}
              style={({ pressed }) => [styles.skipButton, { opacity: pressed ? 0.85 : 1 }]}>
              <Icon name="next" color="#000" size={20} />
              <Text style={styles.skipLabel}>{prompt.label}</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Up Next: the next episode with a countdown. */}
        {upNextCard && nextEpisode ? (
          <View
            style={[
              styles.corner,
              { right: insets.right + space.xl, bottom: (showOverlay && !tabletop ? 150 : space.xl) + (tabletop ? 0 : insets.bottom) },
            ]}>
            <View style={[styles.upNext, { backgroundColor: c.surfaceHigh }]}>
              <Artwork uri={nextEpisode.thumbUrl ?? nextEpisode.landscapeUrl} title={nextEpisode.title} style={styles.upNextArt} rounded={radius.s} />
              <View style={{ flex: 1, marginLeft: space.m }}>
                <Txt variant="labelSmall" color={c.textMuted}>
                  {autoplay ? `Up next in ${Math.ceil(countdownMs / 1000)}` : 'Up next'}
                </Txt>
                <Txt variant="label" lines={1}>
                  {[episodeCode(nextEpisode), nextEpisode.title].filter(Boolean).join('  ')}
                </Txt>
                <View style={styles.upNextButtons}>
                  <Btn label="Play now" icon="play" onPress={() => playNext(false)} />
                  <Btn label="Watch credits" kind="text" onPress={() => setUpNextDismissed(true)} />
                </View>
              </View>
            </View>
          </View>
        ) : null}

        {stats ? (
          <View pointerEvents="none" style={[styles.stats, { top: insets.top + 64, left: insets.left + space.l }]}>
            {statsLines(playback, rate, resizeMode, maxBitrate).map(line => (
              <Text key={line} style={styles.statsText}>
                {line}
              </Text>
            ))}
          </View>
        ) : null}

        {locked && unlockShown ? (
          <View style={styles.centreFill} pointerEvents="box-none">
            <IconBtn icon="unlock" label="Unlock controls" onPress={unlock} tone="scrim" size={28} />
            <Txt variant="labelSmall" color={WHITE_MUTED} style={{ marginTop: space.s }}>
              Tap to unlock
            </Txt>
          </View>
        ) : null}
      </View>

      {/* Tabletop: the picture above the hinge, the controls on the lower half, always shown. */}
      {tabletop ? (
        <View
          style={[
            styles.tabletopPanel,
            {
              marginTop: Math.max(0, posture.hingeEnd - posture.hingeStart),
              paddingBottom: insets.bottom + space.m,
              paddingLeft: insets.left + space.l,
              paddingRight: insets.right + space.l,
            },
          ]}>
          {locked ? (
            <View style={styles.centreFill}>
              <IconBtn icon="unlock" label="Unlock controls" onPress={unlock} tone="scrim" size={28} />
            </View>
          ) : (
            <>
              {topBar}
              {seekBar}
              <View style={{ flex: 1, justifyContent: 'center' }}>{centre}</View>
              {buttonRow}
            </>
          )}
        </View>
      ) : null}

      {stillAsk ? (
        <View style={[StyleSheet.absoluteFill, styles.still]}>
          <Txt variant="headline" color={WHITE} center>
            Still watching?
          </Txt>
          <Txt variant="body" color={WHITE_MUTED} center style={{ marginTop: space.s }}>
            {item.seriesTitle ? `${item.seriesTitle} is paused.` : 'Playback is paused.'}
          </Txt>
          <View style={styles.errorButtons}>
            <Btn label="Continue watching" icon="play" onPress={keepWatching} />
            <ScrimButton label="Back" onPress={onExit} />
          </View>
        </View>
      ) : null}

      {/* ---- Sheets ---- */}

      {sheet === 'more' ? (
        <Sheet
          title="Options"
          onClose={closeSheet}
          options={[
            { label: 'Playback speed', detail: rate === 1 ? 'Normal' : `${rate}×`, icon: 'speed', onPress: () => setSheet('speed') },
            {
              label: 'Aspect',
              detail: ASPECTS.find(a => a.mode === resizeMode)?.label,
              icon: 'aspect',
              onPress: () => setSheet('aspect'),
            },
            { label: 'Sleep timer', detail: sleepLabel, icon: 'timer', onPress: () => setSheet('sleep') },
            {
              label: 'Stats for nerds',
              detail: stats ? 'On' : 'Off',
              icon: 'info',
              selected: stats,
              onPress: () => {
                setStats(s => !s);
                closeSheet();
              },
            },
          ]}
        />
      ) : null}

      {sheet === 'speed' ? (
        <Sheet
          title="Playback speed"
          onClose={closeSheet}
          options={SPEEDS.map(s => ({
            label: s === 1 ? 'Normal' : `${s}×`,
            selected: s === rate,
            onPress: () => {
              setRate(s);
              closeSheet();
            },
          }))}
        />
      ) : null}

      {sheet === 'aspect' ? (
        <Sheet
          title="Aspect"
          subtitle="Pinch the picture to switch between Fit and Fill."
          onClose={closeSheet}
          options={ASPECTS.map(a => ({
            label: a.label,
            detail: a.detail,
            selected: a.mode === resizeMode,
            onPress: () => {
              setResizeMode(a.mode);
              closeSheet();
            },
          }))}
        />
      ) : null}

      {sheet === 'sleep' ? (
        <Sheet
          title="Sleep timer"
          subtitle={sleep.kind === 'off' ? 'Pause playback after a while.' : `Now: ${sleepLabel}`}
          onClose={closeSheet}
          options={[
            { label: 'Off', selected: sleep.kind === 'off', onPress: () => {
                setSleep({ kind: 'off' });
                closeSheet();
              },
            },
            ...SLEEP_MINUTES.map(m => ({
              label: `${m} minutes`,
              selected: sleep.kind === 'time' && sleep.minutes === m,
              onPress: () => {
                setNow(Date.now());
                setSleep({ kind: 'time', endsAt: Date.now() + m * 60000, minutes: m });
                closeSheet();
              },
            })),
            {
              label: item.kind === 'episode' ? 'End of episode' : 'End of film',
              selected: sleep.kind === 'episode',
              onPress: () => {
                setSleep({ kind: 'episode' });
                closeSheet();
              },
            },
          ]}
        />
      ) : null}

      {sheet === 'tracks' ? (
        <Sheet title={trackBusy ? 'Changing…' : 'Audio & subtitles'} onClose={closeSheet} error={trackError}>
          <SectionLabel>Audio</SectionLabel>
          {(playback.tracks?.audio ?? []).map(a => (
            <OptionRow
              key={`a${a.index}`}
              label={a.label}
              selected={a.index === playback.selection?.audioIndex}
              disabled={trackBusy}
              onPress={() => void chooseTracks({ audioIndex: a.index })}
            />
          ))}
          <SectionLabel>Subtitles</SectionLabel>
          <OptionRow
            label="Off"
            selected={(playback.selection?.subtitleIndex ?? -1) < 0}
            disabled={trackBusy}
            onPress={() => void chooseTracks({ subtitleIndex: -1 })}
          />
          {(playback.tracks?.subtitles ?? []).map(s => (
            <OptionRow
              key={`s${s.index}`}
              label={s.label}
              detail={s.isForced ? 'Forced' : undefined}
              selected={s.index === playback.selection?.subtitleIndex}
              disabled={trackBusy}
              onPress={() => void chooseTracks({ subtitleIndex: s.index })}
            />
          ))}
        </Sheet>
      ) : null}

      {sheet === 'episodes' ? (
        <Sheet
          title={item.seasonIndex !== undefined ? (item.seasonIndex === 0 ? 'Specials' : `Season ${item.seasonIndex}`) : 'Episodes'}
          subtitle={item.seriesTitle}
          onClose={closeSheet}
          options={seasonEpisodes.map(ep => ({
            label: `${ep.index !== undefined ? `${ep.index}. ` : ''}${ep.title}`,
            detail: [ep.id === item.id ? 'Playing now' : ep.played ? 'Watched' : '', formatRuntime(ep.runtimeMs)].filter(Boolean).join(' · '),
            selected: ep.id === item.id,
            onPress: () => {
              closeSheet();
              if (ep.id !== item.id) {
                onPlayNext(ep);
              }
            },
          }))}
        />
      ) : null}
    </View>
  );
}

// ---- Small pieces -----------------------------------------------------------------------------------------

/** The platform's Cast button, when the shell provides one. */
function castButton(): ComponentType<any> | null {
  const candidate = (platform() as any).CastButton;
  return typeof candidate === 'function' || (typeof candidate === 'object' && candidate !== null) ? candidate : null;
}

/** The label of the marker at `ms`, for the seek preview. */
function segmentAt(segments: MediaSegment[], ms: number): string | null {
  const s = segments.find(x => ms >= x.startMs && ms < x.endMs);
  return s ? { intro: 'Intro', recap: 'Recap', credits: 'Credits' }[s.kind] : null;
}

function statsLines(
  p: { state: string; positionMs: number; durationMs: number; tracks?: { audio: { index: number; label: string }[]; subtitles: { index: number; label: string }[] }; selection?: TrackSelection },
  rate: number,
  resizeMode: ResizeMode,
  maxBitrate: number | undefined,
): string[] {
  const audio = p.tracks?.audio.find(a => a.index === p.selection?.audioIndex)?.label ?? 'default';
  const sub = (p.selection?.subtitleIndex ?? -1) < 0 ? 'off' : p.tracks?.subtitles.find(s => s.index === p.selection?.subtitleIndex)?.label ?? `#${p.selection?.subtitleIndex}`;
  return [
    `State      ${p.state}`,
    `Position   ${formatClock(p.positionMs)} / ${formatClock(p.durationMs)}`,
    `Speed      ${rate}×`,
    `Resize     ${resizeMode}`,
    `Max rate   ${maxBitrate ? `${(maxBitrate / 1_000_000).toFixed(1)} Mbps` : 'auto'}`,
    `Audio      ${audio}`,
    `Subtitles  ${sub}`,
  ];
}

function RoundButton({ icon, label, onPress, size, caption }: { icon: IconName; label: string; onPress: () => void; size: number; caption?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.25)', borderless: true, radius: size / 2 + 4 }}
      style={({ pressed }) => [{ width: size + 8, height: size + 8, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 }]}>
      <Icon name={icon} color={WHITE} size={34} />
      {caption && caption !== '10' ? <Text style={styles.roundCaption}>{caption}</Text> : null}
    </Pressable>
  );
}

function RowButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      style={({ pressed }) => [styles.rowButton, { opacity: pressed ? 0.75 : 1 }]}>
      <Icon name={icon} color={WHITE} size={20} />
      <Txt variant="label" color={WHITE} lines={1}>
        {label}
      </Txt>
    </Pressable>
  );
}

function ScrimButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      android_ripple={{ color: 'rgba(255,255,255,0.2)' }}
      style={({ pressed }) => [styles.scrimButton, { opacity: pressed ? 0.8 : 1 }]}>
      <Txt variant="label" color={WHITE}>
        {label}
      </Txt>
    </Pressable>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  const { c } = useTheme();
  return (
    <Txt variant="labelSmall" color={c.textMuted} style={{ paddingHorizontal: space.xl, paddingTop: space.m, paddingBottom: space.xs }}>
      {children}
    </Txt>
  );
}

function OptionRow({ label, detail, selected, disabled, onPress }: { label: string; detail?: string; selected?: boolean; disabled?: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      accessibilityLabel={[label, detail].filter(Boolean).join(', ')}
      disabled={disabled}
      onPress={onPress}
      android_ripple={{ color: c.outline }}
      style={[styles.optionRow, { opacity: disabled ? 0.5 : 1 }]}>
      <View style={{ flex: 1 }}>
        <Txt variant="body" color={selected ? c.accent : c.text}>
          {label}
        </Txt>
        {detail ? (
          <Txt variant="bodySmall" color={c.textMuted}>
            {detail}
          </Txt>
        ) : null}
      </View>
      {selected ? <Icon name="check" color={c.accent} size={20} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  captions: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  centreFill: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  errorScreen: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xl },
  errorButtons: { flexDirection: 'row', gap: space.m, marginTop: space.xl },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: TARGET },
  flatBtn: { backgroundColor: 'transparent' },
  castBox: { width: TARGET, height: TARGET, alignItems: 'center', justifyContent: 'center' },
  castButton: { width: 24, height: 24 },
  centreRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xxl },
  playButton: {
    width: TARGET_LARGE + 24,
    height: TARGET_LARGE + 24,
    borderRadius: (TARGET_LARGE + 24) / 2,
    backgroundColor: 'rgba(0,0,0,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roundCaption: { position: 'absolute', bottom: 2, color: WHITE, fontSize: 11, fontWeight: '700' },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  barHit: { height: 32, justifyContent: 'center' },
  barTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  barFill: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  segment: { position: 'absolute', top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.55)' },
  thumb: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, top: 9 },
  thumbActive: { width: 20, height: 20, borderRadius: 10, marginLeft: -10, top: 6 },
  bubbleWrap: { position: 'absolute', bottom: 34, width: 120, marginLeft: -60, alignItems: 'center' },
  bubble: { paddingHorizontal: space.m, paddingVertical: space.xs, borderRadius: radius.s, backgroundColor: SCRIM_STRONG, alignItems: 'center' },
  bubbleText: { color: WHITE, fontSize: 16, fontWeight: '700' },
  bubbleSub: { color: WHITE_MUTED, fontSize: 12 },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -2 },
  buttonRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginTop: space.xs, marginHorizontal: -space.s },
  rowButton: { flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: TARGET, paddingHorizontal: space.m, borderRadius: radius.pill },
  scrimButton: {
    minHeight: 40,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ripple: {
    position: 'absolute',
    top: '30%',
    bottom: '30%',
    width: '28%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  rippleLeft: { left: 0, borderTopRightRadius: 999, borderBottomRightRadius: 999 },
  rippleRight: { right: 0, borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
  rippleText: { color: WHITE, fontSize: 16, fontWeight: '700', marginTop: space.xs },
  badge: { alignItems: 'center', paddingHorizontal: space.xl, paddingVertical: space.m, borderRadius: radius.m, backgroundColor: SCRIM_STRONG },
  badgeText: { color: WHITE, fontSize: 28, fontWeight: '800' },
  badgeSub: { color: WHITE_MUTED, fontSize: 14, marginTop: space.xs },
  level: {
    position: 'absolute',
    top: '22%',
    bottom: '22%',
    width: 56,
    alignItems: 'center',
    paddingVertical: space.m,
    borderRadius: radius.m,
    backgroundColor: SCRIM_STRONG,
  },
  levelTrack: { flex: 1, width: 6, borderRadius: 3, marginVertical: space.s, backgroundColor: 'rgba(255,255,255,0.25)', justifyContent: 'flex-end', overflow: 'hidden' },
  levelFill: { width: '100%' },
  levelText: { color: WHITE, fontSize: 12, fontWeight: '700' },
  corner: { position: 'absolute' },
  skipButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s,
    minHeight: TARGET,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    backgroundColor: WHITE,
  },
  skipLabel: { color: '#000', fontSize: 15, fontWeight: '700' },
  upNext: { flexDirection: 'row', alignItems: 'center', width: 400, maxWidth: '100%', padding: space.m, borderRadius: radius.m },
  upNextArt: { width: 112, height: 63 },
  upNextButtons: { flexDirection: 'row', alignItems: 'center', gap: space.s, marginTop: space.s },
  stats: { position: 'absolute', padding: space.m, borderRadius: radius.s, backgroundColor: SCRIM_STRONG },
  statsText: { color: WHITE, fontSize: 12, fontFamily: 'monospace' },
  tabletopPanel: { flex: 1, backgroundColor: '#000', paddingTop: space.s, gap: space.xs },
  still: { alignItems: 'center', justifyContent: 'center', backgroundColor: SCRIM_STRONG, paddingHorizontal: space.xl },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: space.l, minHeight: TARGET + 8, paddingHorizontal: space.xl, paddingVertical: space.s },
});
