# Chidambareshwara Swamy Temple — 29 November 2026 Update

## Fixed features

1. **Daily Devotional Song:** accepts `music.youtube.com/watch?v=...`, youtube.com/watch, youtu.be, Shorts and supported live/embed YouTube URLs, as well as existing direct MP3, Cloudinary and Google Drive audio URLs. The YouTube IFrame API drives end-of-video autoplay when allowed. A standard iframe is used when the API fails to load, and an Open on YouTube link provides a fallback for video restrictions.
2. **Invalid Audio records:** published records with a non-playable text value now show a clear link-required message instead of a broken audio control. This especially applies to the existing Sunday row AUD001, which contains text rather than a URL. We did **not** modify its row.
3. **Live TV:** only 3 channel previews are rendered on the homepage. The `See All N Channels` button opens a modal with all published channels, in a responsive grid. Closing the modal removes iframe players to avoid background playback.
4. **Telugu Calendar:** festival and public-holiday indicators, monthly count and a searchable-by-category agenda popup showing Festival/Holiday categories and month groupings. No external calendar library required.

## Connected Google Sheet changes

Existing spreadsheet: `1Xc5n4_wWrrdty70NRLbQy5Sc7YRvH2gLQWfMSsprSSg`.
- `Festivals` tab: added 49 new **Published** rows with distinct IDs `FEST-N27-001` through `FEST-N27-049`. Dates cover **November 2026 through December 2027**, all months present. The original blank Draft row (`FEST001`) is untouched.
- `Audio` tab: **not changed**. The existing Monday row with `music.youtube.com/watch?v=bcjl4m2GE8w` is supported by the new parser.
- `LiveTV` tab: **not changed**. All published channels still appear in the popup.

## Deploy only these files

**GitHub Pages** (repository root on `main`):
- `index.html`
- `public.js`
- `styles.css`

**Google Apps Script** (existing project):
- `Code.gs` (only needed to accept *new* YouTube Music URLs entered through the Admin portal; the public Monday playback fix is in `public.js`)

Deploy a new Apps Script web-app version if replacing Code.gs. The remaining files are preserved.

## Notes and limitations

- YouTube videos can refuse embedding due to publisher restrictions; site code cannot override this. Use the Open on YouTube fallback if blocked.
- Browsers limit autoplay, particularly with sound, so some transitions require user interaction. Video end detection requires the YouTube API; fallback embeds cannot reliably report completion.
- Dates are curated festival/holiday entries, **not** a computed local Panchang or an official government holiday notification. Regional observances and tithi calculations may differ. Committee should verify dates for Ichchapuram before advertising exact worship times.
- The Live TV cards show channel/video URLs, but cannot attest which broadcasts are truly live at any given moment.
- Syntax, HTML structural checks and ZIP integrity were checked locally; a live browser and Apps Script/YouTube integration test is still required.
