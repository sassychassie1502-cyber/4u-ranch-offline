4U RANCH — RECORD TREATMENT BUTTON FIX

This phone update adds a Record Treatment shortcut on Home. Tap it, choose an
active calf (search by calf tag, dam tag or owner), and record treatment and
reason. The existing treatment button inside calf details is retained.
If no active calves appear, sync or record the calf's birth first.
Quick Calving still supports recording treatment alongside a new birth.

INSTALLATION
1. Extract this ZIP.
2. Replace app.js, core.js, and sw.js with the files in the website folder
   in your existing 4u-ranch-offline GitHub Pages repository. Commit them.
   Do not replace config.js or clear phone storage.
3. Wait for GitHub Pages to finish, then reopen the phone app on Wi-Fi.
   Tap Sync now, close all app tabs/windows, and open the app again.
   The Home screen should now show Record Treatment.
4. Select an existing calf and record only an actual treatment. After saving,
   check Sync and the ranch website treatment history.

No new SQL or website Python update is needed if the prior calf treatment
update was installed. No existing cattle, health history, pending encrypted
records or private sales permissions are changed by this update.
