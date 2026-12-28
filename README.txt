4U Ranch - Offline sales privacy update
=======================================

1. Run 4U_Ranch_Private_Sales_Setup.sql in the existing Supabase project.
2. In the existing 4u-ranch-offline GitHub Pages repository, replace only
   app.js, core.js and sw.js with the three files in website/.
   KEEP the existing config.js, HTML, icons and all other files.
3. Each phone should open the updated website while connected, sign in/unlock,
   and sync. Do not clear browser storage while there are pending uploads.
   Confirm the new version loads and sync completes. Keep the app open if
   the service worker is waiting to update; close/reopen after a successful
   sync. Review blocked pending sales rather than discarding them.
4. The online list and commit APIs now redact other owners' sale dates,
   prices, buyers and sale notes. Sold status stays visible. The updated
   phone code also masks previously saved rows on unlock and only permits
   recording sales of the signed-in owner's cattle.
5. Offline administrator permission is separate from the website admin login.
   SQL enables no new admin automatically. Use the membership listing at the
   end of the SQL script to check usernames. Only explicitly approved offline
   administrator accounts should receive sales_admin=true.

Previously downloaded data cannot be remotely erased from a disconnected device,
old copies, screenshots or exported files. After the privacy update all users
should sync online. Do not put private sale details in shared animal comments.
