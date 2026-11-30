# Temple UI Fix — 29 November 2026

## Upload to GitHub Pages (main branch root)
- `index.html` — replace
- `public.js` — replace
- `styles.css` — replace

## No Google Sheets or Apps Script changes required
This release changes only public page rendering and presentation. Keep your existing connected Apps Script deployment, `Code.gs`, `Portal.html`, spreadsheets, Drive folders, records and other files unchanged.

## Restored layout
The dashboard sections remain: About the Temple, Sevas, Priests, Pooja Timings, Temple Gallery, Temple Video, Donations, Temple History, Visit & Contact. A problem with Calendar, Audio, or Live TV no longer blocks the dashboard from rendering.

## Compact controls
Both Calendar and Today’s Devotional Song have native expand/collapse controls. They start collapsed to reduce page height. Song selection, weekday playback and the playlist are available when expanded. The Live TV preview and all-channels modal are retained.

## Copy removed
- Unnecessary "Devotional music" badge
- Embedded playback instructions and extra YouTube link
- Live TV instructional description
- The small calendar explanatory footer and audio instructions

## Verification
JavaScript syntax checked. Structural HTML and ZIP content checked. Actual connected-service behavior requires deployment smoke testing; do not replace Apps Script or overwrite records for this update.
