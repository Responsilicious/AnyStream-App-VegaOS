# Changelog

What changed in AnyStream, newest first. Dates are when the work landed on a branch; "Unreleased" is not yet in a store build.

## Unreleased

### Added

- **Android phones and tablets** (11 Dec 2026), for Google Play. The Fire OS build now also suits phones and tablets: landscape only, full screen with the system bars hidden until swiped in, and the TV layout fitted to the screen's height on screens wider than 16:9. Fire OS `versionCode` is now 3. See README "Android phones and tablets, Google Play".
- **Skip Intro, Skip Recap, Skip Credits / Up Next and swipe to seek** (9 Dec 2026). The player reads intro, recap and credits markers from the server (Jellyfin media segments or the Intro Skipper plugin, Emby chapter markers, Plex markers) and offers Skip Intro and Skip Recap as separate buttons. An episode's closing credits show one Up Next card with the next episode, Play now and a 10 second countdown; a film's credits show Skip Credits. On touch screens a sideways swipe seeks in 10 second steps with a live preview, and vertical swipes set brightness (left half) and volume (right half); remote skips show the total ("+30s"). See `docs/player-skip.md`. Not yet tried on a stick or against a real server.
- **Jellyfin collections** (3 Nov 2026). A Collections entry after Genres (Jellyfin servers only), a Collections row at the bottom of Home with View all, a Collections page with its own search and sort, and a page for each collection with its overview, artwork and members. Members open by their own kind (movie, series, the exact episode or season, or a nested collection); nothing plays from a collection and nothing on the server changes. Collection order is the server's own; other orders are applied by the server across the whole collection and remembered per collection. See `docs/collections.md`. Checked against the Jellyfin server source; not yet tried on a stick or against a real server.
- **Web version** (`apps/web`, 16 Nov 2026). The whole app runs in a desktop browser through react-native-web: same screens, providers and player logic as the TV builds. Video plays in a `<video>` element, HLS through hls.js (Safari's own HLS player where there is no Media Source Extensions); the codec lists come from the browser, so MP4 plays directly and everything else is remuxed or transcoded to HLS in fragmented MP4. The keyboard is the remote (arrows move focus, Enter selects, Escape or Backspace goes back, Space plays and pauses, M opens audio and subtitles) and the on-screen keyboards accept typing. The mouse clicks anything; in the player a click pauses, a right click opens audio and subtitles, and a double click goes full screen. The browser's Back button goes back inside the app. Checked in headless Chromium against a mock Jellyfin (sign-in, home, search, HLS and direct play); not yet tried against a real Jellyfin, Emby or Plex server.

- **Scan for new files** (30 Oct 2026). Settings → Servers offers "Scan for new files" on a server when the signed-in user may scan it: a Jellyfin or Emby administrator, or the owner of a Plex server. It asks the server to scan every library or one library for added and changed files, keeping the metadata and images it already has. The app only checks rights by asking the server (`/Users/<id>` policy on Jellyfin and Emby, `/:/prefs` on Plex) and says plainly if the server refuses. Not yet tried on a stick or against a real server.
- **Search across servers** (30 Oct 2026). Search asks every connected Jellyfin, Emby and Plex server at once and shows one card per title, with the server it is on or “On 3 servers”. Results appear as each server answers; a server that fails keeps the others' results up and gets its own Retry. A copy on another server asks “Switch to <server>?” before anything changes, then opens the title there. Back from a title returns to the same search and card. Title pages offer “Also on <server>” when another server has the same title (matched by TMDB, IMDb or TVDB id). See `docs/cross-server-search.md`. Not yet tried on a stick.
- **Emby servers** (30 Oct 2026). Add a server by address or find it on the local network, pick a user from the server's own list or type one, and sign in with username and password. Browsing, library filters and sorting, playback, progress and Sign in again all work through the provider layer, reusing the Jellyfin code with Emby's own headers (`X-Emby-Authorization`, `X-Emby-Token`). Addresses are tried as typed and then under `/emby`. Checked by Will on the Fire OS stick against Emby 4.10.2. See `docs/emby.md`.
- "Could not reach this server" screen for Emby, with Try again, Edit address and Choose another provider.
- If an address on the Jellyfin screen turns out to be an Emby server (or the other way round), the app says so and offers to connect it as the right kind instead.
- **Fire OS app** (`apps/fireos`, 30 Oct 2026): a react-native-tvos 0.83 shell for Fire TV sticks on Fire OS 6 and 7, playing through ExoPlayer. Shared code moved to `packages/core`; the Vega shell is `apps/vega`.
- Player: the progress bar shows where a skip will land straight away, and quick repeated skips are sent to the player as one seek.

### Changed

- Movies, Series and genre reels on Jellyfin and Emby now ask the server not to group titles into collections, so every movie and show keeps its own card even when "Group movies into collections" is on (3 Nov 2026).
- **Fire OS app icon and TV banner** (3 Nov 2026). The launcher icons (square and round) and the Fire TV banner were still React Native's stock Android robot and template grid; Amazon rejected the first submission because the icon resembles Google's content. They now use the AnyStream icon and logo from `docs/design/`. The banner moved to `drawable-xhdpi` at 320 × 180. Fire OS `versionCode` is now 2.
- **Fire OS release signing** (1 Nov 2026). Release APKs are signed with AnyStream's own upload key instead of React Native's shared debug key. The key stays outside the repo; the build reads it through `keystore.properties` and refuses to build a release without it. The first Fire OS upload (version code 1) was debug-signed and should be replaced before it is submitted.
- **MKV and 4K playback** (30 Oct 2026). MKV direct plays again where the player can read it: always on Fire OS (ExoPlayer, including HEVC and Dolby audio), and H.264 MKVs over https on Vega. Anything else streams as a remux that keeps the original video: the app now asks for fragmented MP4 segments with HEVC allowed, so a 4K HEVC film stays 4K HEVC instead of being re-encoded to 1080p H.264, and only audio the TV cannot take is converted. Choosing another audio track keeps the video too. Fixes along the way: Vega's start-up codec probe wrongly reported that the stick plays no AAC or Dolby audio, which transcoded every MKV; Jellyfin burned in a title's default subtitle when none was chosen; Vega's file player refuses http:// links, so such servers now go straight to the remux instead of waiting 15 seconds; Plex no longer asks for 1080p on a 4K TV. Checked on both sticks by Will: Fire OS MKV direct play, Vega HEVC 10-bit remux, subtitles off.
- Adding a single server from inside the app ends on "<Provider> server added", which names the server still in use and offers Switch to <server> or Keep current server (all providers).
- Network search lists only servers of the kind being added.

### Not built yet

- Emby Connect sign-in and Emby profile PINs: Emby doesn't document how TV apps should do either, so they stay off until verified.

## 0.1.0 (Live App Testing, Vega)

- Jellyfin sign-in with Quick Connect or username and password; Plex account linking at plex.tv/link with Plex Home profiles.
- Several saved servers with a server manager and quick switcher.
- Home rows, libraries, genres, search, movie and series pages.
- Movies and Series filters and sorting (build 6).
- Direct play where the stick can decode the file, HLS transcode otherwise, with audio and subtitle choice, resume and progress reporting.
