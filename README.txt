4U RANCH — SEPARATE HISTORICAL TAG IDENTITIES (phone update)

Install in order:
1. Update the Streamlit GitHub repository with
   4U_Ranch_app_reused_tag_history.py renamed to app.py at its usual path.
   Keep the current backup and requirements/secrets. No new SQL is required.
2. Extract this ZIP. Replace website/app.js, website/core.js and website/sw.js
   at the root of your existing 4u-ranch-offline GitHub Pages repository.
   Keep index.html, config.js, styles, icons and encrypted phone storage.
3. After GitHub Pages finishes, open the phone app on Wi-Fi, close/reopen all
   app windows, and tap Sync now. Do not uninstall or clear storage.

On the website, Import previous calving years recognizes an optional
Historical Identity field:
  Match = use the normal animal ID, with cow-year conflict checks.
  Separate = the original ear tag belongs to a separate historical animal.
  Confirmed match = use only after verifying that a differing cow-year
  entry is a correction for the same physical cow.
Separate requires an explicit Owner, confirmed Tag Color, original ID,
selected historical year, and Historical Only. It does not update, move,
delete or replace an active animal. For Dustin, W and B tags are accepted
alongside Y in this historical workflow. The old animal is stored using a
reserved deterministic internal HIST-year-color-ID, with its actual ear tag
in its annual snapshot. An existing snapshot for the same ordinary tag and
same year is held for review instead of double counted. Repeated imports
reuse the same internal key. A separate identity is season-specific; records
for different seasons are not automatically merged.

On the phone, Find cattle > Herd status > Historical Only or All records
displays the original ear tag/color plus archive year. Open a record to see
Annual history, including due dates and open/bred changes. Current active
row keys and sync operations are unchanged. The archive is read-only on the
phone; import on the website. This version does not reassign active tags,
change existing sale status, or automatically move sold animals out of their
existing storage IDs to make a new active tag available. No new active
white/blue Dustin animals are created by the historical imports. Those
additional live-roster workflows must be reviewed separately before use.

Local checks covered separate white/blue/yellow identities, existing history,
reimport without duplicates, active count, exact offline sync targets,
history crop display, and the previous 768-record import. Live installation
and sync must still be verified.
