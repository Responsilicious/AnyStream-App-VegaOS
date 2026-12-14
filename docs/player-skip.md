# Player: touch gestures, Skip Intro, Skip Recap, Skip Credits and Up Next

Added 9 Dec 2026. Logic lives in `packages/core/src/player/skip.ts` (pure, unit-tested in `__tests__/skip-and-seek.test.ts`); drawing and keys in `screens/PlayerScreen.tsx`.

## Markers

`MediaProvider.getSegments(id)` returns `{ kind: 'intro' | 'recap' | 'credits', startMs, endMs }`, sorted. Any failure means no markers, never an error.

| Server | Where the markers come from |
|---|---|
| Jellyfin 10.10+ | `GET /MediaSegments/{itemId}`: `Intro`, `Recap`, `Outro` (credits). Preview, Commercial and Unknown are ignored. Filled by the Intro Skipper plugin or any other segment provider. |
| Older Jellyfin with Intro Skipper | Fallback when `/MediaSegments` fails or is empty: `GET /Episode/{id}/IntroSkipperSegments` (`Introduction`, `Recap`, `Credits`, seconds, `Valid`). |
| Emby | Chapters with `MarkerType` `IntroStart`, `IntroEnd`, `CreditsStart` (credits run to the end). |
| Plex | `GET /library/metadata/{id}?includeMarkers=1`: `intro` and `credits` markers (Plex Pass analysis). Plex has no recap marker. |

## What shows when

- **Skip Recap** and **Skip Intro** are separate buttons, shown for the whole segment (hidden in its last 1.5 s). Pressing jumps to the segment's end.
- **Closing credits** (a credits marker that ends within `FINAL_CREDITS_SLACK_MS` of the end) of an episode with a next episode show one **Up Next** card: the next episode, **Play now** with a `UP_NEXT_COUNTDOWN_MS` (10 s) countdown, and **Watch credits**. The countdown holds while paused. At zero, or at the end of the file, the next episode plays in place of this one (Back still returns to where playback started).
- Without a next episode (a film, a series finale), closing credits show **Skip Credits**, which jumps to the end; the player then closes.
- Credits in the middle of a file are a plain Skip Credits.
- An episode with no credits marker shows Up Next `UP_NEXT_FALLBACK_MS` (45 s; 20 s until 10 Dec 2026, which Will found too far into the credits) before the end.
- The next episode is the one after this in the series' episode list; specials (season 0) are skipped unless a special is playing.

## Remote

- Select presses the Skip button while one shows (it is drawn focused); Play/Pause still pauses.
- On the Up Next card, Left/Right pick Play now or Watch credits, Select presses, Back means Watch credits.
- Left/Right (and the skip keys) seek in `SEEK_STEP_MS` steps as before; a badge in the middle adds the presses up ("+30s") until the seek commits.

## Touch (phones, tablets, touch web)

- A sideways drag on the picture seeks in 10 s steps: every `SWIPE_STEP_DESIGN_PX` (96 design pixels, 5% of the width) is one step, so a full-width swipe covers 200 s. A badge shows the jump and the target time, and the bar moves with it. The seek happens once, on release.
- **Brightness and volume** (added 10 Dec 2026), laid out as VLC, MX Player and Files by Google do it: a vertical drag on the **left half** sets brightness, on the **right half** volume. Up raises. A drag over three quarters of the screen height covers 0 to 100%. A bar with the percentage shows on that side while dragging and for 0.8 s after. Logic in `player/gestures.ts`.
  - The direction is decided once per drag, when the finger has moved 12 points: mostly sideways is a seek, mostly vertical is brightness or volume. It then holds until the finger lifts, so a seek never turns into a volume change half-way.
  - Vertical drags that start in the top or bottom 6% of the screen are left to the system (notification shade, home gesture).
  - Volume is the player's own volume (`element.volume`; `<Video volume>` on Fire OS), not the device's media volume, so the system volume slider does not move. Brightness is a dark veil over the picture (down to 85% dark), so it needs no permission or native code and works on any platform, but it can only dim, never go brighter than the screen already is. Both last for the app session, so the next episode keeps them. A native window-brightness module would be the follow-up if dimming alone is not enough.
- A tap plays or pauses and shows the controls (12 Dec 2026; on the TV remote nothing changes). A quick double tap on the left or right third skips 10 s instead (docs/touch-ui.md).
- The Skip and Up Next buttons are tappable.

## Not verified yet

Written and unit-tested without a real server or device. To check on hardware: marker answers from Will's Jellyfin (Intro Skipper installed?) and Plex, the Up Next hand-over on Vega (a new player for each episode), and swipe on a Fire tablet.
