"use strict";
const R=window.Ranch,$=id=>document.getElementById(id),root=$("root"),nav=$("nav");
const cfg=window.RANCH_CONFIG||{},BASE=String(cfg.url||"");
let api=null,state=null,vault=null,busy=false,writing=false,syncError="",connection="unknown",route="home",selection=null,lastRoute="lookup",timer=0;
const text=v=>String(v??""),esc=v=>text(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const attr=esc,cap=s=>text(s).replace(/(^|\s)\S/g,x=>x.toUpperCase());
const tagColors={W:"#fff",G:"#2e8b57",Y:"#ffdf45",O:"#d97816",R:"#d14843",B:"#2465bb",TEAL:"#16877f",P:"#8652bb"};
const fieldsLabels={animal_type:"Animal type",breeding_status:"Breeding status",days_bred:"Days bred / notes",estimated_due_date:"Due date (YYYY-MM-DD or LATE)",actual_calving_date:"Actual calving date (YYYY-MM-DD)",cow_color:"Cow color",cow_year:"Cow year",calving_ease:"Calving ease",dam:"Dam",calf_sex:"Calf sex",calf_color:"Calf color",comments:"Comments",pasture:"Pasture",bull_from:"Purchased from",bull_purchase_date:"Purchase date (YYYY-MM-DD)",bull_purchase_price:"Purchase price ($)"};
const typeNames={create:"Add animal",edit:"Edit animal",birth:"Quick calving",sale:"Record sale",death:"Death loss",bull_turnout:"Bull turnout",pasture_move:"Pasture movement",calf_treatment:"Calf treatment",calf_crop:"Calf crop details"};
function toast(s){$("toast").textContent=s;$("toast").classList.add("show");clearTimeout(timer);timer=setTimeout(()=>$("toast").classList.remove("show"),4500)}
function setConnection(){const ready=$("offline_ready");if(ready)ready.textContent=navigator.serviceWorker?.controller?"Offline app shell ready":"Keep internet connected until offline installation is ready.";const el=$("connection");const offline=!navigator.onLine||connection==="offline";el.textContent=offline?"Offline":connection==="online"?"Online":"Not verified";el.className="pill "+(offline?"offline":connection==="online"?"online":"");const p=$("pending_status");if(p)p.textContent=state?state.queue.length+" pending":"";const e=$("sync_status");if(e)e.textContent=busy?"Syncing…":syncError||((state?.lastSync)?"Last sync "+new Date(state.lastSync).toLocaleString():"Not synced yet")}
function canSell(owner){return R.maySeeSales(owner,state?.username,state?.saleAdmin===true)}
function rows(){return R.privateSalesRows(R.project(state?.rows||[],state?.queue||[]),state?.username,state?.saleAdmin===true)}
function rowByKey(k){return rows().find(r=>R.rowKey(r)===k)}
function navigate(view,sel=null){if(route==="notebook"&&busy){toast("Wait for the notebook operation to finish.");return}if(view==="quick_edit"){if(route!=="quick_review")quickLoaded=null;quickReview=null}route=view;selection=sel;render();window.scrollTo(0,0)}
function options(values,value,blank="Not entered"){const v=text(value);let arr=[...values];if(v&&!arr.includes(v))arr.push(v);return arr.map(x=>'<option value="'+attr(x)+'"'+(x===v?" selected":"")+'>'+esc(x||blank)+'</option>').join("")}
function select(name,label,values,value="",extra=""){return '<div><label for="'+attr(name)+'">'+esc(label)+'</label><select id="'+attr(name)+'" name="'+attr(name)+'" '+extra+'>'+options(values,value)+'</select></div>'}
function input(name,label,value="",extra=""){return '<div><label for="'+attr(name)+'">'+esc(label)+'</label><input id="'+attr(name)+'" name="'+attr(name)+'" value="'+attr(value)+'" '+extra+'></div>'}
function area(name,label,value=""){return '<div><label for="'+attr(name)+'">'+esc(label)+'</label><textarea id="'+attr(name)+'" name="'+attr(name)+'" maxlength="4000">'+esc(value)+'</textarea></div>'}
function pasture(name,label,value=""){return input(name,label,value,'list="pastures" maxlength="200"')}
const RANCH_PASTURES=["4H","ACROSS THE ROAD","BB","CALVING PASTURE","CC","CHADWICK","CHRISTENSEN","FM","FY","LEINGANG","MOFFIT","RANKINS","SS","WALLYS","WINDMILL"];
function knownPastures(values){return [...new Set([...RANCH_PASTURES,...values.filter(Boolean)])].sort((a,b)=>a.localeCompare(b));}
function pastureList(){return '<datalist id="pastures">'+knownPastures(rows().map(r=>r.record.pasture)).map(x=>'<option value="'+attr(x)+'"></option>').join("")+'</datalist>'}
function button(action,label,cls="",data=""){return '<button type="button" data-action="'+attr(action)+'" class="'+attr(cls)+'" '+data+'>'+esc(label)+'</button>'}
function back(view){return button("go","‹ Back","secondary back",'data-view="'+attr(view)+'"')}
function goButton(view,label,description=""){return '<button type="button" class="action" data-action="go" data-view="'+attr(view)+'">'+esc(label)+(description?'<small>'+esc(description)+'</small>':"")+'</button>'}
function pill(r){let t=R.tag(r);return '<span class="tag '+attr(t)+'" style="background:'+attr(tagColors[t]||"#64766b")+'">'+esc(t||"—")+'</span>'}
function summary(r){const info=R.archiveInfo(r);return '<div class="row" style="justify-content:flex-start">'+pill(r)+'<div><h1>'+esc(R.displayLabel(r))+'</h1><p style="margin:0">'+esc(cap(r.owner))+' · '+esc(info?info.year+" historical record":(r.record.animal_type||"Unknown type"))+'</p></div></div>'}
function animalButton(r,mode="detail"){const info=R.archiveInfo(r);return '<button type="button" class="animal" data-action="animal" data-mode="'+attr(mode)+'" data-key="'+attr(R.rowKey(r))+'">'+pill(r)+'<span>'+esc(R.displayLabel(r))+' · '+esc(cap(r.owner))+'<small>'+esc([r.record.pasture,r.record.animal_type,info?info.year+" separate archive":R.status(r),...(mode==="treatment"&&r.record.dam?["Dam: "+r.record.dam]:[])].filter(Boolean).join(" · "))+'</small></span><span class="right">'+(r.pending?"Pending":esc(r.record.breeding_status||""))+' ›</span></button>'}
function authError(e){return esc(e?.message||"Unable to complete the action.")}
function renderAuth(){
 nav.hidden=true;
 if(!api){root.innerHTML='<section class="panel auth"><h1>Connect 4U Ranch</h1><p>Enter the ranch project’s <strong>publishable key</strong> to connect this phone. Never use a secret or service-role key.</p><form data-form="configure" class="stack">'+input("key","Supabase publishable key",'','required autocomplete="off" spellcheck="false"')+'<button class="full" type="submit">Connect</button></form><p class="small">Your administrator can configure this once for all phones.</p></section>';return}
 root.innerHTML='<section class="panel auth"><div class="eyebrow">Private ranch access</div><h1>Sign in</h1><p>First sign in with internet access to download your cattle. After that, the same email and password unlock the encrypted records on this device offline.</p><form class="stack" data-form="login">'+input("email","Email address","","type=email required autocomplete=username")+input("password","Password","","type=password required autocomplete=current-password")+'<button class="full" type="submit">Sign in / unlock</button></form><p class="small">Use your offline ranch account. Your existing website login is unchanged.</p><div id="auth_error"></div></section>'
}
function navDraw(){nav.hidden=false;nav.className="bottomnav";nav.innerHTML=[["home","⌂","Home"],["lookup","⌕","Cattle"],["birthlist","+","Calving"],["bulls","♉","Bulls"],["queue","↻","Sync "+state.queue.length]].map(([v,i,t])=>'<button data-action="go" data-view="'+v+'" class="'+(route===v?"active":"")+'"><span class="navicon" aria-hidden="true">'+i+'</span>'+esc(t)+'</button>').join("")}
function home(){let all=rows(),active=all.filter(r=>R.status(r)==="Active");return '<section class="panel welcome"><div class="eyebrow">4U Ranch · Field records</div><h1>Welcome, '+esc(cap(state.username))+'</h1><div class="grid metrics"><div class="metric"><strong>'+active.length+'</strong>Active cattle</div><div class="metric"><strong>'+active.filter(r=>r.record.breeding_status==="Bred").length+'</strong>Bred</div><div class="metric"><strong>'+active.filter(r=>r.record.animal_type==="Bull").length+'</strong>Active bulls</div><div class="metric"><strong id="pending_status">'+state.queue.length+' pending</strong>Uploads</div></div><p id="sync_status" class="small"></p>'+button("sync","Sync now","full secondary")+'</section><div class="actions">'+goButton("lookup","Find / edit cattle","Search tags and pasture")+goButton("quick_edit","Quick Edit","Edit individual rows or selected groups")+goButton("move_group","Move pasture","Move one or more cattle")+goButton("notebook","Scan notebook","Photo or typed cattle list")+goButton("pasture_report","Pasture cattle report","See tags and head counts")+goButton("birthlist","Quick calving","One or more calves")+goButton("treatment_list","Record Treatment","Choose a calf by tag or owner")+goButton("crop","Calf Crop","Yearly calves, weights and outcomes")+goButton("create","Add animal","Cow, heifer or calf")+goButton("bulls","Bulls","Purchase and turnout records")+goButton("sale_list","Sell","Keep sale history")+goButton("death_list","Death loss","Retain inactive records")+'</div><section class="panel"><h3>Account and device</h3><p class="small" id="offline_ready"></p><p class="small">Entries are saved to this phone first. Keep the app open when internet returns to sync. Do not clear browser storage while entries are pending.</p><div class="row">'+button("lock","Lock app","secondary")+'<a class="button secondary" href="https://4u-ranch-cattle-records-jzgupapujcqpduef6bdlsn.streamlit.app/" target="_blank" rel="noopener">Full website</a></div></section>'}
function listPage(mode){
 const titles={lookup:"Find cattle",birthlist:"Choose dam",treatment_list:"Record Treatment — choose calf",bulls:"Bull records",sale_list:"Choose animal to sell",death_list:"Choose death loss"};
 let special=mode!=="lookup",searchMode=mode==="birthlist"?"birth":mode==="sale_list"?"sale":mode==="death_list"?"death":mode==="treatment_list"?"treatment":"detail";
 return (mode==="treatment_list"?back("home"):"")+'<section class="panel"><div class="row"><h2>'+titles[mode]+'</h2>'+(mode==="bulls"?button("newbull","Add bull","secondary"):"")+'</div><div class="fields">'+input("search",mode==="treatment_list"?"Search calf or dam tag, ID or pasture":"Search tag, ID or pasture","",'type=search placeholder="e.g. G 107"')+select("filter_owner","Owner",["",...R.OWNERS],"")+(mode==="treatment_list"?select("treatment_year","Calf birth year",cropYears(rows().filter(r=>text(r.record.animal_type).toLowerCase()==="calf").map(r=>({year:R.cropYear(r.record.birth_date,"")}))).filter(x=>x!=="No year recorded").concat(["No year recorded"]),"All years"):"")+(special?"":select("filter_status","Herd status",["Active","Sold","Deceased","Historical Only","All records"],"Active"))+'</div><p id="matches" class="small"></p><div id="animal_list" data-mode="'+searchMode+'"></div></section>';
}
function filterList(){let el=$("animal_list");if(!el)return;let q=($("search")?.value||"").trim().toLowerCase(),owner=$("filter_owner")?.value||"",s=$("filter_status")?.value||"Active";
 let all=rows().filter(r=>(s==="All records"||R.status(r)===s)&&(!owner||r.owner===owner));
 if(route==="sale_list")all=all.filter(r=>canSell(r.owner));
 if(route==="birthlist")all=all.filter(r=>!["Calf","Bull","Steer"].includes(r.record.animal_type));
 if(route==="bulls")all=all.filter(r=>r.record.animal_type==="Bull");
 if(route==="treatment_list"){const yr=$("treatment_year")?.value||"All years";all=all.filter(r=>text(r.record.animal_type).toLowerCase()==="calf"&&(yr==="All years"||R.cropYear(r.record.birth_date,"")===yr));}
 if(q)all=all.filter(r=>[r.owner,r.animal_id,R.displayId(r),R.tag(r)+" "+R.displayId(r),R.tag(r)+R.displayId(r),r.owner+" "+R.displayId(r),r.record.pasture,r.record.comments,...(route==="treatment_list"?[r.record.dam,r.record.birth_dam_id]:[])].some(v=>text(v).toLowerCase().includes(q)));
 $("matches").textContent=all.length.toLocaleString()+" matching records"+(all.length>100?" · first 100 shown; refine search":"");
 el.innerHTML=all.slice(0,100).map(r=>animalButton(r,el.dataset.mode)).join("")||(route==="treatment_list"&&!rows().some(r=>R.status(r)==="Active"&&text(r.record.animal_type).toLowerCase()==="calf")?'<p class="empty">No active calf records are downloaded. Sync if the calf is already registered, or record its birth in Quick calving first.</p>'+goButton("birthlist","Quick calving","Record a calf before treatment"):'<p class="empty">No matching cattle.</p>');
}
const CALVING_EASE_VALUES=["","Normal","Pulled","Backwards","Breech","Foot Back","Head","BFC","Small"];
const FORM_FIELDS=["animal_type","pasture","cow_color","cow_year","breeding_status","days_bred","estimated_due_date","actual_calving_date","calving_ease","dam","calf_sex","calf_color","comments","bull_from","bull_purchase_date","bull_purchase_price"];
function recordFields(rec){
 return FORM_FIELDS.map(k=>{let v=rec[k]??"",label=fieldsLabels[k];if(k==="animal_type")return select(k,label,["","Cow","Heifer","Calf","Bull","Steer","Unknown"],v);
 if(k==="breeding_status")return select(k,label,["","Bred","Open","Calved","Unknown"],v);
 if(k==="calving_ease")return select(k,label,CALVING_EASE_VALUES,v);
 if(k==="calf_sex")return select(k,label,["","Heifer","Bull","Unknown"],v);
 if(k==="cow_color"||k==="calf_color")return select(k,label,R.COLORS,v);
 if(k==="pasture")return pasture(k,label,v);
 if(k==="comments")return area(k,label,v);
 return input(k,label,v,k==="bull_purchase_price"?'inputmode="decimal" maxlength="12"':'maxlength="200"')}).join("");
}
function annualHistoryPanel(r){
 const entries=R.historyList(r.record.annual_history).slice().sort((a,b)=>String(b.season_year||"").localeCompare(String(a.season_year||"")));
 if(!entries.length)return "";
 return '<section class="panel"><h3>Annual history</h3>'+entries.map(s=>'<div class="queueitem"><strong>'+esc(String(s.season_year||"No year")+" · "+String(s.tag_color||R.tag(r))+" "+String(s.animal_id||R.displayId(r)))+'</strong><p>'+esc([s.breeding_status,s.days_bred?"Days bred: "+s.days_bred:"",s.estimated_due_date?"Due: "+s.estimated_due_date:"",s.actual_calving_date?"Calved: "+s.actual_calving_date:"",s.calf_sex,s.pasture,s.comments].filter(Boolean).join(" · ")||"No details recorded")+'</p></div>').join("")+'</section>';
}
function detail(r){let rec=r.record;return back(lastRoute)+'<section class="panel">'+summary(r)+(r.pending?'<p class="notice">Changes awaiting upload</p>':"")+'<hr><div class="summary-list">'+[["Status",R.status(r)],["Pasture",rec.pasture],["Bred / calving",rec.breeding_status],["Due date",rec.estimated_due_date],["Calving date",rec.actual_calving_date],["Calving ease",rec.calving_ease],["Cow year",rec.cow_year],["Color",rec.cow_color],["Dam",rec.dam],["Last edited by",rec.last_edited_by]].map(([k,v])=>'<span>'+esc(k)+'</span><strong>'+esc(v||"—")+'</strong>').join("")+'</div>'+(rec.comments?'<p>'+esc(rec.comments)+'</p>':"")+'</section>'+(R.status(r)==="Sold"&&canSell(r.owner)?'<section class="panel"><h3>Private sale details</h3><p>'+esc([rec.sale_date,rec.sale_price?"$"+rec.sale_price:"",rec.sale_buyer,rec.sale_notes].filter(Boolean).join(" · ")||"No sale details recorded")+'</p></section>':"")+(R.status(r)==="Active"?'<div class="actions">'+goButton("edit","Edit animal","Breeding and more")+goButton("move","Move pasture","Save pasture history")+(text(rec.animal_type).toLowerCase()==="calf"?goButton("treatment","Record treatment","Product and reason"):"")+(!["Calf","Bull","Steer"].includes(rec.animal_type)?goButton("birth","Quick calving","Record one or more calves"):"")+(rec.animal_type==="Bull"?goButton("turnout","Bull turnout","Planned or completed"):"")+(canSell(r.owner)?goButton("sale","Record sale","Keep history"):"")+goButton("death","Record death loss","Keep history")+'</div>':"")+(rec.animal_type==="Bull"?'<section class="panel"><h3>Purchase / turnout history</h3><p>From: '+esc(rec.bull_from||"—")+' · '+esc(rec.bull_purchase_date||"—")+' · '+esc(rec.bull_purchase_price||"—")+'</p>'+listEvents(rec.bull_turnouts,"turnout_date","turnout_pasture","turnout_status")+'</section>':"")+treatmentHistory(r)+annualHistoryPanel(r)}
function listEvents(v,...keys){if(typeof v==="string"){try{v=JSON.parse(v)}catch{v=[]}}if(!Array.isArray(v)||!v.length)return '<p class="small">No history yet.</p>';return v.map(x=>'<div class="queueitem">'+keys.map(k=>esc(x[k]||"")).join(" · ")+'</div>').join("")}
function editPage(r){let rec=r?.record||{animal_type:selection==="newbull"?"Bull":"Cow"};return back(r?"detail":"home")+'<section class="panel"><h2>'+(r?"Edit "+esc(r.animal_id):selection==="newbull"?"Add bull":"Add animal")+'</h2>'+(r?'<p>'+esc(r.owner)+' · '+esc(R.tag(r))+' '+esc(r.animal_id)+'</p>':"")+'<form class="stack" data-form="'+(r?"edit":"create")+'"><div class="fields">'+(r?"":select("owner","Owner",R.OWNERS,R.OWNERS[0],"required")+input("animal_id","Animal ID","","required maxlength=80")+select("tag_color","Tag color (automatic by owner)",["","G","W","Y","O","R","B","TEAL","P"],""))+recordFields(rec)+'</div>'+pastureList()+'<button type="submit" class="full">Save to phone</button></form><p class="small">'+(r?"Owner and ID changes are reserved for the full website. ":"")+"The cloud record will update when the pending entry syncs successfully.</p></section>"}
const CALF_TREATMENT_PRODUCTS=["Draxxin","Steroid","Exonel","Excede","LA","Zuprevo","Other"];
const CALF_TREATMENT_REASONS=["","Scours","Pneumonia","Weak Calf","Navel Infection","Injury","Dehydration","Other"];
function treatmentFields(suffix,day=""){
 return '<fieldset class="stack"><legend>Calf treatments (optional)</legend>'+
 select("txproducts_"+suffix,"Treatment (select all actually given)",CALF_TREATMENT_PRODUCTS,"",'multiple size="7"')+
 input("txother_"+suffix,"Other treatment name (if Other selected)","","maxlength=200")+
 select("txreason_"+suffix,"Why treated",CALF_TREATMENT_REASONS,"")+
 input("txotherreason_"+suffix,"Other reason (if Other selected)","","maxlength=200")+
 input("txdate_"+suffix,"Actual treatment date",day,'type="date" max="'+R.today()+'"')+
 area("txnotes_"+suffix,"Treatment notes (optional)")+
 '<p class="small">Record only treatments actually given. Different dates or reasons should be saved as separate entries.</p></fieldset>';
}
function readTreatment(container,suffix,born=""){
 const get=k=>container.querySelector('[name="'+k+"_"+suffix+'"]');
 const selected=Array.from(get("txproducts").selectedOptions).map(o=>o.value);
 const other=text(get("txother").value).trim(),reason=get("txreason").value,otherReason=text(get("txotherreason").value).trim(),date=get("txdate").value,notes=text(get("txnotes").value).trim();
 if(!selected.length){if(other||reason||otherReason||notes)throw Error("Choose a treatment or clear the treatment details.");return null;}
 if(selected.some(x=>!CALF_TREATMENT_PRODUCTS.includes(x)))throw Error("Choose treatments from the list.");
 const products=selected.map(p=>p==="Other"?other:p);
 if(products.some(p=>!p||p.length>200)||new Set(products.map(p=>p.toLowerCase())).size!==products.length)throw Error("Enter each actual treatment once, including the name for Other.");
 const why=reason==="Other"?otherReason:reason;
 if(!CALF_TREATMENT_REASONS.includes(reason)||!why||why.length>200)throw Error("Select or enter the reason for treatment.");
 if(!R.validDate(date)||date>R.today()||(R.validDate(born)&&date<born))throw Error("Choose an actual treatment date on or after birth and not in the future.");
 if(notes.length>4000)throw Error("Treatment notes are too long.");
 return {products,reason:why,date,notes};
}
function treatmentHistory(r){
 let history=r.record.health_events;if(typeof history==="string"){try{history=JSON.parse(history)}catch{history=[]}}
 const events=Array.isArray(history)?history.filter(e=>e.health_kind==="Treatment"):[];
 if(!events.length)return "";
 return '<section class="panel"><h3>Treatment history</h3>'+events.slice().reverse().map(e=>'<div class="queueitem"><strong>'+esc(e.health_date||"")+" · "+esc(e.product||"")+'</strong><p>'+esc(e.reason||"")+'</p>'+(e.notes?'<p class="small">'+esc(e.notes)+'</p>':"")+'</div>').join("")+'</section>';
}
function treatmentPage(r){
 return back(lastRoute==="treatment_list"?"treatment_list":"detail")+'<section class="panel"><h2>Record calf treatment</h2>'+summary(r)+'<form class="stack" data-form="calf_treatment">'+treatmentFields("single",R.today())+'<label><input type="checkbox" name="confirm" required style="display:inline;width:auto;min-height:0"> Confirm these treatments were given to this calf.</label><button type="submit">Save treatment to phone</button></form></section>'+treatmentHistory(r);
}

function calfCard(i,r){return '<div class="calf-card" data-calf><div class="row"><h3>Calf '+i+'</h3>'+button("remove_calf","Remove","secondary")+'</div><div class="fields">'+select("cowner_"+i,"Owner",R.OWNERS,r.owner,"required")+input("cid_"+i,"Calf tag ID",r.animal_id,"maxlength=80")+input("cslot_"+i,"Calf number for this dam/year",String(i),"type=number min=1 max=25 step=1 required")+input("cdate_"+i,"Birth date",R.today(),'type=date required max="'+R.today()+'"')+select("csex_"+i,"Calf sex",["Heifer","Bull","Unknown"],"Heifer")+select("ccolor_"+i,"Calf color",R.COLORS,"")+select("cease_"+i,"Calving ease",CALVING_EASE_VALUES,"")+pasture("cpasture_"+i,"Pasture",r.record.pasture||"")+area("cnotes_"+i,"Notes")+'</div>'+treatmentFields(String(i))+'</div>'}
let calfSeq=0;
function birthPage(r){calfSeq=1;return back("detail")+'<section class="panel"><h2>Quick calving</h2><p>Dam: '+esc(r.owner+" · "+R.tag(r)+" "+r.animal_id)+'</p><form class="stack" data-form="birth"><div id="calf_cards">'+calfCard(1,r)+'</div>'+pastureList()+button("add_calf","+ Add another calf","secondary full")+'<button type="submit" class="full">Save all calves to phone</button></form><p class="small">The dam’s number and color are used automatically. Use calf 1 for the first calf, calf 2 only for twins. Enter a different tag only if needed. Each calf has its own record and existing tags are never overwritten.</p></section>'}
function statusPage(r,kind){const sale=kind==="sale";return back("detail")+'<section class="panel"><h2>'+(sale?"Record sale":"Record death loss")+'</h2>'+summary(r)+'<form class="stack" data-form="'+kind+'">'+input("date",sale?"Sale date":"Death date",R.today(),'type=date required max="'+R.today()+'"')+(sale?input("price","Price per head ($)","","inputmode=decimal maxlength=12")+input("buyer","Buyer / sale barn","","maxlength=200"):input("reason","Cause / reason","","maxlength=200"))+area("notes","Notes")+'<button type="submit" class="full">Save to phone</button></form><p class="small">This records the animal as inactive, keeping its history. Corrections are made in the full website.</p></section>'}
function turnoutPage(r){return back("detail")+'<section class="panel"><h2>Record bull turnout</h2>'+summary(r)+'<form class="stack" data-form="bull_turnout">'+input("date","Turnout date",R.today(),"type=date required")+pasture("pasture","Turnout pasture",r.record.pasture||"")+select("status","Status",["Planned","Completed"],"Completed")+area("notes","Notes")+'<label><input type="checkbox" name="update_pasture" checked style="display:inline;width:auto;min-height:0"> Update current pasture when completed</label>'+pastureList()+'<button type="submit">Save to phone</button></form></section>'}
function movePage(r){return back("detail")+'<section class="panel"><h2>Move pasture</h2>'+summary(r)+'<p>Current pasture: '+esc(r.record.pasture||"Not assigned")+'</p><form class="stack" data-form="pasture_move">'+input("date","Movement date",R.today(),'type=date required max="'+R.today()+'"')+pasture("pasture","Destination pasture")+area("notes","Notes")+pastureList()+'<button type="submit">Save movement to phone</button></form><h3>Recorded moves</h3>'+listEvents(r.record.pasture_movements,"movement_date","from_pasture","to_pasture")+'</section>'}
function moveGroupPage(){const places=[...new Set(rows().filter(r=>R.status(r)==="Active").map(r=>r.record.pasture||""))].filter(Boolean).sort();
 return back("home")+'<section class="panel"><h2>Move cattle between pastures</h2><form class="stack" data-form="move_group">'+select("move_owner","Owner filter",["",...R.OWNERS],"")+select("move_from","Current pasture filter",["",...places],"")+input("move_search","Search tag or ID","","type=search")+button("move_all","Check all matching cattle (up to 250)","secondary")+'<p id="move_count" class="small"></p><div id="move_choices"></div>'+input("date","Movement date",R.today(),'type=date required max="'+R.today()+'"')+pasture("pasture","Destination pasture")+area("notes","Notes")+pastureList()+'<label><input type="checkbox" name="confirm" required style="display:inline;width:auto;min-height:0"> Confirm selected cattle moved to this pasture</label><button type="submit">Save selected moves to phone</button></form><p class="small">Moves are stored together on this phone and uploaded one animal at a time. Conflicts are held for review; previously saved moves are not erased.</p></section>'}
function filterMoves(){let el=$("move_choices");if(!el)return;let o=$("move_owner").value,p=$("move_from").value,q=$("move_search").value.trim().toLowerCase();let matches=rows().filter(r=>R.status(r)==="Active"&&(!o||r.owner===o)&&(!p||r.record.pasture===p)&&(!q||[r.owner,r.animal_id,R.tag(r)+" "+r.animal_id].some(v=>String(v).toLowerCase().includes(q))));
 $("move_count").textContent=matches.length+" matching cattle. "+(matches.length>250?"Refine your filters to display at most 250.":"Check the animals to move.");
 el.innerHTML=matches.length>250?"":matches.map(r=>'<label style="display:block;padding:8px;border-bottom:1px solid #d9dfd9"><input type="checkbox" name="move_target" value="'+attr(JSON.stringify(R.target(r)))+'" style="display:inline;width:auto;min-height:0"> '+esc(R.tag(r)+" "+r.animal_id+" · "+r.owner+" · "+(r.record.pasture||"Not assigned"))+'</label>').join("");
}
async function queueMoves(targets,date,pasture,notes){
 if(busy||writing)throw Error("Sync is in progress. Try Save again in a moment.");
 if(!targets.length||targets.length>250)throw Error("Select 1 to 250 cattle.");
 if(!R.validDate(date)||date>R.today()||!pasture||pasture.length>200)throw Error("Enter a valid movement date and destination.");
 const seen=new Set(),ops=[];
 for(const target of targets){const k=R.rowKey(target),r=rowByKey(k);
  if(seen.has(k)||!r||String(r.updated_at)!==String(target.version)||R.status(r)!=="Active")throw Error("One animal changed since selection. Review the group before saving.");
  seen.add(k);
  if(String(r.record.pasture||"").trim().toLowerCase()===pasture.toLowerCase())throw Error(r.owner+" "+r.animal_id+" is already in that pasture.");
  let h=r.record.pasture_movements,b=r.record.bull_turnouts;
  if(typeof h==="string"){try{h=JSON.parse(h)}catch{throw Error("Existing movement history needs review.")}}
  if(typeof b==="string"){try{b=JSON.parse(b)}catch{throw Error("Existing turnout history needs review.")}}
  if((Array.isArray(h)&&h.some(e=>e.movement_date>date))||(Array.isArray(b)&&b.some(e=>e.turnout_status==="Completed"&&e.turnout_date>date)))throw Error(r.owner+" "+r.animal_id+" has a newer movement.");
  ops.push({type:"pasture_move",op_id:crypto.randomUUID(),target,date,pasture,notes});
 }
 const next=R.clone(state);next.queue.push(...ops);await saveState(next);toast("Saved "+ops.length+" movement(s) to this phone.");navigate("home");void sync();
}
function notebookPage(){
 const draft=state.notebook||{photos:[],text:"",scope:"Mixed owners"};
 return back("home")+'<section class="panel"><h2>Scan notebook</h2><p>Take or choose notebook photos. They remain encrypted in this phone until you choose to read them online. Review each tag before saving pasture movements.</p><form class="stack" data-form="notebook_draft"><label>Take or choose notebook photos (up to 5)<input type="file" id="notebook_photos" accept="image/*" multiple></label><p class="small">Choose Camera or Photo Library when offered. JPG, PNG and WebP photos work best.</p>'+
 (draft.photos||[]).map((p,i)=>'<div class="queueitem"><img alt="Saved notebook photo '+(i+1)+'" src="'+attr(p)+'" style="width:100%;max-height:260px;object-fit:contain"><p>Page '+(i+1)+'</p></div>').join("")+
 select("notebook_scope","Owner / tag color",["Mixed owners",...R.OWNERS],draft.scope||"Mixed owners")+area("notebook_text","Tag list — one per line",draft.text||"")+
 '<p class="small">Mixed owners: use G | 107 or DUSTIN | 48. Single owner: enter the exact tag, for example 107 or MAE 2. Correct question marks.</p><button type="submit">Save notebook draft on phone</button></form>'+
 button("notebook_scan","Read saved photos online","secondary full")+button("notebook_review","Review cattle matches","full")+button("notebook_clear","Clear saved notebook…","secondary full")+
 '<p class="small">Online photo recognition sends saved photos to the OpenAI API and can incur usage charges. Without that setup, type or paste the IDs and review them instead. This does not automatically move cattle.</p></section>';
}
async function photoData(file){
 if(!/^image\/(jpeg|png|webp)$/i.test(file.type))throw Error("Use JPEG, PNG or WebP. If necessary, take a screenshot of a HEIC picture.");
 if(file.size>10_000_000)throw Error("Photo exceeds 10 MB. Reduce its size first.");
 const url=URL.createObjectURL(file);
 try{
  const image=await new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(Error("Could not open photo."));im.src=url});
  const factor=Math.min(1,2000/Math.max(image.width,image.height)),c=document.createElement("canvas");c.width=Math.max(1,Math.round(image.width*factor));c.height=Math.max(1,Math.round(image.height*factor));const cx=c.getContext("2d");cx.fillStyle="white";cx.fillRect(0,0,c.width,c.height);cx.drawImage(image,0,0,c.width,c.height);
  const data=c.toDataURL("image/jpeg",0.86);if(data.length>2400000)throw Error("Photo too large after compression. Crop it to the notebook page.");return data;
 }finally{URL.revokeObjectURL(url)}
}
async function saveNotebook(){
 if(busy||writing)throw Error("Wait for the current sync or save.");
 busy=true;
 try{
  const old=state.notebook||{photos:[],text:"",scope:"Mixed owners"};
  const uploads=Array.from($("notebook_photos")?.files||[]);
  if((old.photos||[]).length+uploads.length>5)throw Error("Save at most 5 photos per draft; clear this draft when finished.");
  const scope=$("notebook_scope")?.value||old.scope,textValue=$("notebook_text")?.value||"";
  const photos=[...(old.photos||[])];for(const f of uploads)photos.push(await photoData(f));
  if(photos.reduce((n,p)=>n+p.length,0)>8000000)throw Error("Notebook photos are too large together; use fewer pages.");
  await saveState({...state,notebook:{photos,scope,text:textValue}});
 }finally{busy=false}
}
async function scanNotebook(){
 await saveNotebook();const draft=state.notebook;render();
 if(!draft.photos.length)throw Error("Save at least one photo first.");
 if(!navigator.onLine)throw Error("Photos are saved. Reconnect to internet to read them.");
 if(!confirm("Send "+draft.photos.length+" saved notebook photo(s) for online recognition? API charges may apply."))return;
 if(busy||writing)throw Error("Wait for sync.");
 busy=true;
 try{
  if(!state.session||Date.now()/1000>state.session.expires-90){if(!state.session?.refresh)throw Error("Reconnect in Sync first.");const session=await api.refresh(state.session.refresh);if(session.uid!==state.uid)throw Error("Sign in again with original account.");await saveState({...state,session})}
  let recognized=[];
  for(const photo of draft.photos){const answer=await api.scanNotebook(state.session.token,photo);if(!answer||typeof answer.text!=="string"||!answer.text.trim())throw Error("No readable tags returned. Draft remains saved.");recognized.push(answer.text.trim())}
  await saveState({...state,notebook:{...draft,text:[draft.text,...recognized].filter(Boolean).join("\n")}});
  toast("Read photos. Correct every line before moving cattle.");render();
 }finally{busy=false}
}
function notebookReviewPage(){
 const draft=state.notebook||{},m=R.notebookMatch(rows(),draft.text,draft.scope||"Mixed owners");
 let result=m.review.map(r=>'<div class="queueitem"><strong>'+esc(r.line)+'</strong> · '+esc(r.result)+'<p class="small">'+esc([r.owner,r.id,r.pasture].filter(Boolean).join(" · "))+'</p></div>').join("");
 return back("notebook")+'<section class="panel"><h2>Review notebook cattle</h2><p>'+m.found.length+' distinct active cattle match. '+m.unresolved+' unresolved entries.</p>'+result+
 (m.unresolved||!m.found.length?'<p class="notice error">Correct or remove unresolved lines before saving.</p>': '<form class="stack" data-form="notebook_move">'+m.found.map(r=>'<input type="hidden" name="move_target" value="'+attr(JSON.stringify(R.target(r)))+'">').join("")+input("date","Movement date",R.today(),'type=date required max="'+R.today()+'"')+pasture("pasture","Destination pasture")+area("notes","Notes","Notebook list")+pastureList()+'<label><input type="checkbox" name="confirm" required style="display:inline;width:auto;min-height:0"> I compared each number with the notebook and confirm these cattle moved to this pasture.</label><button type="submit">Save '+m.found.length+' reviewed movements</button></form>')+'</section>';
}
function pastureReportPage(){
 const places=knownPastures(rows().filter(r=>R.status(r)==="Active").map(r=>r.record.pasture||"(Not assigned)"));
 return back("home")+'<section class="panel"><h2>Pasture cattle report</h2><p class="small">Based on the last downloaded records and pending moves on this device. Sold and other inactive cattle are excluded. Sync for the latest list.</p>'+
 select("report_pasture","Pasture",["All pastures",...places],"All pastures")+select("report_owner","Owner",["All owners",...R.OWNERS],"All owners")+
 '<h3 id="pasture_report_count"></h3>'+button("pasture_report_csv","Download CSV","secondary full")+'<div id="pasture_report_items"></div></section>';
}
function pastureReportView(){
 if(!$("pasture_report_count"))return;const list=R.pastureReport(rows(),$("report_pasture").value,$("report_owner").value);
 $("pasture_report_count").textContent=list.length+" active head";
 const groups=new Map();for(const r of list){const k=(r.record.pasture||"(Not assigned)")+" · "+r.owner;const g=groups.get(k)||[];g.push(r);groups.set(k,g)}
 $("pasture_report_items").innerHTML=[...groups].map(([k,g])=>'<h3>'+esc(k)+' · '+g.length+' head</h3>'+g.map(r=>'<div class="queueitem"><strong>'+esc(R.tag(r)+" "+R.displayLabel(r))+'</strong> · '+esc(r.record.animal_type||"")+(r.pending?' <small>(pending sync)</small>':'')+'</div>').join("")).join("")||"<p>No matching cattle.</p>";
}
function pastureCsv(){
 const list=R.pastureReport(rows(),$("report_pasture").value,$("report_owner").value);
 const quote=v=>'"'+text(v).replace(/^[=+\-@\t\r]/,"'$&").replace(/"/g,'""')+'"';
 const csv=[["Pasture","Owner","Tag color","Animal ID","Animal type","Cow year","Pending sync"],...list.map(r=>[r.record.pasture||"(Not assigned)",r.owner,R.tag(r),r.animal_id,r.record.animal_type,r.record.cow_year,r.pending?"Yes":"No"])].map(row=>row.map(quote).join(",")).join("\r\n");
 const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="4U_Ranch_Pasture_Cattle_"+R.today()+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

// Calf crop view state is separate from the animal-detail selection.
let cropFilters={year:"",owner:"All owners",search:"",page:0},cropSelection=null;
function cropYears(entries){
 const year=R.today().slice(0,4);
 const actual=[...new Set([year,String(+year-1),...entries.map(r=>r.year).filter(y=>/^\d{4}$/.test(y))])].sort((a,b)=>b.localeCompare(a));
 return [...actual,"All years",...(entries.some(r=>r.year==="No year recorded")?["No year recorded"]:[])];
}
function cropPage(){
 const entries=R.cropRows(rows()),years=cropYears(entries);
 if(!years.includes(cropFilters.year))cropFilters.year=years[0];
 return back("home")+'<section class="panel"><h2>Calf Crop</h2><div class="fields">'+
 select("crop_year","Calf crop year",years,cropFilters.year)+
 select("crop_owner","Owner",["All owners",...new Set([...R.OWNERS,...entries.map(c=>c.owner).filter(Boolean)])],cropFilters.owner)+
 input("crop_search","Search mother's tag or calf ID",cropFilters.search,'type=search')+
 '</div><div id="crop_metrics"></div><div id="crop_results"></div></section>';
}
function cropView(){
 let el=$("crop_results");if(!el)return;
 const entries=R.cropRows(rows());cropFilters.year=$("crop_year").value;cropFilters.owner=$("crop_owner").value;cropFilters.search=$("crop_search").value;
 const q=cropFilters.search.trim().toLowerCase();
 const selected=entries.filter(c=>(cropFilters.year==="All years"||c.year===cropFilters.year)&&(cropFilters.owner==="All owners"||c.owner===cropFilters.owner)&&(!q||[c.owner,c.animal_id,c.tag+" "+c.animal_id,c.tag+c.animal_id,c.dam,c.calf?.animal_id,c.calf?R.tag(c.calf)+" "+c.calf.animal_id:""].some(v=>text(v).toLowerCase().includes(q))));
 const heifers=selected.filter(c=>c.sex==="Heifer").length,bulls=selected.length-heifers;
 const sold=selected.filter(c=>c.disposition==="Sold").length,kept=selected.filter(c=>c.replacement_year).length;
 const weighed=selected.filter(c=>Number(c.weight)>0),avg=weighed.length?(weighed.reduce((sum,c)=>sum+Number(c.weight),0)/weighed.length).toFixed(1):"—";
 $("crop_metrics").innerHTML='<div class="grid metrics" style="margin:14px 0">'+[["Heifers",heifers],["Bulls",bulls],["Total calves",selected.length],["Sold",sold],["Replacement heifers",kept],["Avg weaning lb",avg]].map(([k,v])=>'<div class="metric"><strong>'+esc(v)+'</strong>'+esc(k)+'</div>').join("")+'</div><p class="small">The displayed tag is the mother’s. Birth year remains the same when a calf is weighed, treated, sold or retained in a later year.</p>';
 const pages=Math.max(1,Math.ceil(selected.length/100));cropFilters.page=Math.max(0,Math.min(cropFilters.page,pages-1));
 el.innerHTML=selected.slice(cropFilters.page*100,(cropFilters.page+1)*100).map(c=>'<button class="animal" data-action="crop_open" data-crop="'+attr(c.id)+'"><span class="tag '+attr(c.tag)+'" style="background:'+attr(tagColors[c.tag]||"#64766b")+'">'+esc(c.tag||"—")+'</span><span>'+esc(c.animal_id||c.dam||"Dam not linked")+' · '+esc(c.owner)+'<small>'+esc([c.year,c.sex,c.birth_date,c.calf?"Calf "+c.calf.animal_id:"",c.disposition,c.weight?c.weight+" lb":""].filter(Boolean).join(" · "))+'</small></span><span class="right">›</span></button>').join("")||'<p class="empty">No recorded heifer or bull calves for these filters.</p>';
 if(pages>1)el.innerHTML+='<div class="row">'+button("crop_prev","Previous","secondary",(cropFilters.page===0?"disabled":""))+'<span>Page '+(cropFilters.page+1)+' of '+pages+'</span>'+button("crop_next","Next","secondary",(cropFilters.page+1===pages?"disabled":""))+'</div>';
}
function cropDetail(c){
 if(!c)return back("crop")+'<section class="panel"><p>This calf entry changed. Return to the crop list and select it again.</p></section>';
 const ref=c.storage,animal=c.calf,canEdit=c.editable&&ref;
 const details=[["Birth year",c.year],["Mother’s tag",c.dam||"Not linked"],["Owner",c.owner],["Calf ID",animal?R.displayLabel(animal):"Historical dam-only entry"],["Birth date",c.birth_date],["Sex",c.sex],["Color",c.color],["Calving ease",c.ease],["Pasture",c.pasture],["Calf crop outcome",c.disposition],["Weaning weight",c.weight?c.weight+" lb":""],["Weaning date",c.weaning_date],["Replacement candidate year",c.replacement_year],["Individual herd status",animal?R.status(animal):"Not separately registered"]];
 let options=R.CROP_DISPOSITIONS.filter(d=>d!=="Keep as replacement heifer"||c.sex==="Heifer");
 // Other owners can enter weights, but cannot change the sale status.
 const privateOwner=ref&&!canSell(ref.row.owner);
 if(privateOwner)options=c.disposition==="Sold"?["Sold"]:options.filter(d=>d!=="Sold");
 const form=canEdit?'<section class="panel"><h3>Weaning and calf outcome</h3><form class="stack" data-form="calf_crop" data-crop="'+attr(c.id)+'" data-target="'+attr(JSON.stringify(R.target(ref.row)))+'">'+
 input("crop_weight","Weaning weight (lb; 0 if not weighed)",c.weight||"0",'type=number min=0 max=3000 step=0.1 inputmode=decimal required')+
 input("crop_day","Actual weaning date",c.weaning_date||R.today(),'type=date max="'+R.today()+'"')+
 select("crop_outcome","Calf outcome",options,c.disposition)+
 '<p class="small">This records the calf’s outcome in its birth-year crop. It does not sell or deactivate its mother. For an individual animal sale and private sale details, use Record Sale. A retained heifer becomes a replacement candidate, not automatically a bred heifer.</p>'+
 (privateOwner?'<p class="small">Only the record owner or administrator may change the Sold outcome.</p>':"")+
 '<button type="submit">Save calf details to phone</button></form></section>':
 '<section class="panel"><p class="notice">This entry has no confirmed year or permanent birth identity, or needs a birth-history correction. Review it on the full website before editing.</p></section>';
 let actions="";
 if(animal){
  if(R.status(animal)==="Active"&&text(animal.record.animal_type).toLowerCase()==="calf")actions+=button("crop_animal","Record Treatment","", 'data-mode="treatment" data-key="'+attr(R.rowKey(animal))+'"');
  if(R.status(animal)==="Active"&&canSell(animal.owner))actions+=button("crop_animal","Record Sale","secondary",'data-mode="sale" data-key="'+attr(R.rowKey(animal))+'"');
  actions+=button("crop_animal","Open individual animal","secondary",'data-mode="detail" data-key="'+attr(R.rowKey(animal))+'"');
 }
 return back("crop")+'<section class="panel"><h2>'+esc(c.year)+' Calf Crop</h2>'+(ref?.row.pending?'<p class="notice">Changes awaiting upload</p>':"")+'<div class="summary-list">'+details.map(([k,v])=>'<span>'+esc(k)+'</span><strong>'+esc(v||"—")+'</strong>').join("")+'</div>'+(actions?'<div class="row" style="margin-top:14px">'+actions+'</div>':"")+'</section>'+form+(animal?(treatmentHistory(animal)||'<section class="panel"><h3>Treatment history</h3><p>No treatments recorded.</p></section>'):'<section class="panel"><h3>Treatment history</h3><p>No separate calf record is linked to this historical birth. Treatments on the mother are not calf treatments.</p></section>');
}
async function saveCropForm(form,d){
 const c=R.cropRows(rows()).find(x=>x.id===form.dataset.crop),target=JSON.parse(form.dataset.target||"null");
 if(!c?.editable||!target||R.rowKey(c.storage.row)!==R.rowKey(target)||String(c.storage.row.updated_at)!==String(target.version))throw Error("Calf entry changed. Return to Calf Crop and review it.");
 const n=Number(d.crop_weight),outcome=text(d.crop_outcome);
 if(!text(d.crop_weight).trim()||!Number.isFinite(n)||n<0||n>3000||Math.abs(n*10-Math.round(n*10))>1e-7)throw Error("Enter a weight from 0 to 3,000 lb (one decimal place).");
 if(!R.CROP_DISPOSITIONS.includes(outcome)||outcome==="Keep as replacement heifer"&&c.sex!=="Heifer")throw Error("Choose a valid calf outcome.");
 if(!canSell(target.owner)&&(outcome==="Sold"||c.disposition==="Sold")&&outcome!==c.disposition)throw Error("Only the record owner or administrator can change sold status.");
 const day=n?text(d.crop_day):"";
 if(n&&(!R.validDate(day)||day>R.today()||day.slice(0,4)<c.year||R.validDate(c.birth_date)&&day<c.birth_date))throw Error("Choose the actual weaning date on or after birth and not in the future.");
 await queue({type:"calf_crop",target,crop_key:c.storage.key,source_kind:c.storage.kind,crop_year:c.year,birth_date:c.birth_date,sex:c.sex,weight_lb:n?n.toFixed(1):"",weaning_date:day,disposition:outcome,...(c.storage.provisional?{provisional_birth:true}:{})});
}

let quickLoaded=null,quickReview=null;
const QUICK_LABELS={cow_year:"Cow year",cow_color:"Cow color",animal_type:"Animal type",pasture:"Pasture (record correction)",breeding_status:"Breeding status",days_bred:"Days bred / notes",estimated_due_date:"Due date (YYYY-MM-DD / LATE)",dam:"Dam",comments:"Comments"};
function quickFieldChoices(field,all){
 const legacy=all.map(r=>text(r.record[field])).filter(Boolean);
 if(field==="cow_color")return [...new Set([...R.COLORS,...legacy.sort()])];
 if(field==="pasture")return ["",...knownPastures(legacy)];
 if(field==="animal_type")return [...new Set([...R.QUICK_TYPES,...legacy.sort()])];
 if(field==="breeding_status")return [...new Set([...R.QUICK_STATUS,...legacy.sort()])];
 return null;
}
function quickFieldInput(name,field,value,choices){
 if(choices)return select(name,QUICK_LABELS[field],choices,value);
 if(field==="comments")return area(name,QUICK_LABELS[field],value);
 return input(name,QUICK_LABELS[field],value,'maxlength="200"');
}
function quickEditPage(){
 const q=quickLoaded?.filters||{owner:"",pasture:"",query:"",field:"cow_year",mode:"Rows"};
 const all=rows();
 let places=["","(Not assigned)",...knownPastures(all.map(r=>r.record.pasture))];
 let html=back("home")+'<section class="panel"><h2>Quick Edit</h2><p class="small">Correct active cattle. Use Move pasture for real moves and Quick calving for births. Tags, owners and sales are not editable here.</p><form class="stack" data-form="quick_load">'+
 select("qe_owner","Owner",["",...R.OWNERS],q.owner)+select("qe_pasture","Pasture",places,q.pasture)+
 input("qe_query","Tag numbers (comma separated)",q.query,'placeholder="Y 133, W 241"')+
 '<div><label for="qe_field">Field to edit</label><select id="qe_field" name="qe_field">'+R.QUICK_FIELDS.map(f=>'<option value="'+attr(f)+'"'+(q.field===f?" selected":"")+'>'+esc(QUICK_LABELS[f])+'</option>').join("")+'</select></div>'+
 select("qe_mode","Edit mode",["Rows","Bulk"],q.mode)+'<button type="submit" class="secondary full">Load matching cattle</button></form></section>';
 if(!quickLoaded)return html;
 const data=quickLoaded.rows,field=q.field,mode=q.mode,choices=quickFieldChoices(field,all);
 html+='<section class="panel"><h3>'+esc(QUICK_LABELS[field])+' · '+quickLoaded.count+' cattle</h3><p class="small">Loaded selection: '+esc(q.owner||"All owners")+" · "+esc(q.pasture||"All pastures")+(q.query?" · "+esc(q.query):"")+'</p>';
 if(quickLoaded.limited)return html+'<p>Too many cattle. Narrow the owner, pasture or tag filters. Maximum '+(mode==="Rows"?50:R.QUICK_LIMIT)+' at a time.</p></section>';
 if(!data.length)return html+'<p>No active cattle match.</p></section>';
 html+='<form class="stack" data-form="quick_preview">';
 if(mode==="Bulk")html+=quickFieldInput("qe_bulk_value",field,"",choices)+'<p class="small">Blank intentionally clears this field on every selected animal.</p>'+button("qe_all","Select all displayed cattle","secondary full");
 // One editable column on the phone avoids a wide, unreadable spreadsheet.
 for(const [i,r] of data.entries()){
  const label=r.owner+" · "+R.tag(r)+" "+R.displayLabel(r),before=text(r.record[field]);
  html+='<div class="queueitem">'+(mode==="Bulk"?'<label style="display:block"><input name="qe_pick" type="checkbox" value="'+i+'" style="display:inline;width:auto;min-height:0"> '+esc(label)+'</label>':'<strong>'+esc(label)+'</strong>')+
   '<p class="small">Current: '+esc(before||"(blank)")+'</p>'+(mode==="Rows"?quickFieldInput("qe_row_"+i,field,before,choices):"")+'</div>';
 }
 return html+'<button type="submit" class="full">Preview changes</button></form></section>';
}
function quickReviewPage(){
 if(!quickReview?.length)return back("quick_edit")+'<section class="panel"><p>No edits waiting for review.</p></section>';
 return back("quick_edit")+'<section class="panel"><h2>Review '+quickReview.length+' cattle</h2><p>Confirm the displayed changes. They are saved to the encrypted phone queue and uploaded individually with version checks.</p>'+
 quickReview.map(e=>'<div class="queueitem"><strong>'+esc(e.label)+'</strong>'+Object.entries(e.patch).map(([k,v])=>'<p class="small">'+esc(QUICK_LABELS[k])+': '+esc(e.old[k]||"(blank)")+' → '+esc(v||"(blank)")+'</p>').join("")+'</div>').join("")+
 '<form class="stack" data-form="quick_commit"><label><input type="checkbox" name="confirm" required style="display:inline;width:auto;min-height:0"> Confirm the reviewed changes.</label><button type="submit" class="full">Save reviewed edits to phone</button></form></section>';
}
function quickLoad(d){
 const filters={owner:text(d.qe_owner),pasture:text(d.qe_pasture),query:text(d.qe_query),field:text(d.qe_field),mode:text(d.qe_mode)};
 if(!R.QUICK_FIELDS.includes(filters.field)||!["Rows","Bulk"].includes(filters.mode))throw Error("Choose a field and edit mode.");
 const data=R.quickFilter(rows(),filters.owner,filters.pasture,filters.query);
 quickLoaded={filters,rows:R.clone(data.length>(filters.mode==="Rows"?50:R.QUICK_LIMIT)?[]:data),limited:data.length>(filters.mode==="Rows"?50:R.QUICK_LIMIT),count:data.length};
 quickReview=null;render();
}
function quickPreview(form,d){
 if(!quickLoaded||quickLoaded.limited)throw Error("Load the cattle first.");
 const {filters:q,rows:data}=quickLoaded,proposals=[];
 if(q.mode==="Rows"){
  for(const [i,r] of data.entries()){
   if(!("qe_row_"+i in d))throw Error("The edit form is incomplete. Reload the list.");
   proposals.push({target:R.target(r),fields:{[q.field]:d["qe_row_"+i]}});
  }
 }else{
  const chosen=new FormData(form).getAll("qe_pick");
  for(const i of chosen){
   const r=data[Number(i)];if(!r)throw Error("A selection changed. Reload the list.");
   proposals.push({target:R.target(r),fields:{[q.field]:d.qe_bulk_value}});
  }
 }
 const current=rows(),plan=R.quickPlan(current,proposals);R.quickCheckDams(current,plan);quickReview=plan;navigate("quick_review");
}
async function quickCommit(d){
 if(!d.confirm||!quickReview?.length)throw Error("Confirm the preview first.");
 if(busy||writing)throw Error("Wait for sync, then try Save again.");
 const current=rows();
 // Revalidate the complete preview before persisting any queued operation.
 const plan=R.quickPlan(current,quickReview.map(e=>({target:e.target,fields:e.patch})));
 if(plan.length!==quickReview.length||JSON.stringify(plan)!==JSON.stringify(quickReview))throw Error("A cattle record changed. Reload and preview your edits again.");
 R.quickCheckDams(current,plan);
 const ops=plan.map(e=>({type:"edit",op_id:crypto.randomUUID(),target:e.target,fields:e.patch}));
 const next=R.clone(state);next.queue.push(...ops);await saveState(next);
 quickLoaded=null;quickReview=null;toast("Saved "+ops.length+" cattle edits to this phone.");navigate("home");void sync();
}

function queuePage(){let b=state.blocked;return '<section class="panel"><h2>Sync & pending uploads</h2><div class="grid"><div class="metric"><strong>'+state.queue.length+'</strong>Pending entries</div><div class="metric"><strong>'+ (state.lastSync?"✓":"—")+'</strong>Last successful sync</div></div><p id="sync_status"></p><div class="row">'+button("sync","Sync now","full")+'</div>'+(b?'<div class="notice error"><strong>Needs review</strong><p>'+esc(b.message)+'</p><p class="small">No conflicting update was applied. Review the live website and the saved entry below. Export the queue before discarding anything.</p>'+button("discard","Discard rejected entry…","danger")+'</div>':"")+ (true?'<details open><summary>Sign in again to reconnect</summary><form data-form="reauth" class="stack"><p class="small">'+esc(vault.email)+'</p>'+input("password","Account password","","type=password required autocomplete=current-password")+'<button type="submit">Reconnect</button></form></details>':"")+'</section><section class="panel"><h3>On this device</h3>'+(state.queue.length?state.queue.map((op,i)=>'<details class="queueitem"><summary>'+esc((i+1)+". "+typeNames[op.type]+" · "+op.target.owner+" "+op.target.animal_id)+'</summary><pre>'+esc(JSON.stringify(op,null,2))+'</pre></details>').join("")+'<p class="small">Export only when troubleshooting. The file includes private cattle changes; keep it secure.</p>'+button("export","Export pending changes","secondary full"):'<p class="notice good">Nothing waiting to upload.</p>')+'</section>'}
function render(){if(!state){renderAuth();setConnection();return}navDraw();let r=selection?rowByKey(selection):null;
 if(route==="home")root.innerHTML=home();
 else if(["lookup","birthlist","bulls","sale_list","death_list","treatment_list"].includes(route)){root.innerHTML=listPage(route);filterList()}
 else if(route==="create")root.innerHTML=editPage(null);
 else if(route==="move_group"){root.innerHTML=moveGroupPage();filterMoves()}
 else if(route==="quick_edit")root.innerHTML=quickEditPage();
 else if(route==="quick_review")root.innerHTML=quickReviewPage();
 else if(route==="notebook")root.innerHTML=notebookPage();
 else if(route==="notebook_review")root.innerHTML=notebookReviewPage();
 else if(route==="pasture_report"){root.innerHTML=pastureReportPage();pastureReportView()}
 else if(route==="queue")root.innerHTML=queuePage();
 else if(route==="crop"){root.innerHTML=cropPage();cropView()}
 else if(route==="crop_detail"){root.innerHTML=cropDetail(R.cropRows(rows()).find(c=>c.id===cropSelection))}
 else if(!r){root.innerHTML='<section class="panel"><p>Animal not found in downloaded records.</p>'+button("go","Find cattle","secondary",'data-view="lookup"')+'</section>'}
 else if(route==="detail")root.innerHTML=detail(r);
 else if(route==="edit")root.innerHTML=editPage(r);
 else if(route==="birth")root.innerHTML=birthPage(r);
 else if(route==="sale"&&!canSell(r.owner))root.innerHTML=back("detail")+'<section class="panel"><p>Only the owner or administrator can record this sale.</p></section>';
 else if(route==="sale"||route==="death")root.innerHTML=statusPage(r,route);
 else if(route==="turnout")root.innerHTML=turnoutPage(r);
 else if(route==="move")root.innerHTML=movePage(r);
 else if(route==="treatment")root.innerHTML=treatmentPage(r);
 else root.innerHTML=home();
 // Freeze the exact version used to open an edit form. A concurrent refresh cannot silently replace it.
 const f=root.querySelector("form");if(f&&r&&f.dataset.form!=="calf_crop")f.dataset.target=JSON.stringify(R.target(r));
 setConnection();
}
async function saveState(next){
 if(writing)throw Error("Another local save is in progress. Please retry.");
 next={...next,rows:R.privateSalesRows(next.rows||[],next.username,next.saleAdmin===true)};
 writing=true;const expected=vault.rev;
 try{const env=await R.encrypt(next,vault.key,vault.email,vault.salt,expected+1);await R.writeVault(env,expected);vault.rev=expected+1;state=next}finally{writing=false}
}
function isForm(){return ["edit","create","birth","sale","death","turnout","move","move_group","notebook","notebook_review","pasture_report","treatment","crop_detail","quick_edit","quick_review"].includes(route)}
async function sync(force=false){
 if(!state||busy||writing)return;
 if(!navigator.onLine&&!force){connection="offline";setConnection();return}
 if(state.blocked&&!force){setConnection();return}
 busy=true;syncError="";setConnection();
 try{
  if(state.blocked&&force){const n=R.clone(state);n.blocked=null;await saveState(n)}
  if(!state.session||Date.now()/1000>state.session.expires-90){
   if(!state.session?.refresh)throw Error("Sign in again to reconnect.");
   const session=await api.refresh(state.session.refresh);
   if(session.uid!==state.uid)throw Error("Sign in again with the original account.");
   await saveState({...state,session});
  }
  while(state.queue.length){
   const op=state.queue[0];if(text(op.target.version).startsWith("@"))throw Error("A pending dependency is unresolved; review the queue.");
   let receipt;
   try{receipt=await api.commit(state.session.token,op)}catch(e){
    if(e.code==="42501"&&op.type==="sale"){const n=R.clone(state);n.blocked={op_id:op.op_id,message:e.message};await saveState(n);throw Error(e.message)}
    if(e.status===401||e.status===403)throw Error("Sign in again to reconnect. Your pending entries remain saved.");
    if(e.code==="40001"||e.code==="23505"||(e.status>=400&&e.status<500&&e.status!==429)){const n=R.clone(state);n.blocked={op_id:op.op_id,message:e.message};await saveState(n);throw Error(e.message)}
    throw e;
   }
   const next=R.reconcile(state,op,receipt);await saveState(next);
  }
  const result=await api.list(state.session.token);
  await saveState({...state,username:result.username,saleAdmin:result.saleAdmin===true,rows:result.rows,lastSync:new Date().toISOString(),blocked:null});
  connection="online";
 }catch(e){syncError=e.message||"Sync did not finish. Entries remain pending.";if(e.status===0||!navigator.onLine)connection="offline";if(e.status===401||e.status===403)syncError="Sign in again or ask the administrator to enable your account. Changes remain pending.";toast(syncError)}
 finally{busy=false;if(state&&route==="pasture_report"){pastureReportView();navDraw()}if(state&&!isForm()){if(route==="crop"){cropView();navDraw()}else if(["lookup","birthlist","bulls","sale_list","death_list","treatment_list"].includes(route)){filterList();navDraw()}else render()}setConnection()}
}
async function unlock(email,password){
 if(!crypto.subtle||!window.indexedDB)throw Error("Use Safari or Chrome over HTTPS. Encrypted device storage is required.");
 email=email.trim().toLowerCase();if(!email||!password)throw Error("Enter your email and password.");
 const existing=await R.readVault(email);
 if(existing){const salt=R.unb64(existing.salt),key=await R.derive(password,salt);let decoded;try{decoded=await R.decrypt(existing,key)}catch{throw Error("Cannot unlock this device. Use the password last used to download the records. If your cloud password changed, unlock using the previous password first, then reconnect in Sync.")}vault={email,key,salt,rev:existing.rev};state=decoded;await saveState({...decoded,saleAdmin:decoded.saleAdmin===true});connection=navigator.onLine?"unknown":"offline";navigate("home");void sync();return}
 if(!navigator.onLine)throw Error("First sign-in requires internet to download the cattle.");
 const session=await api.login(email,password),result=await api.list(session.token);
 const salt=R.random(16),key=await R.derive(password,salt);
 vault={email,key,salt,rev:0};await saveState({uid:session.uid,username:result.username,saleAdmin:result.saleAdmin===true,session,rows:result.rows,queue:[],lastSync:new Date().toISOString(),blocked:null});
 connection="online";if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});navigate("home");
}
async function queue(op,dependentTreatments=[]){
 if(op.type==="sale"&&!canSell(op.target.owner))throw Error("Only the owner or administrator can record this sale.");
 if(busy||writing)throw Error("Sync is in progress. Wait a moment and try Save again.");
 if(op.type!=="create"){const current=rowByKey(R.rowKey(op.target));if(!current||String(current.updated_at)!==String(op.target.version))throw Error("Animal changed while the form was open. Return to its details and review before saving.");if(op.type!=="calf_crop"&&R.status(current)!=="Active")throw Error("This animal is no longer active.")}
 op.op_id=crypto.randomUUID();const next=R.clone(state);next.queue.push(op);
 for(const dep of dependentTreatments){
  if(op.type!=="birth"||!op.calves.some(c=>R.key(c.owner,c.animal_id)===R.key(dep.owner,dep.animal_id)))throw Error("Treatment does not match a calf in this birth.");
  const {owner,animal_id,...details}=dep;
  next.queue.push({type:"calf_treatment",op_id:crypto.randomUUID(),target:{owner,animal_id,version:"@"+op.op_id},...details});
 }
 await saveState(next);toast("Saved on this phone. "+state.queue.length+" pending.");navigate(op.type==="calf_crop"?"crop":"home");void sync();
}
function fdata(form){return Object.fromEntries(new FormData(form))}
function cleanFields(values,old=null){
 const p={};for(const k of R.FIELDS){let v=text(values[k]).trim();if(!old||v!==text(old[k]))p[k]=v}
 if("estimated_due_date"in p&&p.estimated_due_date&&!R.validDate(p.estimated_due_date)&&!["LATE","JUNE/JULY"].includes(p.estimated_due_date))throw Error("Use YYYY-MM-DD, LATE, or JUNE/JULY for due date.");
 for(const k of ["actual_calving_date","bull_purchase_date"])if(p[k]&&(!R.validDate(p[k])||p[k]>R.today()))throw Error("Check "+fieldsLabels[k]+".");
 if(p.bull_purchase_price&&!/^\d{1,9}(\.\d{1,2})?$/.test(p.bull_purchase_price))throw Error("Enter a nonnegative price with up to two decimal places.");
 return p
}
function cleanId(v){v=text(v).trim().toUpperCase();if(!v||v.length>80||v.startsWith("HIST-")||v.startsWith("CALF-"))throw Error("Enter a valid animal ID; HIST- and CALF- are reserved.");return v}
function assertNew(owner,id,seen){const k=R.key(owner,id);if(seen.has(k)||rows().some(r=>R.rowKey(r)===k))throw Error(owner+" "+id+" already exists or is queued. Choose a unique ID.");seen.add(k)}
async function handleForm(form){const d=fdata(form),kind=form.dataset.form;
 if(kind==="configure"){let key=text(d.key).trim();if(!R.safeKey(key))throw Error("That is not a publishable or anon key. Do not use a secret key.");localStorage.setItem("4u-public-key",key);api=new R.Api(BASE,key);render();return}
 if(kind==="login"){await unlock(d.email,d.password);return}
 if(kind==="reauth"){
 if(busy||writing)throw Error("Wait for the current sync.");busy=true;
 try{const session=await api.login(vault.email,d.password);if(session.uid!==state.uid)throw Error("This is not the original account.");const n={...state,session};const key=await R.derive(d.password,vault.salt);const expected=vault.rev;const env=await R.encrypt(n,key,vault.email,vault.salt,expected+1);await R.writeVault(env,expected);vault.key=key;vault.rev=expected+1;state=n;toast("Reconnected.");render()}finally{busy=false}
 void sync(true);return
 }
 if(kind==="quick_load"){quickLoad(d);return}
 if(kind==="quick_preview"){quickPreview(form,d);return}
 if(kind==="quick_commit"){await quickCommit(d);return}
 if(kind==="calf_crop"){await saveCropForm(form,d);return}
 if(kind==="notebook_draft"){await saveNotebook();toast("Notebook photos and list saved on this phone.");render();return}
 if(kind==="notebook_move"){if(!d.confirm)throw Error("Confirm the reviewed list.");await queueMoves(new FormData(form).getAll("move_target").map(v=>JSON.parse(v)),d.date,text(d.pasture).trim(),text(d.notes).trim());return}
 if(kind==="move_group"){let targets=new FormData(form).getAll("move_target").map(v=>JSON.parse(v));if(!d.confirm)throw Error("Confirm movement.");await queueMoves(targets,d.date,text(d.pasture).trim(),text(d.notes).trim());return}
 let target=form.dataset.target?JSON.parse(form.dataset.target):null,r=target?rowByKey(R.rowKey(target)):null;
 if(kind==="create"){let id=cleanId(d.animal_id);assertNew(d.owner,id,new Set());if(d.tag_color&&R.TAGS[d.owner]&&d.tag_color!==R.TAGS[d.owner])throw Error(d.owner+" uses tag color "+R.TAGS[d.owner]+". Choose automatic or that color.");await queue({type:kind,target:{owner:d.owner,animal_id:id},tag_color:d.tag_color||R.TAGS[d.owner]||"",fields:cleanFields(d)});return}
 if(!r||!target)throw Error("The animal is no longer available.");
 if(kind==="pasture_move"){await queueMoves([target],d.date,text(d.pasture).trim(),text(d.notes).trim());return}
 if(kind==="calf_treatment"){
  if(text(r.record.animal_type).toLowerCase()!=="calf"||!d.confirm)throw Error("Choose an active calf and confirm treatment.");
  const treatment=readTreatment(form,"single",r.record.birth_date);
  if(!treatment)throw Error("Select at least one treatment.");
  await queue({type:kind,target,...treatment});return;
 }
 if(kind==="edit"){let p=cleanFields(d,r.record);if(!Object.keys(p).length){toast("No changes to save.");return}await queue({type:kind,target,fields:p});return}
 if(kind==="birth"){
  const calves=[],seen=new Set(),dependentTreatments=[],birthCounts=new Map();
  for(const card of form.querySelectorAll("[data-calf]")){
   const get=prefix=>card.querySelector('[name^="'+prefix+'_"]').value;
   const owner=get("cowner"),requested=text(get("cid")).trim().toUpperCase(),birth_date=get("cdate"),slot=Number(get("cslot"));
   if(!R.validDate(birth_date)||birth_date>R.today())throw Error("Enter valid birth dates.");
   const auto=!requested||(owner===r.owner&&requested===text(r.animal_id).trim().toUpperCase());
   const year=birth_date.slice(0,4);
   if(!birthCounts.has(year))birthCounts.set(year,R.recordedDamBirthCount(rows(),r,birth_date));
   if(auto&&owner!==r.owner)throw Error("Same-as-dam tagging requires the dam’s owner. For a different owner, enter a different tag.");
   if(auto&&slot!==birthCounts.get(year)+1)throw Error("Review saved births. Use the next calf number only for an actual additional calf of this dam and year.");
   const animal_id=auto?R.automaticCalfId(r,birth_date,slot):cleanId(requested);
   assertNew(owner,animal_id,seen);birthCounts.set(year,birthCounts.get(year)+1);
   const suffix=card.querySelector('[name^="cid_"]').name.slice(4);
   const treatment=readTreatment(card,suffix,birth_date);
   if(treatment)dependentTreatments.push({owner,animal_id,...treatment});
   calves.push({owner,animal_id,birth_date,birth_sex:get("csex"),birth_color:get("ccolor"),birth_calving_ease:get("cease").trim(),pasture:get("cpasture").trim(),birth_notes:get("cnotes").trim()});
  }
  if(!calves.length)throw Error("Add at least one calf.");
  await queue({type:kind,target,calves},dependentTreatments);return;
 }

 if(!R.validDate(d.date)||(kind!=="bull_turnout"&&d.date>R.today()))throw Error("Check the date.");
 if(kind==="sale"&&d.price&&!/^\d{1,9}(\.\d{1,2})?$/.test(d.price))throw Error("Enter a valid sale price.");
 if(kind==="bull_turnout"&&(!d.pasture.trim()||d.status==="Completed"&&d.date>R.today()))throw Error("Enter a pasture and valid turnout date.");
 const op={type:kind,target,date:d.date,notes:text(d.notes).trim()};
 if(kind==="sale")Object.assign(op,{price:text(d.price).trim(),buyer:text(d.buyer).trim()});
 if(kind==="death")op.reason=text(d.reason).trim();
 if(kind==="bull_turnout")Object.assign(op,{pasture:d.pasture.trim(),status:d.status,update_pasture:d.update_pasture==="on"});
 await queue(op);
}
root.addEventListener("submit",async e=>{let form=e.target;if(!form.dataset.form)return;e.preventDefault();let btn=form.querySelector("button[type=submit]");if(btn?.disabled)return;if(btn)btn.disabled=true;try{await handleForm(form)}catch(err){if($("auth_error"))$("auth_error").innerHTML='<p class="notice error">'+authError(err)+'</p>';toast(err.message||"Could not save.");if(btn)btn.disabled=false}});
document.addEventListener("input",e=>{if(["search","filter_owner","filter_status"].includes(e.target.id))filterList();if(e.target.id==="move_search")filterMoves();if(e.target.id==="crop_search"){cropFilters.page=0;cropView()}});
document.addEventListener("change",e=>{if(["filter_owner","filter_status","treatment_year"].includes(e.target.id))filterList();if(["crop_year","crop_owner"].includes(e.target.id)){cropFilters.page=0;cropView()}if(["move_owner","move_from"].includes(e.target.id))filterMoves();if(["report_pasture","report_owner"].includes(e.target.id))pastureReportView()});
document.addEventListener("click",async e=>{
 const b=e.target.closest("[data-action]");if(!b)return;const a=b.dataset.action;
 if(a==="go"){let v=b.dataset.view;if(["detail","edit","birth","sale","death","turnout","move","treatment"].includes(v))navigate(v,selection);else navigate(v);return}
 if(["notebook_scan","notebook_review","notebook_clear","pasture_report_csv"].includes(a)){
  if(b.disabled)return;b.disabled=true;
  try{
   if(a==="notebook_scan")await scanNotebook();
   if(a==="notebook_review"){await saveNotebook();R.notebookMatch(rows(),state.notebook.text,state.notebook.scope);navigate("notebook_review")}
   if(a==="notebook_clear"&&confirm("Clear notebook photos and unsaved tag text? Saved cattle movements will not be removed.")){if(busy||writing)throw Error("Wait for sync.");await saveState({...state,notebook:{photos:[],text:"",scope:"Mixed owners"}});render()}
   if(a==="pasture_report_csv")pastureCsv();
  }catch(err){toast(err.message||"Notebook action not completed. Draft retained.");if(a==="notebook_scan"&&route==="notebook")render()}
  finally{b.disabled=false}return;
 }
 if(a==="crop_open"){cropSelection=b.dataset.crop;navigate("crop_detail");return}
 if(a==="crop_prev"||a==="crop_next"){cropFilters.page+=a==="crop_next"?1:-1;cropView();return}
 if(a==="crop_animal"){lastRoute="crop";navigate(b.dataset.mode,b.dataset.key);return}
 if(a==="qe_all"){for(const c of root.querySelectorAll('input[name="qe_pick"]'))c.checked=true;return}
 if(a==="move_all"){for(const c of root.querySelectorAll('input[name="move_target"]'))c.checked=true;return}
 if(a==="animal"){lastRoute=route;const mode=b.dataset.mode;navigate(mode,b.dataset.key);return}
 if(a==="newbull"){navigate("create","newbull");return}
 if(a==="sync"){void sync(true);return}
 if(a==="lock"){if(busy||writing){toast("Wait for sync to finish before locking.");return}state=null;vault=null;syncError="";route="home";render();return}
 if(a==="add_calf"){if($("calf_cards").children.length>=20){toast("Maximum 20 calves per entry.");return}$("calf_cards").insertAdjacentHTML("beforeend",calfCard(++calfSeq,rowByKey(selection)));return}
 if(a==="remove_calf"){if($("calf_cards").children.length<=1){toast("Keep at least one calf.");return}b.closest("[data-calf]").remove();return}
 if(a==="export"){const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),username:state.username,queue:state.queue},null,2)],{type:"application/json"});const u=URL.createObjectURL(blob),link=document.createElement("a");link.href=u;link.download="4U_Ranch_pending_"+R.today()+".json";link.click();setTimeout(()=>URL.revokeObjectURL(u),1000);return}
 if(a==="discard"&&state.blocked&&!busy&&!writing){const ids=R.dependentIds(state.queue,state.blocked.op_id);if(!confirm("Discard "+ids.size+" rejected or dependent pending entr"+(ids.size===1?"y":"ies")+" from this phone? Export first if you need to recover the details. This does not delete cloud cattle."))return;
 try{await saveState({...state,queue:state.queue.filter(op=>!ids.has(op.op_id)),blocked:null});render();void sync()}catch(err){toast(err.message)}}
});
window.addEventListener("online",()=>{connection="unknown";setConnection();void sync()});
window.addEventListener("offline",()=>{connection="offline";setConnection()});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")void sync()});
setInterval(()=>{if(state&&document.visibilityState==="visible"&&!busy&&!state.blocked)void sync()},45000);
try{const key=cfg.key||localStorage.getItem("4u-public-key")||"";if(R.safeKey(key))api=new R.Api(BASE,key)}catch{}
if("serviceWorker"in navigator){navigator.serviceWorker.addEventListener("controllerchange",setConnection);navigator.serviceWorker.register("./sw.js").catch(()=>toast("Offline app installation could not be confirmed. Connect and reload before working offline."))}
render();
