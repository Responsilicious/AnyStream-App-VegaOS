# Touch interface: phones, tablets and foldables

The Fire OS build (`apps/fireos`) also runs on Android phones and tablets (Google Play). There it shows a
touch interface instead of the TV one. Mockups: https://claude.ai/artifact/QoySgsN93xaRmMgWk63dHS
(Will asked for it 11 Dec 2026: phone and tablet first, portrait and landscape, foldables too).

## How the app decides

- `Platform.formFactor` is `'touch'` when the device is not in TV UI mode (`apps/fireos/src/platform/display.ts`,
  from react-native-tvos `Platform.isTV`). Vega and Fire TV stay `'tv'`.
- `App.tsx` keeps one navigation stack, server switching, sign-in and the player for both. When the library is
  showing on a touch device it renders `TouchApp` (`src/touch/`) instead of the TV screens.
- Screens that only have a TV layout (add server, sign-in, Quick Connect, Plex link, server manager, quick
  switcher, profile picker, "Also on" menu) and the player lock landscape and hide the system bars on touch
  devices (`DisplayControl`, backed by `WindowModule.kt`). The touch interface turns freely and keeps the bars.

## Layout by window size

Material window size classes by width (`touch/theme.ts`, `windowClassFor`), recomputed on rotation, folding
and split screen:

| Class | Width | Typical device | Navigation | Notes |
| --- | --- | --- | --- | --- |
| compact | < 600 | phone in portrait | bottom tabs | one column; Continue Watching card stacked |
| medium | 600–839 | small tablet or open foldable in portrait | side rail | Home preview beside its artwork |
| expanded | ≥ 840 | phone on its side, tablet, open foldable on its side | side rail | Movies and Series show the title in a pane beside the grid |

Tabs: Home, Movies, Series, Search, More (server, profile, manage servers, sign out). Genres are chips on Home.
Sizes are plain dp, not the TV's 1080p design pixels; touch targets are at least 44.

## Behaviour

- Tapping a Continue Playing card resumes; every other card opens its title page. Long press opens the card menu
  (Resume, Start again, Details, Mark watched, Remove from Continue Playing). Pull down on Home to refresh.
- A tab's screen stays mounted under pages opened from it, so Back returns to the same scroll position.
- Android Back: closes a sheet, then a page, then goes to Home, then leaves the app.
- Search uses the phone keyboard; the cross-server search, copies and "switch server first" sheet are the same as on TV.
- Edge to edge: content is padded with safe-area insets (react-native-safe-area-context in the Fire OS shell).

## Not done yet

- A portrait player (video on top, details underneath); the player is the TV one, full screen in landscape.
- Touch versions of sign-in, server settings and the server switcher (they show the TV screens in landscape).
- Audio, subtitle and version choice on the title page (the player's own menu has audio and subtitles).
- Not yet tried on a real phone, tablet or foldable.
