# AnyStream for Android (phones, foldables, tablets)

`apps/android` is the Android-only app: a stock React Native 0.83 shell around `packages/core`, drawing the
mobile interface in `packages/core/src/mobile/`. Fire TV and Vega keep the TV interface (`apps/fireos`,
`apps/vega`). Plan: https://claude.ai/artifact/FTxty4oTjNpVPPTHrRHAdx

## Decisions (Will, 31 Dec 2026)

- Stock React Native with the shared core, and Media3 (ExoPlayer, through react-native-video) for playback.
- Same Play listing: `com.anystream.anystream`, next version code 4.
- No offline downloads. Background audio and Material You colours are in (both settings, off by default).
- The player is always landscape on phones; on tablets and a foldable's inner screen it may stand upright.
- Test devices: Galaxy Z Fold 8 Ultra and S54.

## How it fits together

| Piece | Where |
| --- | --- |
| Shell, platform layer (video, storage, network, window, Cast) | `apps/android/src/platform/` |
| Window, posture, PiP state, keep-awake, decoder list | `apps/android/android/.../WindowModule.kt`, `MainActivity.kt` |
| Design system: theme tokens, components, icons | `packages/core/src/mobile/{theme,ui,Icon}.tsx` |
| Window classes, navigation style, two panes | `packages/core/src/mobile/{adaptive,layout}.ts` |
| App settings (theme, quality, skip length, background audio, PiP...) | `packages/core/src/mobile/settings.ts` |
| Screens | `MobileApp`, `MobileShell`, `MobileHome`, `MobileBrowse`, `MobileTitle`, `MobileSearch`, `MobileGrid`, `MobileSettings` |
| Player | `packages/core/src/mobile/MobilePlayer.tsx`, options for Media3 in `playerOptions.ts` |

`App.tsx` picks the mobile interface when the platform says `ui: 'mobile'`. Sign-in and server screens are
the touch versions from `src/touch/entry/`.

### Layout

Width classes: compact under 600 dp (bottom bar), medium 600–839 (navigation rail), expanded 840 and up (rail,
drawer from 1200, list and detail side by side). A foldable held like a book also gets two panes; in tabletop
posture the player puts the video above the hinge and the controls below.

### Player

Tap to show controls, double tap the sides to skip (length in Settings), swipe to seek, brightness (left) and
volume (right), pinch for fill. Lock, audio and subtitles, episodes, next episode, speed, aspect, sleep timer,
stats, Skip Intro / Recap / Credits, Up Next with autoplay and "Still watching?". Media notification and
lock-screen controls, picture in picture, optional background audio, Chromecast (default media receiver).

## Building

```
cd apps/android && npm install
cd android && ./gradlew assembleRelease -PanystreamPreview   # preview APK, debug-signed, com.anystream.anystream.preview
ANYSTREAM_KEYSTORE_PROPERTIES=<Play keystore.properties> ./gradlew bundleRelease   # Play upload (AAB)
```

The preview build installs beside the Play version ("AnyStream Preview") and can never be uploaded in its place.
