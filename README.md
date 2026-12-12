# AnyStream

A Netflix-style TV client for Jellyfin, Emby and Plex servers, built in React Native for Amazon Fire TV:
Vega OS sticks and Fire OS (Android) sticks. Version 0.1.0. See `CHANGELOG.md` for what changed.

## Layout

```
packages/core   shared app: providers, connections, library state, player logic, screens, components
apps/vega       Vega OS shell: Amazon media stack + hls.js, MMKV, netmgr, keplercrypto; overlay for a generated Vega project
apps/fireos     Fire OS (Android TV) shell: ExoPlayer, react-native-tvos (in progress)
apps/web        desktop browser shell: react-native-web, hls.js, keyboard and mouse (see apps/web/README.md)
```

The core never imports a native module. Each shell builds a `Platform` (player engine, video surface,
storage, network, random source, remote key events) and registers it with `setPlatform()` before
rendering `App`; see `packages/core/src/platform/index.ts`.

## Status (30 Oct 2026)

Version 0.1.0 is in Amazon Appstore Live App Testing as an armv7 package (latest: build 6, which
adds Movies and Series filters and sorting). The Developer Console targets all three Vega Fire TV
sticks from the armv7 package alone, so aarch64 and x86_64 packages are no longer uploaded
(x86_64 is for the Vega Virtual Device only). Everything below has been checked on a Fire TV
Stick 4K Select unless marked otherwise.

## What works

- **Jellyfin:** add a server by address or find it on the local network, sign in with Quick
  Connect (nothing to type on a remote) or username and password.
- **Emby** (new, 30 Oct; confirmed by Will on the Fire OS stick against Emby 4.10.2): add a
  server by address or find it on the local network, pick a user from the server's list (or type
  one), and sign in with username and password. Browsing, filters and playback reuse the
  Jellyfin code with Emby's own sign-in headers. Details in `docs/emby.md`.
- **Plex:** link an account with a code at plex.tv/link, pick a server, and switch Plex Home
  profiles.
- **Several servers:** saved servers of any kind, a server manager, and quick switching
  between them. Adding a server from inside the app never switches to it until you choose to.
- **Browsing:** Home rows with a featured preview, libraries, genres, search, and movie and series
  pages with seasons and episodes.
- **Filters and sorting on Movies and Series** (new, 30 Oct; installed and launched on the stick,
  not yet checked against real servers): a Filters & sort panel with genre (any of several),
  watch status and year, and sorts by title, date added, release or first-aired date, rating and
  (movies) runtime. Filtering, sorting and paging run on the server across the whole library;
  Plex offers only what the library advertises. Each page remembers its own choices per server,
  profile and library, and Back from a title page returns to the same card. Details in
  `docs/library-filters.md`.
- **Playback:** direct play where the stick can decode the file (including 4K HEVC), otherwise a
  server transcode delivered as HLS. Audio and subtitle choice from an in-player menu, resume
  position, progress reporting, and a clean stop that ends the server transcode.
- **Remote:** select toggles play and pause, left and right skip 10 s, back exits.
- 24 unit test suites (428 tests) covering auth, connections, providers (Emby included), playback
  decisions, the player engine and controller, and library filters and sorting.

## Known limitations

- **Credentials are kept in app-private storage (MMKV).** Vega gives apps no keystore, so
  Jellyfin and Plex tokens and the Plex signing key are stored in the app's private storage, not
  encrypted. Passwords are never stored.
- **MKV files are always transcoded by the server.** The stick's player can stall on some MKV
  files without reporting an error, so the app sends them to the server instead of direct play.
- **Plex links with the legacy account token.** Plex's newer JWT linking is written but switched
  off (`PLEX_JWT_SIGN_IN` in `src/config.ts`), because Plex Media Server 1.43.5 refused the tokens
  it produced.
- **Server discovery covers Jellyfin and Emby**, by scanning the local /24 network on port 8096.
  Vega apps can't use UDP, so the servers' own discovery is not possible. Plex servers come from
  the Plex account.
- **Emby Connect and Emby profile PINs are not built.** Emby doesn't document its TV code
  sign-in or how clients should apply profile PINs, so both stay off until they can be verified.
  Emby servers are added by address with a server username and password. Emby has no Quick
  Connect.
- Some Plex servers' local `plex.direct` HTTPS addresses use a certificate chain the stick doesn't
  trust. Remote or other addresses are used instead.
- **Filters:** series can't be filtered by "Not started" or "In progress" (neither server supports
  it server-side), and age rating and video quality filters aren't built yet. Where titles with no
  date, rating or runtime land in a sort follows each server's own behaviour and is unverified.
- `announceForAccessibility` does nothing on the stick (Vega's `AccessibilityManager` is missing).
- Vega-specific workarounds are listed under "Vega quirks" in `AGENTS.md`.

## Setup

1. Install the Vega SDK and CLI, then generate a project:
   `vega project generate -t helloWorld --name AnyStream` (pick your own package id).
2. From this folder run:
   `npm run apply -- <path-to-generated-project>` (copies `apps/vega/src` to the project's `src/` and
   installs `packages/core` as `node_modules/@anystream/core` there)
3. In the generated project: `npm install`, then install the Vega packages your template pins
   (`@amazon-devices/react-native-w3cmedia`, `@amazon-devices/react-native-mmkv`,
   `@amazon-devices/keplerscript-netmgr-lib`, `@amazon-devices/keplercrypto`). See
   `apps/vega/vega-project/package.json` for the versions used with React Native 0.83.
4. Merge `apps/vega/manifest.additions.toml` into `manifest.toml`.
5. Vendor Amazon's hls.js as described in `apps/vega/src/hlsjsplayer/README.md`.
6. `npm run build:app`, then run on the Vega Virtual Device or a device.

Babel and Metro configs come from the generated project; don't copy them from here.

### Fire OS (Android TV) build

`apps/fireos` is a react-native-tvos 0.83 project for Fire TV sticks running Fire OS 6 or 7 (Android
7.1 and 9; `minSdkVersion` 24). It is not an npm workspace: it keeps its own `node_modules` so React
Native resolves once, and Metro reaches `packages/core` through `metro.config.js`. Video plays through
ExoPlayer (react-native-video), which handles HLS itself, so no hls.js is needed. Package id
`com.anystream.anystream`, the same as the Vega app.

```sh
cd apps/fireos
npm install --legacy-peer-deps
npm run typecheck
npm run build:debug         # needs JDK 17 and the Android SDK (ANDROID_HOME); APK in android/app/build/outputs/apk/debug/
adb connect <stick-ip>:5555 && adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

Release builds for the Appstore are signed with AnyStream's own upload key, which is kept out of git.
Point the build at its `keystore.properties` (keys `storeFile`, `storePassword`, `keyAlias`,
`keyPassword`; a relative `storeFile` is read next to the properties file), either with
`ANYSTREAM_KEYSTORE_PROPERTIES=/path/to/keystore.properties` or by putting the file at
`apps/fireos/android/keystore.properties`. `npm run build:release` refuses to run without it, so a
debug-signed APK can't be uploaded by mistake. Every Appstore update must be signed with the same key:
back up the keystore and its password. The APK lands in `android/app/build/outputs/apk/release/`.

#### Android phones and tablets, Google Play

The same `apps/fireos` build runs on Android phones and tablets. On anything that is not a TV,
`MainActivity` locks the app to landscape, hides the status and navigation bars until swiped in and
draws under a camera cutout; `packages/core/src/layout.ts` fits the 16:9 design to the window's
height when it is wider than 16:9, so a 20:9 phone shows the whole TV layout with longer rows.
Taps work everywhere and the player has the touch gestures in `docs/player-skip.md`.

Google Play takes an app bundle, not an APK, and Play App Signing re-signs it for users. Sign the
upload with a Play upload key kept beside the Appstore one (its own `keystore.properties`), then:

```sh
cd apps/fireos/android
ANYSTREAM_KEYSTORE_PROPERTIES=/path/to/play/keystore.properties ./gradlew bundleRelease    # app/build/outputs/bundle/release/app-release.aab
ANYSTREAM_KEYSTORE_PROPERTIES=/path/to/play/keystore.properties ./gradlew assembleRelease  # an APK to sideload on a phone
```

`targetSdkVersion` is 36, which Play requires of new apps and updates from 31 Aug 2026. Play and the
Appstore count `versionCode` separately, but one shared number keeps builds simple: raise it for any
upload to either store.

Runs on a Fire TV Stick Lite (Fire OS 7.7, 30 Oct 2026): Jellyfin, Plex and Emby sign-in, switching and
playback checked there. See AGENTS.md "Fire OS" for what is still unverified.

`apps/vega/vega-project/` holds reference copies of the working Vega project's `manifest.toml`, `app.json`,
`package.json` and `index.js` (RN 0.83 template, package id `com.anystream.anystream`). Compare
against them rather than copying blindly; `manifest.toml`'s `build-number` must be unique per
uploaded VPKG.

### Web (desktop browser) build

`apps/web` runs the same app in Chrome, Edge, Firefox or Safari. `npm install --legacy-peer-deps` at the root,
then `npm run web` serves it at http://localhost:8080 with rebuilds, and `npm run build:web` writes a static
site to `apps/web/dist/` that any web server can host. See `apps/web/README.md` for controls, playback and
the CORS and mixed-content rules a browser applies to media servers.

## Amazon hls.js (not in this repo)

HLS playback uses Amazon's patched hls.js, which is Amazon proprietary and is deliberately left out
of git (see `.gitignore`). A fresh clone is missing these files:

- `apps/vega/src/hlsjsplayer/HlsJsPlayer.ts`, `.../hlsjsplayer/dist/`, `.../hlsjsplayer/polyfills/`
- `apps/vega/src/PlayerBase.ts`, `apps/vega/src/PlayerInterface.ts`

To get them, sign in to the Amazon Developer portal, open the Vega documentation page
**Media Player > HLS Player**, and download the hls.js patch package
(`hls-rel-v1.5.11-r<N>.tar.gz`, latest revision; this app was built against `r1.7`). Then follow
`apps/vega/src/hlsjsplayer/README.md` to build it and copy the files into place, including the small local
edits listed there. Until they are in place, type checking, tests that import the player, and
builds will fail. Never commit them.

## Develop here without the SDK

`npm install --legacy-peer-deps && npm run typecheck && npm test` works on any machine with Node,
once the Amazon hls.js files above are in place.

## Layout

- `src/providers`: the `MediaProvider` interface with Jellyfin and Plex implementations. Emby
  (`providers/emby`) reuses the Jellyfin provider with Emby's headers.
- `src/library`: Movies and Series filter and sort state, saved views, and the query transaction (`BrowseController`).
- `src/connections`: saved servers and accounts (`ConnectionStore`), and switching between them.
- `src/player`: `PlayerEngine` (surface, hls.js, URL mode), `PlaybackController` (progress, fallback), `usePlayback`.
- `src/screens`, `src/components`: the UI.
- `src/storage`: sessions, hidden items and device id (MMKV, with an in-memory fallback for tests).

## Licence

Proprietary, all rights reserved. No copying, distribution or derivative works without written permission. See `LICENSE`.
