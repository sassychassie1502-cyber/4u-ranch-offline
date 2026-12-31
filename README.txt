4U RANCH — QUICK EDIT

1. Sync all phones. Update the Streamlit GitHub repository with the
   separate 4U_Ranch_app_quick_edit.py renamed to app.py.
2. Extract this ZIP. Replace app.js, core.js and sw.js from website/
   at the root of the existing offline GitHub Pages repository.
   Keep config.js, HTML, styles, icons and encrypted phone storage.
3. Once published, open the phone app on Wi-Fi, sync, close and reopen.
   Do not uninstall or clear storage when uploads are pending.

Website: Quick Edit tab > filter by owner, pasture or comma-separated
tags. Spreadsheet rows allows up to 50 rows per page and multiple columns.
Bulk change allows up to 250 selected animals and multiple fields. Choose
only the fields to change. Blank deliberately clears a selected field.
Preview first, then save. The website creates a database backup before
writing the reviewed batch. If another person changes a record, review it
again; no stale version is overwritten.

Offline app: Home > Quick Edit > choose owner/pasture/tag filter, field,
and Rows or Bulk. Load matching cattle. Row editing shows one selected
field for each animal (up to 50). Bulk sets one field for up to 250
selected cattle. Preview first, confirm, and save to the encrypted queue.
Existing version-checked sync uploads edits individually; a conflict
holds the remaining queue for review. No direct database backup from the
phone; normal database backups and edit history continue after sync.
Unsaved form changes are not queued.

Quick Edit only corrects current active records. Use Move pasture to log
actual movement history, Pregnancy checks for actual pregnancy checks,
and Quick Calving for actual births. Identity, saved birth linkage,
sale prices/status and historical data are protected. Cow-year letters
and asterisks are kept. A new dam reference must identify exactly one
different adult female and not create a circular relationship.
The update requires no new SQL. Live installation and sync must be checked.
