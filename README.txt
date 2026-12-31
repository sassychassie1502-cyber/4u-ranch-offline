4U RANCH — QUICK CALVING: SAME TAG AS DAM

1. Sync phones before updating. Replace the existing Streamlit app.py
   with the separately provided 4U_Ranch_app_same_calf_tag.py.
2. Extract this ZIP. Replace the three files in website/ at the root of
   the existing offline app GitHub Pages repository (app.js, core.js, sw.js).
   Keep the current config.js, HTML, icons, styles and phone storage.
3. After publishing, open the phone app on Wi-Fi, sync, close and reopen.
   Do not uninstall or clear offline storage.

Quick Calving defaults to the dam's number and owner/color. Choose calf 1
for the first calf of the dam in a birth year, calf 2 only for an actual
second calf, etc. For multiples use the correct calf number on each entry.
If a calf is given a different tag, enter its own unique ID instead.
An individual calf keeps its own internal ID (CALF-year-tag-damID-number).
The website and phone use the same deterministic ID to prevent collisions.
The current cow is not replaced. The calf's own treatments, birth, sale,
weaning and replacement outcomes still use its separate record.
A calf tagged the same as its dam appears with a calf/year suffix to
distinguish it from the cow and twins. Raw data/backup exports retain
internal IDs. The yearly calf crop still uses the dam's number.
When promoting a same-tag replacement heifer in Ranch Management, assign
a new unique permanent tag. Sync phones before changing a permanent tag.
The original birth event and cow link are retained. Existing animals and
previous entries are not changed by installing the update.
No SQL migration is needed. Live devices and sync still need verification.
