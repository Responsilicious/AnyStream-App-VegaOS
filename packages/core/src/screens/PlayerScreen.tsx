import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { isTouch, platform, useSafeInsets, useTVEventHandler } from '../platform';
import { FocusButton } from '../components/FocusButton';
import { TrackMenu } from '../components/TrackMenu';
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
import type { AudioOutput, MediaItem, MediaProvider, MediaSegment, StartChoice, TrackSelection } from '../providers/types';
import { SEEK_DEBOUNCE_MS, SEEK_STEP_MS, SWIPE_STEP_DESIGN_PX, UP_NEXT_COUNTDOWN_MS } from '../config';
import { colors, focus, spacing, type } from '../theme';
import { formatClock } from '../util/ticks';
import { px, useScale } from '../layout';
import { Icon } from '../touch/Icon';
import { TrackSheet } from '../touch/TrackSheet';

interface Props {
  provider: MediaProvider;
  item: MediaItem;
  /** The version and tracks chosen on the title page, if any. */
  choice?: StartChoice;
  /** Stereo or surround speakers (see `AudioOutput`), and where a change in the menu is saved. */
  audioOutput?: AudioOutput;
  onAudioOutputChange?: (output: AudioOutput) => void;
  onExit: () => void;
  /** Up Next: replace this viewing with the next episode. */
  onPlayNext: (item: MediaItem) => void;
}

const OVERLAY_HIDE_MS = 5000;
/** How long the "+30s" badge stays after the last skip press, past the moment the seek commits. */
const SEEK_BADGE_LINGER_MS = 600;
/** How long the brightness or volume level stays on screen after the finger lifts. */
const LEVEL_LINGER_MS = 800;
/** Treat the end as reached this close to it: the last frames can report `ended` a little early or late. */
const END_SLACK_MS = 5000;

type UpNextButton = 'play' | 'credits';

export function PlayerScreen({ provider, item, choice, audioOutput, onAudioOutputChange, onExit, onPlayNext }: Props) {
  const { VideoSurface } = platform();
  const playback = usePlayback(provider, item, choice, audioOutput);
  const [speakers, setSpeakers] = useState(audioOutput);
  // Phones and tablets: on-screen controls, tap to play or pause, double tap the sides to skip.
  const touch = isTouch();
  const insets = useSafeInsets();
  const scale = useScale();
  const win = useWindowDimensions();
  const [overlayVisible, setOverlayVisible] = useState(true);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuBusy, setMenuBusy] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);

  // Markers and the next episode, asked for once per viewing. Both are optional: failures mean no buttons.
  const [segments, setSegments] = useState<MediaSegment[]>([]);
  const [nextEpisode, setNextEpisode] = useState<MediaItem | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    provider.getSegments(item.id, controller.signal).then(
      found => {
        if (!controller.signal.aborted) {
          setSegments(found);
        }
      },
      () => undefined,
    );
    if (item.kind === 'episode' && item.seriesId) {
      provider.getEpisodes(item.seriesId).then(
        episodes => {
          if (!controller.signal.aborted) {
            setNextEpisode(nextEpisodeAfter(episodes, item));
          }
        },
        () => undefined,
      );
    }
    return () => controller.abort();
  }, [provider, item]);

  // Skip presses on the remote add up ("+30s") until the seek commits.
  const [seekBadge, setSeekBadge] = useState(0);
  const seekBadgeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Swipe to seek: where the drag started and how far it now points.
  const [swipe, setSwipe] = useState<{ baseMs: number; deltaMs: number } | null>(null);

  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    setMenuError(null);
  }, []);

  const chooseTracks = useCallback(
    async (change: Partial<TrackSelection>) => {
      setMenuBusy(true);
      setMenuError(null);
      try {
        await playback.changeTracks(change);
        setMenuOpen(false);
      } catch (e) {
        setMenuError(
          isJellyfinError(e) ? describeError(e) : 'That track could not be played. The current one is still playing.',
        );
      } finally {
        setMenuBusy(false);
      }
    },
    [playback],
  );

  const chooseSpeakers = useCallback(
    async (output: AudioOutput) => {
      if (output === speakers) {
        setMenuOpen(false);
        return;
      }
      setMenuBusy(true);
      setMenuError(null);
      try {
        await playback.changeAudioOutput(output);
        setSpeakers(output);
        onAudioOutputChange?.(output);
        setMenuOpen(false);
      } catch (e) {
        setMenuError(
          isJellyfinError(e) ? describeError(e) : 'The sound could not be changed. The current stream is still playing.',
        );
      } finally {
        setMenuBusy(false);
      }
    },
    [playback, speakers, onAudioOutputChange],
  );

  const showOverlay = useCallback(() => {
    setOverlayVisible(true);
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
    }
    hideTimer.current = setTimeout(() => setOverlayVisible(false), OVERLAY_HIDE_MS);
  }, []);

  useEffect(() => {
    showOverlay();
    return () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
      if (seekBadgeTimer.current) {
        clearTimeout(seekBadgeTimer.current);
      }
    };
  }, [showOverlay]);

  const nudge = useCallback(
    (deltaMs: number) => {
      playback.seekBy(deltaMs);
      setSeekBadge(prev => prev + deltaMs);
      if (seekBadgeTimer.current) {
        clearTimeout(seekBadgeTimer.current);
      }
      seekBadgeTimer.current = setTimeout(() => setSeekBadge(0), SEEK_DEBOUNCE_MS + SEEK_BADGE_LINGER_MS);
    },
    [playback],
  );

  // ---- Skip Intro / Skip Recap / Skip Credits and Up Next -------------------------------------------------

  const prompt = useMemo(
    () => (playback.error ? null : skipPromptAt(segments, playback.positionMs, playback.durationMs, !!nextEpisode)),
    [segments, playback.positionMs, playback.durationMs, playback.error, nextEpisode],
  );
  const upNextShowing = prompt?.kind === 'upNext';
  const [upNextDismissed, setUpNextDismissed] = useState(false);
  const [countdownMs, setCountdownMs] = useState(UP_NEXT_COUNTDOWN_MS);
  const [upNextFocus, setUpNextFocus] = useState<UpNextButton>('play');
  const upNextCard = upNextShowing && !upNextDismissed && !menuOpen;

  // Leaving the credits (seeking back) resets Up Next, so it comes back fresh next time.
  useEffect(() => {
    if (!upNextShowing) {
      setUpNextDismissed(false);
      setCountdownMs(UP_NEXT_COUNTDOWN_MS);
      setUpNextFocus('play');
    }
  }, [upNextShowing]);

  const playNext = useCallback(() => {
    if (nextEpisode) {
      onPlayNext(nextEpisode);
    }
  }, [nextEpisode, onPlayNext]);

  // The countdown runs only while the film plays, so pausing on the credits holds it.
  const playing = playback.state === 'playing';
  useEffect(() => {
    if (!upNextCard || !playing) {
      return;
    }
    const timer = setInterval(() => setCountdownMs(ms => Math.max(0, ms - 1000)), 1000);
    return () => clearInterval(timer);
  }, [upNextCard, playing]);
  useEffect(() => {
    if (upNextCard && countdownMs <= 0) {
      playNext();
    }
  }, [upNextCard, countdownMs, playNext]);

  // At the very end: the next episode if Up Next was not turned down, otherwise back to where playback started.
  useEffect(() => {
    if (playback.state !== 'ended') {
      return;
    }
    if (playback.durationMs > 0 && playback.positionMs < playback.durationMs - END_SLACK_MS) {
      return;
    }
    if (nextEpisode && !upNextDismissed) {
      playNext();
    } else {
      onExit();
    }
    // Only the arrival at 'ended' matters, not later position ticks.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playback.state]);

  const pressSkip = useCallback(() => {
    if (prompt?.kind === 'skip') {
      playback.seekTo(prompt.targetMs);
      showOverlay();
    }
  }, [prompt, playback, showOverlay]);

  const watchCredits = useCallback(() => setUpNextDismissed(true), []);

  // ---- Remote keys ----------------------------------------------------------------------------------------

  // Back leaves the player (and so stops playback and reports the position). On the Up Next card it only
  // turns Up Next down, as "Watch credits" does.
  const upNextCardRef = useRef(upNextCard);
  upNextCardRef.current = upNextCard;
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (upNextCardRef.current) {
        setUpNextDismissed(true);
        return true;
      }
      onExit();
      return true;
    });
    return () => subscription.remove();
  }, [onExit]);

  useTVEventHandler(event => {
    // Every key fires twice: 0 = pressed, 1 = released. Act on the press only. While the menu is open its own
    // buttons take the keys, so Select must not also pause the film behind it.
    if (playback.error || event.eventKeyAction === 1 || menuOpen) {
      return;
    }
    // Logged so the name the stick gives each remote key can be read back if a key does nothing.
    console.log(`player key: ${event.eventType}`);

    // The Up Next card takes Left/Right (between its two buttons) and Select.
    if (upNextCard) {
      switch (event.eventType) {
        case 'left':
          setUpNextFocus('play');
          return;
        case 'right':
          setUpNextFocus('credits');
          return;
        case 'select':
          if (upNextFocus === 'play') {
            playNext();
          } else {
            watchCredits();
          }
          return;
        default:
          break;
      }
    }

    switch (event.eventType) {
      // The remote's Menu button (three lines) opens audio and subtitles. Down does too, as a fallback in case the
      // stick names the Menu key differently.
      case 'menu':
      case 'more':
      case 'down':
        setMenuOpen(true);
        return;
      case 'select':
        // While Skip Intro (or Recap, or Credits) shows, Select presses it; Play/Pause still pauses.
        if (prompt?.kind === 'skip') {
          pressSkip();
          return;
        }
        playback.togglePlayPause();
        break;
      case 'playpause':
        playback.togglePlayPause();
        break;
      case 'right':
      case 'forward':
      case 'skip_forward':
        nudge(SEEK_STEP_MS);
        break;
      case 'left':
      case 'rewind':
      case 'skip_backward':
        nudge(-SEEK_STEP_MS);
        break;
      default:
        break;
    }
    showOverlay();
  });

  // ---- Touch gestures (phones and tablets) ----------------------------------------------------------------
  // Sideways: seek in 10 s steps. Up and down on the left half: brightness; on the right half: volume.

  const [brightness, setBrightness] = useState(sessionBrightness.get());
  const [volume, setVolumeShown] = useState(sessionVolume.get());
  /** The brightness or volume level being swiped, shown at the side while it changes. */
  const [levelShown, setLevelShown] = useState<'brightness' | 'volume' | null>(null);
  const levelTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (levelTimer.current) {
        clearTimeout(levelTimer.current);
      }
    },
    [],
  );

  // The responder is made once; it reads the latest values through this ref.
  // On a TV a tap (if one ever arrives) only shows the controls. On a touch screen a tap plays or pauses and shows
  // the controls; a quick second tap on the left or right third skips back or forward instead, so a side tap
  // waits DOUBLE_TAP_MS before it pauses.
  const lastTap = useRef<{ at: number; side: TapSide } | null>(null);
  const pendingTap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cancelPendingTap = () => {
    if (pendingTap.current) {
      clearTimeout(pendingTap.current);
      pendingTap.current = null;
    }
  };
  useEffect(() => cancelPendingTap, []);
  const togglePause = () => {
    playback.togglePlayPause();
    showOverlay();
  };
  const onTap = (x: number) => {
    if (!touch) {
      showOverlay();
      return;
    }
    const side = tapSide(x, win.width);
    const now = Date.now();
    const action = touchTapAction(side, lastTap.current, now);
    lastTap.current = { at: now, side };
    cancelPendingTap();
    if (action === 'skipBack' || action === 'skipForward') {
      nudge(action === 'skipBack' ? -SEEK_STEP_MS : SEEK_STEP_MS);
      showOverlay();
    } else if (action === 'toggle') {
      togglePause();
    } else {
      pendingTap.current = setTimeout(() => {
        pendingTap.current = null;
        live.current.togglePause();
      }, DOUBLE_TAP_MS);
    }
  };
  const live = useRef({ playback, showOverlay, onTap, togglePause, stepWidth: scale(SWIPE_STEP_DESIGN_PX), win });
  live.current = { playback, showOverlay, onTap, togglePause, stepWidth: scale(SWIPE_STEP_DESIGN_PX), win };
  const dragRef = useRef<
    | { kind: 'seek'; baseMs: number; deltaMs: number }
    | { kind: 'brightness' | 'volume'; startLevel: number }
    | { kind: 'none' }
    | null
  >(null);

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Every touch on the picture lands here (the buttons drawn above it take their own). A tap shows the
        // controls; a drag becomes a seek, a brightness or a volume change once its direction is clear.
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          dragRef.current = null;
        },
        onPanResponderMove: (_e, g) => {
          const { playback: p, stepWidth, win: screen } = live.current;
          let drag = dragRef.current;
          if (!drag) {
            const kind = classifyDrag(g.dx, g.dy, g.x0, g.y0, screen.width, screen.height);
            if (!kind) {
              // Too small to tell yet; a vertical drag from the top or bottom edge stays with the system.
              if (Math.abs(g.dy) > DRAG_START) {
                dragRef.current = { kind: 'none' };
              }
              return;
            }
            if (kind === 'seek') {
              drag = { kind, baseMs: p.positionMs, deltaMs: 0 };
              setSwipe({ baseMs: drag.baseMs, deltaMs: 0 });
              live.current.showOverlay();
            } else {
              drag = { kind, startLevel: kind === 'brightness' ? sessionBrightness.get() : sessionVolume.get() };
              if (levelTimer.current) {
                clearTimeout(levelTimer.current);
              }
              setLevelShown(kind);
            }
            dragRef.current = drag;
          }
          if (drag.kind === 'seek') {
            let deltaMs = swipeSeekDelta(g.dx, stepWidth, SEEK_STEP_MS);
            // Never preview past either end of the film.
            if (p.durationMs > 0) {
              deltaMs = Math.min(deltaMs, p.durationMs - 1000 - drag.baseMs);
            }
            deltaMs = Math.max(deltaMs, -drag.baseMs);
            if (deltaMs !== drag.deltaMs) {
              drag.deltaMs = deltaMs;
              setSwipe({ baseMs: drag.baseMs, deltaMs });
            }
            live.current.showOverlay();
          } else if (drag.kind === 'brightness') {
            const level = dragLevel(drag.startLevel, g.dy, screen.height);
            sessionBrightness.set(level);
            setBrightness(level);
          } else if (drag.kind === 'volume') {
            const level = dragLevel(drag.startLevel, g.dy, screen.height);
            p.setVolume(level);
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
            live.current.showOverlay();
          } else if (drag.kind !== 'none') {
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

  // Dragging along the progress bar of the touch controls: preview the time, seek on release.
  const barWidth = useRef(1);
  const scrubRef = useRef<{ startX: number } | null>(null);
  const scrubber = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: e => {
          const { playback: p } = live.current;
          if (p.durationMs <= 0) {
            return;
          }
          scrubRef.current = { startX: e.nativeEvent.locationX };
          const at = Math.max(0, Math.min(1, e.nativeEvent.locationX / barWidth.current)) * p.durationMs;
          setSwipe({ baseMs: 0, deltaMs: at });
          live.current.showOverlay();
        },
        onPanResponderMove: (_e, g) => {
          const { playback: p } = live.current;
          if (!scrubRef.current || p.durationMs <= 0) {
            return;
          }
          const at = Math.max(0, Math.min(1, (scrubRef.current.startX + g.dx) / barWidth.current)) * p.durationMs;
          setSwipe({ baseMs: 0, deltaMs: Math.min(at, p.durationMs - 1000) });
          live.current.showOverlay();
        },
        onPanResponderRelease: (_e, g) => {
          const { playback: p } = live.current;
          const start = scrubRef.current;
          scrubRef.current = null;
          setSwipe(null);
          if (start && p.durationMs > 0) {
            const at = Math.max(0, Math.min(1, (start.startX + g.dx) / barWidth.current)) * p.durationMs;
            p.seekTo(Math.min(at, p.durationMs - 1000));
          }
          live.current.showOverlay();
        },
        onPanResponderTerminate: () => {
          scrubRef.current = null;
          setSwipe(null);
        },
      }),
    [],
  );

  // ---- Drawing --------------------------------------------------------------------------------------------

  const shownPosition = swipe ? swipe.baseMs + swipe.deltaMs : playback.positionMs;
  const progress = playback.durationMs > 0 ? Math.min(1, Math.max(0, shownPosition / playback.durationMs)) : 0;
  const busy = playback.state === 'loading' || playback.state === 'buffering';
  const scrubbing = scrubRef.current !== null;
  const seekLabel = swipe
    ? scrubbing
      ? formatClock(shownPosition)
      : swipe.deltaMs !== 0
        ? formatSeekDelta(swipe.deltaMs)
        : null
    : seekBadge !== 0
      ? formatSeekDelta(seekBadge)
      : null;

  return (
    <View style={styles.screen}>
      <VideoSurface
        onSurfaceViewCreated={playback.onSurfaceViewCreated}
        onSurfaceViewDestroyed={playback.onSurfaceViewDestroyed}
        onCaptionViewCreated={playback.onCaptionViewCreated}
        onCaptionViewDestroyed={playback.onCaptionViewDestroyed}
        captionsStyle={styles.captions}
      />

      {/* Brightness: a dark veil over the picture (no system setting is touched). */}
      {brightness < 1 ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#000', opacity: veilOpacity(brightness) }]} />
      ) : null}

      {/* Touch layer over the picture: a tap shows the controls; drags seek, or set brightness and volume. */}
      {!playback.error && (
        <View style={StyleSheet.absoluteFill} {...responder.panHandlers} />
      )}

      {busy && !playback.error && !swipe && (
        <View style={styles.spinner} pointerEvents="none">
          <ActivityIndicator color={colors.text} size="large" />
        </View>
      )}

      {seekLabel && !playback.error ? (
        <View style={styles.seekBadgeWrap} pointerEvents="none">
          <View style={styles.seekBadge}>
            <Text style={styles.seekBadgeText}>{seekLabel}</Text>
            {swipe && !scrubbing ? <Text style={styles.seekBadgeTime}>{formatClock(shownPosition)}</Text> : null}
          </View>
        </View>
      ) : null}

      {levelShown && !playback.error ? (
        <View pointerEvents="none" style={[styles.levelWrap, levelShown === 'brightness' ? styles.levelLeft : styles.levelRight]}>
          <Text style={styles.levelPercent}>{Math.round((levelShown === 'brightness' ? brightness : volume) * 100)}%</Text>
          <View style={styles.levelTrack}>
            <View style={[styles.levelFill, { height: `${Math.round((levelShown === 'brightness' ? brightness : volume) * 100)}%` }]} />
          </View>
          <Text style={styles.levelLabel}>{levelShown === 'brightness' ? 'Brightness' : 'Volume'}</Text>
        </View>
      ) : null}

      {playback.error ? (
        <View style={styles.errorPanel}>
          <Text style={styles.errorTitle}>Playback problem</Text>
          <Text style={styles.errorBody}>{playback.error}</Text>
          <FocusButton label="Back" primary preferred onPress={onExit} />
        </View>
      ) : touch ? (
        overlayVisible && (
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.touchShade]} />
            <View style={[styles.touchTop, { paddingTop: insets.top + 8, paddingLeft: insets.left + 8, paddingRight: insets.right + 8 }]}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={onExit} hitSlop={8} style={styles.touchIcon}>
                <Icon name="back" size={26} color={colors.text} />
              </Pressable>
              <Text style={styles.touchTitle} numberOfLines={1}>
                {item.kind === 'episode' && episodeCode(item) ? `${episodeCode(item)}  ${item.title}` : item.title}
              </Text>
              {playback.tracks && (playback.tracks.audio.length > 1 || playback.tracks.subtitles.length > 0) ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Audio and subtitles" onPress={() => setMenuOpen(true)} hitSlop={8} style={styles.touchIcon}>
                  <Icon name="captions" size={26} color={colors.text} />
                </Pressable>
              ) : null}
            </View>
            <View style={styles.touchCenter} pointerEvents="box-none">
              <Pressable accessibilityRole="button" accessibilityLabel="Back 10 seconds" onPress={() => { nudge(-SEEK_STEP_MS); showOverlay(); }} style={styles.touchSkip}>
                <Icon name="replay10" size={38} color={colors.text} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={playback.state === 'paused' ? 'Play' : 'Pause'}
                onPress={() => {
                  playback.togglePlayPause();
                  showOverlay();
                }}
                style={styles.touchPlay}>
                {busy ? <ActivityIndicator color={colors.text} size="large" /> : <Icon name={playback.state === 'paused' ? 'play' : 'pause'} size={40} color={colors.text} />}
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel="Forward 10 seconds" onPress={() => { nudge(SEEK_STEP_MS); showOverlay(); }} style={styles.touchSkip}>
                <Icon name="forward10" size={38} color={colors.text} />
              </Pressable>
            </View>
            <View style={[styles.touchBottom, { paddingBottom: insets.bottom + 12, paddingLeft: insets.left + 16, paddingRight: insets.right + 16 }]}>
              <Text style={styles.touchTime}>{formatClock(shownPosition)}</Text>
              <View
                style={styles.touchBar}
                onLayout={e => {
                  barWidth.current = Math.max(1, e.nativeEvent.layout.width);
                }}
                {...scrubber.panHandlers}>
                <View style={styles.touchTrack}>
                  <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
                </View>
                <View style={[styles.touchThumb, { left: `${Math.round(progress * 1000) / 10}%` }]} />
              </View>
              <Text style={styles.touchTime}>{formatClock(playback.durationMs)}</Text>
            </View>
          </View>
        )
      ) : (
        overlayVisible && (
          <View style={styles.overlay} pointerEvents="none">
            <Text style={styles.title} numberOfLines={1}>
              {item.kind === 'episode' && episodeCode(item) ? `${episodeCode(item)}  ${item.title}` : item.title}
            </Text>
            <View style={styles.bar}>
              <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
            </View>
            <View style={styles.times}>
              <Text style={styles.time}>{formatClock(shownPosition)}</Text>
              <Text style={styles.time}>{playback.state === 'paused' ? 'Paused' : '☰  Menu: audio and subtitles'}</Text>
              <Text style={styles.time}>{formatClock(playback.durationMs)}</Text>
            </View>
          </View>
        )
      )}

      {/* Skip Intro / Skip Recap / Skip Credits: Select presses it on the remote, so it is always drawn focused. */}
      {prompt?.kind === 'skip' && !menuOpen ? (
        <View style={[styles.cornerAction, overlayVisible && styles.cornerActionRaised]}>
          <Pressable
            focusable={false}
            accessibilityRole="button"
            accessibilityLabel={prompt.label}
            onPress={pressSkip}
            style={[styles.skipButton, styles.buttonFocused]}>
            <Text style={styles.skipLabel}>{prompt.label}</Text>
          </Pressable>
        </View>
      ) : null}

      {/* Skip Credits and Up Next are one card: the next episode, a countdown and Play now. */}
      {upNextCard && nextEpisode ? (
        <View style={[styles.cornerAction, overlayVisible && styles.cornerActionRaised]}>
          <View style={styles.upNext}>
            <Text style={styles.upNextHeading}>Up Next</Text>
            <Text style={styles.upNextTitle} numberOfLines={1}>
              {episodeCode(nextEpisode) ? `${episodeCode(nextEpisode)}  ` : ''}
              {nextEpisode.title}
            </Text>
            <View style={styles.upNextButtons}>
              <Pressable
                focusable={false}
                accessibilityRole="button"
                accessibilityLabel="Play now"
                onPress={playNext}
                style={[styles.skipButton, styles.primaryButton, upNextFocus === 'play' && styles.buttonFocused]}>
                <Text style={[styles.skipLabel, styles.primaryLabel]}>
                  Play now · {Math.ceil(countdownMs / 1000)}
                </Text>
              </Pressable>
              <Pressable
                focusable={false}
                accessibilityRole="button"
                accessibilityLabel="Watch credits"
                onPress={watchCredits}
                style={[styles.skipButton, upNextFocus === 'credits' && styles.buttonFocused]}>
                <Text style={styles.skipLabel}>Watch credits</Text>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {touch && menuOpen && !playback.error ? (
        <TrackSheet
          tracks={playback.tracks}
          selection={playback.selection}
          busy={menuBusy}
          error={menuError}
          onChoose={change => void chooseTracks(change)}
          onClose={closeMenu}
        />
      ) : null}
      {menuOpen && !playback.error && !touch ? (
        <TrackMenu
          tracks={playback.tracks}
          selection={playback.selection}
          busy={menuBusy}
          error={menuError}
          onChoose={change => void chooseTracks(change)}
          audioOutput={speakers}
          onAudioOutput={output => void chooseSpeakers(output)}
          onClose={closeMenu}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  captions: { position: 'absolute', left: 0, right: 0, bottom: px(120), top: 0 },
  spinner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.safeMargin,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  title: { color: colors.text, fontSize: type.heading, fontWeight: '700', marginBottom: spacing.gap },
  bar: { height: px(8), borderRadius: px(4), backgroundColor: 'rgba(255,255,255,0.3)' },
  barFill: { height: px(8), borderRadius: px(4), backgroundColor: colors.accent },
  times: { flexDirection: 'row', justifyContent: 'space-between', marginTop: px(8) },
  time: { color: colors.text, fontSize: type.caption },
  seekBadgeWrap: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  seekBadge: {
    alignItems: 'center',
    paddingHorizontal: px(40),
    paddingVertical: px(20),
    borderRadius: px(20),
    backgroundColor: 'rgba(0,0,0,0.7)',
  },
  seekBadgeText: { color: colors.text, fontSize: type.featured, fontWeight: '800' },
  seekBadgeTime: { color: colors.textMuted, fontSize: type.body, marginTop: px(4) },
  levelWrap: {
    position: 'absolute',
    top: '20%',
    bottom: '20%',
    width: px(180),
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: px(20),
    borderRadius: px(20),
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  levelLeft: { left: spacing.safeMargin },
  levelRight: { right: spacing.safeMargin },
  levelPercent: { color: colors.text, fontSize: type.body, fontWeight: '800', marginBottom: px(12) },
  levelTrack: {
    flex: 1,
    width: px(12),
    borderRadius: px(6),
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  levelFill: { width: '100%', backgroundColor: colors.accent },
  levelLabel: { color: colors.textMuted, fontSize: type.caption, marginTop: px(12) },
  // Bottom right, above the progress overlay when that shows.
  cornerAction: { position: 'absolute', right: spacing.safeMargin, bottom: spacing.safeMargin },
  cornerActionRaised: { bottom: px(260) },
  skipButton: {
    minHeight: px(64),
    paddingHorizontal: px(32),
    borderRadius: px(12),
    borderWidth: focus.borderWidth,
    borderColor: 'transparent',
    backgroundColor: 'rgba(23,33,49,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonFocused: { borderColor: colors.focusRing, transform: [{ scale: focus.scale }] },
  primaryButton: { backgroundColor: colors.accent },
  skipLabel: { color: colors.text, fontSize: type.body, fontWeight: '700' },
  primaryLabel: { color: colors.accentText },
  upNext: {
    width: px(640),
    padding: px(28),
    borderRadius: px(16),
    backgroundColor: 'rgba(11,16,27,0.92)',
  },
  upNextHeading: { color: colors.textMuted, fontSize: type.caption, fontWeight: '700', textTransform: 'uppercase' },
  upNextTitle: { color: colors.text, fontSize: type.card, fontWeight: '700', marginTop: px(6), marginBottom: px(20) },
  upNextButtons: { flexDirection: 'row', gap: px(16) },
  touchShade: { backgroundColor: 'rgba(0,0,0,0.45)' },
  touchTop: { flexDirection: 'row', alignItems: 'center' },
  touchIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  touchTitle: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700', marginHorizontal: 8 },
  touchCenter: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  touchSkip: { width: 64, height: 64, alignItems: 'center', justifyContent: 'center', marginHorizontal: 28 },
  touchPlay: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(23,33,49,0.7)' },
  touchBottom: { flexDirection: 'row', alignItems: 'center' },
  touchTime: { color: colors.text, fontSize: 13, fontWeight: '600', minWidth: 52, textAlign: 'center' },
  touchBar: { flex: 1, height: 36, justifyContent: 'center', marginHorizontal: 8 },
  touchTrack: { height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' },
  touchThumb: { position: 'absolute', width: 14, height: 14, borderRadius: 7, marginLeft: -7, backgroundColor: colors.accent },
  errorPanel: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.85)', padding: spacing.safeMargin },
  errorTitle: { color: colors.text, fontSize: type.title, fontWeight: '800', marginBottom: spacing.gap },
  errorBody: { color: colors.textMuted, fontSize: type.body, textAlign: 'center', marginBottom: spacing.gapLarge, maxWidth: px(800) },
});
