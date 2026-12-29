4U RANCH — OFFLINE YEARLY CALF CROP UPDATE

Install in this order:
1. Run 4U_Ranch_Offline_Calf_Crop_Setup.sql in Supabase SQL Editor.
   It preserves the installed calf treatment, pasture, and private sales
   commit functions. It does NOT change existing cattle during installation.
2. Extract this ZIP. Upload website/app.js, website/core.js, website/sw.js
   to the existing 4u-ranch-offline GitHub Pages repository, replacing the
   prior files. Keep index.html, config.js, styles, icons and existing data.
3. Wait for Pages. On Wi-Fi, open the phone app; close and reopen all app
   windows, then Sync now. Do not uninstall or clear storage.

On Home, tap Calf Crop. Choose a recorded birth year (or All years), owner,
and a calf by mother's tag or individual calf ID. The report counts heifers
and bulls; separate twins remain separate. Historical dam-only entries are
included when a year and sex were recorded. Unknown sex is excluded, matching
the website. Undated or ambiguous entries remain visible when sex is recorded
but cannot be edited on the phone until their birth identity is reviewed.
A legacy dam birth with a confirmed year can be edited directly without
creating a new animal.

Open an entry to see birth details and, if a separate calf exists, treatment
history. Active calves have a Record Treatment shortcut. The original
Record Treatment list also has a birth-year dropdown.

Save weaning weight, actual weaning date, and calf outcome offline. The
saved change updates the existing calf_crop_records entry for its exact
birth/season on sync. Zero weight means not weighed. Marking Sold here
records the crop outcome only. To sell an individually registered animal
and record private sale information, use Record Sale. No mother is sold
by changing a calf crop outcome. Only its owner/admin can change Sold.
Keep as replacement heifer marks a candidate for the next year; promotion
into the breeding herd remains in the website's Replacement Heifers screen.

No new Streamlit file is needed: the existing Yearly Calf Crop report uses
these same saved fields. Local tests checked old and new year edits, twins,
pending births/treatments, sales privacy and report parity on sample data.
The SQL migration and online sync still need verification in the live project.
