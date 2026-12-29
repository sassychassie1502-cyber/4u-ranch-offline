4U RANCH — OFFLINE PASTURE MANAGEMENT UPDATE

Before updating, sync all pending operations on the phone. Do not clear the
browser storage or uninstall the home-screen app while there are pending uploads.

1. In the existing Supabase project, run 4U_Ranch_Management_Setup.sql.
   This adds the pasture movement RPC, edit history, backup and duplicate
   replacement protection. It must follow the earlier offline/private-sales setup.
2. Extract this ZIP. In the existing GitHub Pages phone app repository,
   replace only the three corresponding files with website/app.js, website/core.js
   and website/sw.js. Keep these files at their existing location (do not add a
   new website subfolder unless that was their existing location).
   Do not change config.js, index.html, style.css, icons, or login credentials.
3. Commit the changes. Wait for GitHub Pages deployment; connect the phone to
   internet, open the installed app, sync, close all its tabs/windows, and reopen.
   If the old interface is still showing, wait and reopen/reload on the web.
   Do NOT clear browser data or reinstall while entries are pending.
4. On Home, tap Move pasture. Filter by owner, current pasture or tag. Check
   cattle (up to 250 per batch), enter the date and destination, and confirm.
   The selected moves are saved in the encrypted device storage together.
   Individual moves submit separately to the central database when connected.
   Keep the app open to allow sync; if a conflict is reported, review in the
   full website before discarding any changes. Export the pending queue first.
   The individual cattle details also include a Move pasture action.

Private sale rules are unchanged. This phone patch adds offline pasture
movement; all other new management tools are on the full website's
Ranch Management screen and require an internet connection.
