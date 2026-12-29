/* 4U Ranch: offline queue, server reconciliation, and encrypted device storage. */
(function(root){
"use strict";
const OWNERS=["DUANE","DARRICK","DUSTIN","DEVIN","DARRON","ROSELYNN","KATHRYNN","EVELYNN","Main Herd"];
const TAGS={DUANE:"W",DARRICK:"G",DUSTIN:"Y",DEVIN:"O",DARRON:"R",ROSELYNN:"B",KATHRYNN:"TEAL",EVELYNN:"P"};
const COLORS=["","BLACK","RED","BWF","BB","RWF","RB","BBZ","RBZ"];
const FIELDS=["days_bred","breeding_status","estimated_due_date","actual_calving_date","calving_ease","dam","calf_sex","calf_color","cow_color","cow_year","animal_type","comments","pasture","bull_from","bull_purchase_date","bull_purchase_price"];
const clone=x=>JSON.parse(JSON.stringify(x));
const SALE_PRIVATE_FIELDS=new Set(["sale_date","sale_price","sale_buyer","sale_notes"]);
const maySeeSales=(owner,username,admin=false)=>admin===true||(OWNERS.slice(0,-1).some(v=>v.toLowerCase()===String(username??"").trim().toLowerCase())&&String(owner??"").trim().toLowerCase()===String(username??"").trim().toLowerCase());
function maskSales(value){if(Array.isArray(value))return value.map(maskSales);if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,SALE_PRIVATE_FIELDS.has(k)?"":maskSales(v)]));return value}
function privateSalesRows(rows,username,admin=false){return rows.map(r=>maySeeSales(r.owner,username,admin)?r:{...r,record:maskSales(r.record||{})})}

const key=(o,i)=>JSON.stringify([String(o??"").trim().toLowerCase(),String(i??"").trim().toLowerCase()]);
const rowKey=r=>key(r.owner,r.animal_id);
const status=r=>r.record.herd_status||"Active";
const today=()=>{let d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
const validDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||"")&&v>="1901-01-01"&&!Number.isNaN(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
const target=r=>({owner:r.owner,animal_id:r.animal_id,version:r.updated_at??null});
const tag=r=>TAGS[r.owner]||r.record.tag_color||"";
const sort=(a,b)=>a.owner.localeCompare(b.owner)||String(a.animal_id).localeCompare(b.animal_id,undefined,{numeric:true,sensitivity:"base"});
function safeKey(s){if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(s))return true;try{let p=s.split(".");return p.length===3&&JSON.parse(atob(p[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon"}catch{return false}}
function normalizeRow(r){return {id:r.id,owner:r.owner,animal_id:r.animal_id,updated_at:r.updated_at??null,record:{...(r.record||{}),owner:r.owner,animal_id:r.animal_id,tag_color:TAGS[r.owner]||r.record?.tag_color||""}}}
function project(base,queue){
 const map=new Map(base.map(r=>[rowKey(r),normalizeRow(r)]));
 for(const op of queue){
  const k=rowKey(op.target), marker="@"+op.op_id, row=map.get(k);
  const mark=(r,fields)=>({...r,updated_at:marker,record:{...r.record,...fields},pending:true});
  if(op.type==="create"){
   if(!row)map.set(k,mark({id:marker,owner:op.target.owner,animal_id:op.target.animal_id,record:{owner:op.target.owner,animal_id:op.target.animal_id,tag_color:TAGS[op.target.owner]||op.tag_color||"",herd_status:"Active"}},op.fields));
   continue;
  }
  if(!row)continue;
  if(op.type==="edit")map.set(k,mark(row,op.fields));
  if(op.type==="sale")map.set(k,mark(row,{herd_status:"Sold",sale_date:op.date,sale_price:op.price,sale_buyer:op.buyer,sale_notes:op.notes}));
  if(op.type==="death")map.set(k,mark(row,{herd_status:"Deceased",death_date:op.date,death_reason:op.reason,death_notes:op.notes}));
  if(op.type==="calf_treatment"){
   let history=row.record.health_events;
   if(typeof history==="string"){try{history=JSON.parse(history)}catch{history=[]}}
   history=Array.isArray(history)?clone(history):[];
   for(const [i,product] of (op.products||[]).entries())history.push({health_date:op.date,health_kind:"Treatment",product,reason:op.reason,dose:"",withdrawal_date:"",followup_date:"",notes:op.notes,event_id:op.op_id+"-"+i});
   map.set(k,mark(row,{health_events:history}));
  }
  if(op.type==="pasture_move"){
   let history=row.record.pasture_movements;
   if(typeof history==="string"){try{history=JSON.parse(history)}catch{history=[]}}
   history=Array.isArray(history)?clone(history):[];
   history.push({movement_date:op.date,from_pasture:row.record.pasture||"",to_pasture:op.pasture,notes:op.notes,event_id:op.op_id.replace(/-/g,"")});
   map.set(k,mark(row,{pasture:op.pasture,pasture_movements:history}));
  }
  if(op.type==="bull_turnout"){
   const events=Array.isArray(row.record.bull_turnouts)?clone(row.record.bull_turnouts):[];
   const found=events.find(e=>e.turnout_date===op.date&&String(e.turnout_pasture).toLowerCase()===op.pasture.toLowerCase()&&e.turnout_status==="Planned");
   if(found&&op.status==="Completed"){found.turnout_status="Completed";if(op.notes)found.turnout_notes=op.notes;}
   else events.push({turnout_date:op.date,turnout_pasture:op.pasture,turnout_status:op.status,turnout_notes:op.notes});
   map.set(k,mark(row,{bull_turnouts:events,...(op.status==="Completed"&&op.update_pasture&&!events.some(e=>e.turnout_status==="Completed"&&e.turnout_date>op.date)?{pasture:op.pasture}:{})}));
  }
  if(op.type==="birth"){
   let dam=row;
   for(const c of op.calves){
    const ck=rowKey(c);if(!map.has(ck))map.set(ck,mark({id:marker,owner:c.owner,animal_id:c.animal_id,record:{owner:c.owner,animal_id:c.animal_id,tag_color:TAGS[c.owner]||"",animal_type:"Calf",herd_status:"Active",dam:(tag(dam)||dam.owner+":")+" "+dam.animal_id,birth_sync_status:"Pending",birth_dam_owner:dam.owner,birth_dam_id:dam.animal_id,cow_year:c.birth_date.slice(2,4),cow_color:c.birth_color}},c));
    const due=Date.parse(dam.record.estimated_due_date||""),born=Date.parse(c.birth_date),later=dam.record.breeding_status==="Bred"&&due-born>90*86400000;
    dam=mark(dam,!later&&(!validDate(dam.record.actual_calving_date)||c.birth_date>=dam.record.actual_calving_date)?{actual_calving_date:c.birth_date,breeding_status:"Calved",calf_sex:c.birth_sex,calf_color:c.birth_color,calving_ease:c.birth_calving_ease}:{});
   }map.set(k,dam);
  }
 }
 return [...map.values()].sort(sort);
}
function reconcile(state,op,receipt){
 if(receipt.op_id!==op.op_id||!Array.isArray(receipt.rows)||!receipt.rows.length)throw Error("Invalid server receipt; entry retained.");
 if(state.queue[0]?.op_id!==op.op_id)throw Error("Queue changed; entry retained.");
 const next=clone(state),map=new Map(next.rows.map(r=>[rowKey(r),r]));
 for(const r of receipt.rows){if(!r.owner||!r.animal_id||!r.updated_at)throw Error("Incomplete server receipt; entry retained.");map.set(rowKey(r),normalizeRow(r));}
 next.rows=[...map.values()];next.queue.shift();
 for(const later of next.queue){
  if(later.target.version==="@"+op.op_id){
   const row=receipt.rows.find(r=>rowKey(r)===rowKey(later.target));
   if(!row)throw Error("Missing dependent animal in receipt; entry retained.");
   later.target.version=row.updated_at;
  }
 }
 next.blocked=null;return next;
}
function dependentIds(queue,rootId){
 const ids=new Set([rootId]);let changed=true;
 while(changed){changed=false;for(const op of queue){if(typeof op.target.version==="string"&&op.target.version.startsWith("@")&&ids.has(op.target.version.slice(1))&&!ids.has(op.op_id)){ids.add(op.op_id);changed=true}}}return ids;
}
const NOTEBOOK_COLORS={G:"DARRICK",GREEN:"DARRICK",W:"DUANE",WHITE:"DUANE",Y:"DUSTIN",YELLOW:"DUSTIN",O:"DEVIN",ORANGE:"DEVIN",R:"DARRON",RED:"DARRON",B:"ROSELYNN",BLUE:"ROSELYNN",TEAL:"KATHRYNN",P:"EVELYNN",PURPLE:"EVELYNN"};
const notebookOwner=v=>NOTEBOOK_COLORS[String(v).trim().toUpperCase()]||String(v).trim().toUpperCase();
function notebookMatch(rows,raw,scope){
 const lines=String(raw||"").split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
 if(lines.length>250)throw Error("Use no more than 250 notebook lines.");
 const found=[],review=[],seen=new Set();
 for(const line of lines){
  const parts=line.split("|"),owner=parts.length===2?notebookOwner(parts[0]):scope==="Mixed owners"?"":notebookOwner(scope);
  const id=parts.at(-1).trim().toUpperCase();let result="",matches=[];
  if(parts.length>2||!id||line.includes("?"))result="Unreadable / invalid";
  else if(!owner)result="Add owner or color";
  else if(scope!=="Mixed owners"&&owner!==notebookOwner(scope))result="Owner does not match selected herd";
  else{
   matches=rows.filter(r=>key(r.owner,r.animal_id)===key(owner,id));
   if(matches.length>1)result="Ambiguous database match";
   else if(!matches.length)result="Tag not found";
   else if(status(matches[0])!=="Active")result="Not active";
   else if(seen.has(rowKey(matches[0])))result="Duplicate line";
   else{result="Matched";seen.add(rowKey(matches[0]));found.push(matches[0])}
  }
  review.push({line,owner,id,pasture:matches.length===1?matches[0].record.pasture||"": "",result});
 }
 return {found,review,unresolved:review.filter(r=>!["Matched","Duplicate line"].includes(r.result)).length};
}
function pastureReport(rows,pasture,owner){
 return rows.filter(r=>status(r)==="Active"&&(pasture==="All pastures"||(r.record.pasture||"(Not assigned)")===pasture)&&(owner==="All owners"||r.owner===owner)).sort((a,b)=>(a.record.pasture||"").localeCompare(b.record.pasture||"")||sort(a,b));
}

class ApiError extends Error{constructor(message,status,code){super(message);this.status=status;this.code=code}}
class Api{
 constructor(url,key){this.url=url.replace(/\/$/,"");this.key=key;if(!safeKey(key))throw Error("Use only the Supabase publishable or legacy anon key.")}
 async request(path,body,token,timeout=22000){
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),timeout);
  try{let r=await fetch(this.url+path,{method:"POST",headers:{"apikey":this.key,"Content-Type":"application/json",...(token?{"Authorization":"Bearer "+token}:{})},body:JSON.stringify(body),signal:ac.signal,cache:"no-store"});let data;try{data=await r.json()}catch{throw new ApiError("Server did not return a readable response.",r.status)}
   if(!r.ok)throw new ApiError(data.message||data.error_description||data.msg||"Server request failed.",r.status,data.code);return data;
  }catch(e){if(e instanceof ApiError)throw e;throw new ApiError("No reliable connection to the ranch database. Saved changes remain on this device.",0)}
  finally{clearTimeout(timer)}
 }
 async login(email,password){return this.session(await this.request("/auth/v1/token?grant_type=password",{email,password}))}
 async refresh(refresh_token){return this.session(await this.request("/auth/v1/token?grant_type=refresh_token",{refresh_token}))}
 session(data){if(!data.access_token||!data.refresh_token||!data.user?.id)throw Error("Sign-in was not confirmed.");return {token:data.access_token,refresh:data.refresh_token,expires:Number(data.expires_at)||Math.floor(Date.now()/1000)+(Number(data.expires_in)||3600),uid:data.user.id}}
 async list(token){let rows=[],after=0,username="",saleAdmin=null;for(let page=0;page<2000;page++){const x=await this.request("/rest/v1/rpc/ranch_offline_list",{p_after:after,p_limit:500},token);if(!Array.isArray(x.rows)||!x.username)throw Error("Unrecognized cattle response.");username=x.username;saleAdmin=saleAdmin===null?x.sale_admin===true:saleAdmin&&x.sale_admin===true;rows.push(...x.rows.map(normalizeRow));if(x.rows.length<500)return {username,saleAdmin,rows:privateSalesRows(rows,username,saleAdmin)};const last=x.rows.at(-1).id;if(!(last>after))throw Error("Cattle list did not advance.");after=last;}throw Error("Too many pages; download incomplete.")}

 scanNotebook(token,image){return this.request("/functions/v1/ranch-notebook-scan",{image},token,95000)}
 commit(token,op){return this.request("/rest/v1/rpc/ranch_offline_commit",{p_operation:op},token)}
}
const b64=u=>{let s="";for(let n=0;n<u.length;n+=8192)s+=String.fromCharCode(...u.subarray(n,n+8192));return btoa(s)};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const random=n=>crypto.getRandomValues(new Uint8Array(n));
async function derive(password,salt){const base=await crypto.subtle.importKey("raw",new TextEncoder().encode(password),"PBKDF2",false,["deriveKey"]);return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:310000,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"])}
async function encrypt(data,k,email,salt,rev){const iv=random(12),cipher=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:new TextEncoder().encode(email)},k,new TextEncoder().encode(JSON.stringify(data)));return {email,salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(cipher)),rev}}
async function decrypt(env,k){const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(env.iv),additionalData:new TextEncoder().encode(env.email)},k,unb64(env.data));return JSON.parse(new TextDecoder().decode(bytes))}
const database=()=>new Promise((res,rej)=>{const req=indexedDB.open("4u-ranch-field-vault-v1",1);req.onupgradeneeded=()=>req.result.createObjectStore("vaults",{keyPath:"email"});req.onsuccess=()=>res(req.result);req.onerror=()=>rej(Error("Device storage is unavailable."))});
async function readVault(email){const db=await database();return new Promise((res,rej)=>{const req=db.transaction("vaults").objectStore("vaults").get(email);req.onsuccess=()=>{db.close();res(req.result||null)};req.onerror=()=>{db.close();rej(Error("Could not read device storage."))}})}
async function writeVault(env,expected){const db=await database();return new Promise((res,rej)=>{const tx=db.transaction("vaults","readwrite"),store=tx.objectStore("vaults"),req=store.get(env.email);let mismatch=false;
 req.onsuccess=()=>{if((req.result?.rev??0)!==expected){mismatch=true;tx.abort()}else store.put(env)};
 tx.oncomplete=()=>{db.close();res()};tx.onabort=tx.onerror=()=>{db.close();rej(Error(mismatch?"Another open ranch window changed device storage. Close this window and reopen the app.":"Device storage is full or unavailable; change not saved."))}})}
root.Ranch={notebookMatch,pastureReport,OWNERS,TAGS,COLORS,FIELDS,clone,maySeeSales,privateSalesRows,key,rowKey,status,today,validDate,target,tag,sort,safeKey,normalizeRow,project,reconcile,dependentIds,Api,ApiError,b64,unb64,random,derive,encrypt,decrypt,readVault,writeVault};
if(typeof module!=="undefined")module.exports=root.Ranch;
})(typeof window!=="undefined"?window:globalThis);
