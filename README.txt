4U RANCH — ALL CATTLE TREATMENTS / OFFLINE UPDATE

1. On each phone, open the offline app, connect to Wi-Fi and Sync now.
   Make sure it says Nothing waiting to upload before updating.
   Do not uninstall the app or clear browser data.

2. In Supabase SQL Editor, open a new query and run the contents of the
   separately supplied 4U_Ranch_Offline_All_Cattle_Treatments.sql file.
   This updates the sync function only and reports the cattle count.
   If it reports an error, stop and request help. Do not install old SQL.

3. In the Streamlit GitHub repository, replace
   4U_Ranch_Cattle_Records/app.py with the separate
   4U_Ranch_app_all_cattle_treatments.py file and commit.

4. Extract this ZIP. In the existing offline GitHub Pages repository,
   replace app.js, core.js and sw.js at the same location as index.html.
   They are inside website/ here. Do not change the existing config.js,
   HTML, CSS, icons or device storage. Commit the three replacement files.

5. When Pages finishes publishing, open the offline app on Wi-Fi,
   refresh, close and reopen it, and sync. This refreshes the offline
   shell while retaining the encrypted cattle and pending queue.
   Verify Treatments lists cows, heifers, bulls and recorded calves.
   Test using an actual treatment entry only. Review Sync and the website
   Treatment history to confirm the same record is present.

Treatments may be recorded on any active animal; calves must have a
recorded birth. Search the owner's tag, choose the animal type and select
the individual animal. Same-tag twins stay separate. Check the actual
products given and fill in the reason and date. The phone records the
entry locally before uploading. The website uses the same health history.

Quick Calving no longer includes treatment fields. Optional measured
weaning weight and actual weaning date are available. Leave 0 and blank
date for newborns. Quick Calving also links to Calf Crop for later weights.
The birth and related weight are queued in order; a real birth is saved
before the weight is uploaded. Existing history and sale privacy remain.

Local code and mock-data tests passed; actual deployed sync and SQL
installation have not been verified. Do not enter invented test records.
