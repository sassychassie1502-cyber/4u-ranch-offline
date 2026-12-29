4U RANCH — NOTEBOOK AND PASTURE REPORT PHONE UPDATE

1. FIRST sync pending cattle changes. Do not clear browser data or uninstall the
   app while changes or notebook drafts are saved.
2. Extract this ZIP. In the existing phone GitHub Pages repository, replace only
   app.js, core.js and sw.js in their CURRENT directory with the corresponding
   three files from website/. Keep config.js, index.html, styles and icons.
3. Commit changes, wait for Pages, connect the phone to Wi-Fi, sync, close all app
   windows/tabs and reopen.
4. Home > Pasture cattle report: choose a pasture / owner, see grouped counts
   and individual tags, or download CSV. The report uses downloaded records
   plus local pending movements, marked as such. Sync for latest data.
5. Home > Scan notebook: choose one owner or Mixed owners, choose up to five
   photos, and tap Save notebook draft on phone. Photos stay in encrypted
   device storage. When online, use Read saved photos online (optional service
   setup below). Alternatively type or paste a list of tags, one per line.
   For mixed owners use G | 107 or DUSTIN | 48. Review the exact matches.
   Correct any unreadable, missing, inactive or ambiguous rows. Then confirm
   movement date and destination; Save reviewed movements queues only exact
   distinct active matches. Existing move version checks still apply. Drafts
   stay on the phone until you explicitly clear them.

OPTIONAL automatic online photo reading:
- Run 4U_Ranch_Notebook_Setup.sql in the existing Supabase SQL Editor.
- Create a Supabase Edge Function named ranch-notebook-scan, paste the content
  of 4U_Ranch_Notebook_Edge_Function.ts into its index.ts, and deploy. Keep
  user JWT verification enabled. The function checks enabled ranch
  membership through the SQL RPC, and allows up to 30 photo requests per
  user per Central-time day. It never writes cattle records.
- Add OPENAI_API_KEY in Supabase Edge Function secrets. Use an API key from
  the OpenAI developer platform with available API credits/billing. NEVER
  put it in GitHub, config.js, phone storage or chat. Add the same key to
  Streamlit Secrets as OPENAI_API_KEY if you also want website scanning.
  Photo recognition is billed separately from ChatGPT. Only chosen notebook
  photos are sent to the OpenAI vision API when you tap the online button.
  If the online service is unavailable, enter or paste tags manually. The
  picture draft is preserved offline until you decide to process it online.
- Website/phone pasture reports and manual tag matching require no AI API key.

The model can misread even clear handwriting; always compare to the paper.
The live Supabase function and photo API need testing after deployment.
