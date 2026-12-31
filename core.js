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
// Historical identities keep their real ear tag; the storage ID is only for synchronization.
function archiveInfo(r){
 const k=String(r.animal_id??"").trim().toUpperCase(),st=r.record?.herd_status;
 if(!k.startsWith("HIST-")||!["Historical Only","Sold"].includes(st))return null;
 for(const snap of historyList(r.record?.annual_history).slice().reverse()){
  const year=cropText(snap.season_year),code=cropText(snap.tag_color).toUpperCase(),id=cropText(snap.animal_id).toUpperCase();
  if(/^\d{4}$/.test(year)&&["G","W","Y","O","R","B","TEAL","P"].includes(code)&&id&&k==="HIST-"+year+"-"+code+"-"+id)return {year,code,id};
 }
 return null;
}
function automaticCalfId(dam,born,slot){
 const id=String(dam.animal_id??"").trim().toUpperCase(),code=TAGS[dam.owner]||"MAIN";
 if(!id||!validDate(born)||!Number.isInteger(slot)||slot<1||slot>25)throw Error("Choose a valid calf date and number 1–25.");
 const result="CALF-"+born.slice(0,4)+"-"+code+"-"+id+"-"+slot;
 if(result.length>80)throw Error("Dam ID too long for automatic tagging. Enter a different calf tag.");
 return result;
}
function calfInfo(r){
 const id=String(r.animal_id??"").toUpperCase(),d=r.record||{},slot=Number(id.split("-").at(-1));
 if(!id.startsWith("CALF-")||!d.birth_dam_id||d.birth_dam_owner!==r.owner||!validDate(d.birth_date)||!Number.isInteger(slot)||slot<1||slot>25)return null;
 try{if(id!==automaticCalfId({owner:d.birth_dam_owner,animal_id:d.birth_dam_id},d.birth_date,slot))return null}catch{return null}
 return {id:String(d.birth_dam_id),year:d.birth_date.slice(0,4),slot};
}
const displayId=r=>archiveInfo(r)?.id||calfInfo(r)?.id||String(r.animal_id??"");
const displayLabel=r=>{const c=calfInfo(r);return c?c.id+" ("+c.year+" calf "+c.slot+")":displayId(r)};
function recordedDamBirthCount(records,dam,born){
 const seen=new Set(),year=born.slice(0,4);
 for(const r of records){const b=r.record||{};if(validDate(b.birth_date)&&b.birth_date.slice(0,4)===year&&key(b.birth_dam_owner,b.birth_dam_id)===rowKey(dam))seen.add(b.birth_event_id||rowKey(r));}
 for(const e of historyList(dam.record.calving_events)){if(validDate(e.birth_date)&&e.birth_date.slice(0,4)===year)seen.add(e.birth_event_id||key(e.calf_owner||dam.owner,e.calf_id));}
 return seen.size;
}
const tag=r=>archiveInfo(r)?.code||TAGS[r.owner]||r.record?.tag_color||"";
const sort=(a,b)=>a.owner.localeCompare(b.owner)||displayId(a).localeCompare(displayId(b),undefined,{numeric:true,sensitivity:"base"});
function safeKey(s){if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(s))return true;try{let p=s.split(".");return p.length===3&&JSON.parse(atob(p[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon"}catch{return false}}
function normalizeRow(r){return {id:r.id,owner:r.owner,animal_id:r.animal_id,updated_at:r.updated_at??null,record:{...(r.record||{}),owner:r.owner,animal_id:r.animal_id,tag_color:tag(r)}}}
// Calf crop: match the website's birth/event/annual-history identities.
// Never infer a birth year from a due date or the cow's year.
const CROP_DISPOSITIONS=["Not decided","Sold","Keep as replacement heifer","Retained / other","Deceased"];
const cropText=v=>v==null||["nan","nat","none"].includes(String(v).trim().toLowerCase())?"":String(v).trim();
function historyList(v){if(typeof v==="string"){try{v=JSON.parse(v)}catch{return []}}return Array.isArray(v)?v.filter(x=>x&&typeof x==="object"&&!Array.isArray(x)):[]}
function cropSex(v){let s=cropText(v).toLowerCase().replace(/\s+/g," ");return ["h","heifer","heifer calf","f","female","female calf"].includes(s)?"Heifer":["b","bull","bull calf","m","male","male calf"].includes(s)?"Bull":""}
function cropYear(born,season){born=cropText(born);season=cropText(season);return validDate(born)?born.slice(0,4):/^\d{4}$/.test(season)&&+season>=1901?season:"No year recorded"}
function cropOwner(v){let o=cropText(v);return OWNERS.find(x=>x.toUpperCase()===o.toUpperCase())||(o.toUpperCase()==="MAINHERD"?"Main Herd":o)}
function cropSnapshot(rec){
 const actual=cropText(rec.actual_calving_date),due=cropText(rec.estimated_due_date);
 const a=validDate(actual)?actual:"",b=validDate(due)?due:"",d=cropText(rec.breeding_status).toLowerCase()==="bred"?(b||a):(a||b);
 const yr=d?d.slice(0,4):cropText(rec.season_import_year);
 if(!/^\d{4}$/.test(yr)||+yr<1901)return historyList(rec.annual_history);
 const snap={season_year:+yr};
 for(const field of ["owner","tag_color","animal_id","breeding_status","days_bred","estimated_due_date","actual_calving_date","calving_ease","calf_sex","calf_color","pasture","comments"])snap[field]=cropText(rec[field]);
 const hist=historyList(rec.annual_history),previous=hist.slice().reverse().find(x=>cropText(x.season_year)===yr);
 if(previous&&Object.keys(snap).every(k=>cropText(previous[k])===cropText(snap[k])))return hist;
 return [...hist,{...snap,archive_source:"Before pending offline calving"}];
}
function cropRows(records){
 const byIdentity=new Map(),byBare=new Map(),aliases={...Object.fromEntries(Object.entries(TAGS).map(([o,t])=>[t,o]))};
 const add=(map,k,r)=>{if(!map.has(k))map.set(k,[]);map.get(k).push(r)};
 for(const r of records){add(byIdentity,rowKey(r),r);add(byBare,cropText(r.animal_id).toLowerCase(),r);aliases[r.owner.toUpperCase()]=r.owner}
 const prefixes=Object.keys(aliases).sort((a,b)=>b.length-a.length),codes=Object.values(TAGS).sort((a,b)=>b.length-a.length);
 const parents=new Map();
 for(const r of records){
  const ref=cropText(r.record.dam),up=ref.toUpperCase();if(!ref)continue;
  let found=null;
  for(const p of prefixes){if(!up.startsWith(p))continue;const suffix=up.slice(p.length);if(!/^(?:\s*[:\-]\s*|\s+)/.test(suffix))continue;found=byIdentity.get(key(aliases[p],suffix.replace(/^(?:\s*[:\-]\s*|\s+)/,"")))||[];break}
  if(found===null){found=[...(byBare.get(ref.toLowerCase())||[])];for(const p of codes)if(up.startsWith(p)&&/^\d/.test(up.slice(p.length)))found.push(...(byIdentity.get(key(aliases[p],up.slice(p.length)))||[]));found=[...new Set(found)]}
  if(found.length===1&&rowKey(found[0])!==rowKey(r))parents.set(rowKey(r),found[0]);
 }
 // Reject cyclic lineage references, without hiding valid individual birth records.
 for(const r of records){let cur=rowKey(r),seen=new Set();while(parents.has(cur)){if(seen.has(cur)){let cycle=cur;do{let next=rowKey(parents.get(cycle));parents.delete(cycle);cycle=next}while(cycle!==cur&&parents.has(cycle));break}seen.add(cur);cur=rowKey(parents.get(cur))}}
 const explicit=[],eventIndex=new Map(),calfIndex=new Map(),covered=new Set(),explicitDams=new Set();
 const damRef=r=>(tag(r)||r.owner+":")+" "+r.animal_id;
 function make(mom,born,sex,color,pasture,source,fallback={},season="",ease=""){
  const owner=mom?mom.owner:cropOwner(fallback.birth_dam_owner)||cropOwner(fallback.owner);
  const aid=mom?mom.animal_id:cropText(fallback.birth_dam_id);
  return {year:cropYear(born,season),owner,tag:mom?tag(mom):(aid&&cropText(fallback.birth_dam_owner)?TAGS[owner]||"":""),animal_id:aid,dam:mom?damRef(mom):cropText(fallback.dam)||(aid?((TAGS[owner]||owner)+" "+aid):""),birth_date:cropText(born),sex:cropSex(sex),color:cropText(color),pasture:cropText(pasture),source,ease:cropText(ease),refs:[],automatic:"",calf:null};
 }
 function ref(r,k,kind,born,sex,provisional=false){return {row:r,key:k,kind,birth_date:cropText(born),sex:cropSex(sex),provisional}}
 function addExplicit(row,mom,eid,co,ci,storage,individual=null){
  if(storage)row.refs.push(storage);row.calf=individual;
  if(individual&&["Sold","Deceased"].includes(status(individual)))row.automatic=status(individual);
  const ck=co&&ci&&validDate(row.birth_date)?JSON.stringify([key(co,ci),row.birth_date]):"";
  let pos=eid?eventIndex.get(eid):undefined;if(pos===undefined&&ck)pos=calfIndex.get(ck);
  if(pos===undefined){pos=explicit.length;explicit.push(row)}else{
   const old=explicit[pos];for(const x of row.refs)if(!old.refs.some(y=>rowKey(y.row)===rowKey(x.row)&&y.key===x.key))old.refs.push(x);
   if(!old.calf)old.calf=row.calf;if(!old.automatic)old.automatic=row.automatic;
   if(!validDate(old.birth_date)&&validDate(row.birth_date)){old.birth_date=row.birth_date;old.year=row.year}
   if(!old.sex)old.sex=row.sex;
   if(!old.animal_id&&row.animal_id)for(const f of ["owner","tag","animal_id","dam"])old[f]=row[f];
   for(const f of ["color","pasture","ease"])if(!old[f])old[f]=row[f];
  }
  if(eid)eventIndex.set(eid,pos);if(ck)calfIndex.set(ck,pos);
  if(mom){let m=rowKey(mom);explicitDams.add(m);if(explicit[pos].year!=="No year recorded")covered.add(JSON.stringify([m,explicit[pos].year]))}
 }
 for(const r of records){
  const c=r.record,born=cropText(c.birth_date),eid=cropText(c.birth_event_id);
  if(!born&&!eid&&!cropSex(c.birth_sex))continue;
  const qualified=byIdentity.get(key(c.birth_dam_owner,c.birth_dam_id))||[];
  const mom=qualified.length===1&&rowKey(qualified[0])!==rowKey(r)?qualified[0]:parents.get(rowKey(r));
  let row=make(mom,born,c.birth_sex,c.birth_color||c.cow_color,c.pasture,"Individual calf record",{...c,owner:r.owner},"",c.birth_calving_ease);
  addExplicit(row,mom,eid,r.owner,r.animal_id,ref(r,eid?"birth:"+eid:"birth","individual",born,c.birth_sex,!eid&&c.birth_sync_status==="Pending"&&r.pending===true),r);
 }
 for(const m of records)for(const e of historyList(m.record.calving_events)){
  const eid=cropText(e.birth_event_id),co=cropOwner(e.calf_owner)||m.owner,ci=cropText(e.calf_id);
  if(!eid&&!ci&&!validDate(cropText(e.birth_date)))continue;
  const row=make(m,e.birth_date,e.birth_sex,e.birth_color,e.pasture,"Saved birth history",{},"",e.birth_calving_ease||e.calving_ease);
  // The Python report uses json.dumps(..., ensure_ascii=False) for this fallback.
  const k=eid?"birth:"+eid:ci?"event:["+[co,ci,cropText(e.birth_date)].map(x=>JSON.stringify(x)).join(", ")+"]":"";
  addExplicit(row,m,eid,co,ci,k?ref(m,k,"event",e.birth_date,e.birth_sex):null);
 }
 const legacy=new Map();
 for(const m of records){
  const rid=rowKey(m);
  const candidates=historyList(m.record.annual_history).map(s=>[s,"Archived dam calving",s.season_year]);
  candidates.push([m.record,"Current dam calving",m.record.season_import_year]);
  for(const [s,source,season] of candidates){
   const born=cropText(s.actual_calving_date),sex=cropSex(s.calf_sex);
   if(!validDate(born)&&!sex&&cropText(s.breeding_status).toLowerCase()!=="calved")continue;
   const identity=source==="Archived dam calving"?{...m,owner:cropText(s.owner)||m.owner,animal_id:cropText(s.animal_id)||m.animal_id,record:{...m.record,tag_color:cropText(s.tag_color)||tag(m)}}:m;
   let row=make(identity,born,s.calf_sex,s.calf_color,s.pasture,source,{},season,s.calving_ease);
   if(source==="Archived dam calving"&&cropText(s.tag_color)){row.tag=cropText(s.tag_color);row.dam=row.tag+" "+row.animal_id;}
   const lk=JSON.stringify([rid,row.year]);
   if(covered.has(lk)||(row.year==="No year recorded"&&explicitDams.has(rid)))continue;
   const previous=legacy.get(lk);
   if(previous&&validDate(previous.birth_date)&&!validDate(row.birth_date)){if(!previous.sex&&row.sex){previous.sex=row.sex;previous.refs[0].sex=row.sex}continue}
   row.refs=[ref(m,"season:"+row.year,"season",born,s.calf_sex)];
   legacy.set(lk,row);
  }
 }
 const dated=new Set([...legacy].filter(([,r])=>r.year!=="No year recorded").map(([k])=>JSON.parse(k)[0]));
 const combined=explicit.concat([...legacy].filter(([k,r])=>r.year!=="No year recorded"||!dated.has(JSON.parse(k)[0])).map(([,r])=>r));
 return combined.map((r,i)=>{
  let storage=r.refs[0]||null,saved=null;
  for(const candidate of r.refs){const prev=historyList(candidate.row.record.calf_crop_records).slice().reverse().find(e=>cropText(e.crop_key)===candidate.key);if(prev){storage=candidate;saved=prev;break}}
  const disposition=cropText(saved?.disposition)||r.automatic||"Not decided";
  // An undated or ambiguous entry is visible but cannot be edited on the phone.
  const editable=!!(storage&&r.sex&&r.year!=="No year recorded"&&storage.sex===r.sex&&storage.birth_date===r.birth_date&&!storage.key.startsWith("event:"));
  const id=JSON.stringify([storage?rowKey(storage.row):null,storage?.key||"",r.year,r.birth_date,i]);
  return {...r,storage,editable,id,disposition,weight:cropText(saved?.weight_lb),weaning_date:cropText(saved?.weaning_date),replacement_year:disposition==="Keep as replacement heifer"&&r.sex==="Heifer"&&/^\d{4}$/.test(r.year)?String(+r.year+1):""};
 }).filter(r=>r.sex).sort((a,b)=>b.year.localeCompare(a.year)||a.owner.localeCompare(b.owner)||a.birth_date.localeCompare(b.birth_date)||String(a.animal_id).localeCompare(String(b.animal_id),undefined,{numeric:true}));
}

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
  if(op.type==="calf_crop"){
   const entries=historyList(row.record.calf_crop_records),old=entries.slice().reverse().find(e=>cropText(e.crop_key)===op.crop_key)||{};
   const updated={...old,crop_key:op.crop_key,crop_year:op.crop_year,disposition:op.disposition,weight_lb:op.weight_lb,weaning_date:op.weaning_date};
   map.set(k,mark(row,{calf_crop_records:[...entries.filter(e=>cropText(e.crop_key)!==op.crop_key),updated]}));
  }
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
   let dam=mark(row,{annual_history:cropSnapshot(row.record)});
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
   // A newly queued birth gets its permanent birth event ID from the server.
   // Keep later crop edits linked even if a treatment or edit is queued between them.
   if(later.type==="calf_crop"&&later.provisional_birth&&row.record?.birth_event_id){
    later.crop_key="birth:"+row.record.birth_event_id;delete later.provisional_birth;
   }
  }
 }
 for(const later of next.queue){
  if(later.type==="calf_crop"&&later.provisional_birth){
   const row=receipt.rows.find(r=>rowKey(r)===rowKey(later.target));
   if(row?.record?.birth_event_id){later.crop_key="birth:"+row.record.birth_event_id;delete later.provisional_birth;}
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
const QUICK_FIELDS=["cow_year","cow_color","animal_type","pasture","breeding_status","days_bred","estimated_due_date","dam","comments"];
const QUICK_TYPES=["","Cow","Heifer","Calf","Bull","Steer","Unknown"];
const QUICK_STATUS=["","Bred","Open","Calved","Unknown"];
const QUICK_LIMIT=250;
const quickText=v=>v==null||["nan","nat","none"].includes(String(v).trim().toLowerCase())?"":String(v).trim();
const quickCompact=v=>quickText(v).replace(/[\s:\-]+/g,"").toLowerCase();
function quickFilter(records,owner,pasture,query){
 const wanted=new Set(String(query??"").split(/[,;\n]+/).filter(v=>quickText(v)).map(quickCompact));
 return records.filter(r=>status(r)==="Active"&&(!owner||r.owner===owner)&&
  (!pasture||(r.record.pasture||"")=== (pasture==="(Not assigned)"?"":pasture))&&
  (!wanted.size||[displayId(r),tag(r)+" "+displayId(r),r.owner+" "+displayId(r),r.animal_id,displayLabel(r)].some(v=>wanted.has(quickCompact(v))))).sort(sort);
}
function quickPatch(row,proposed){
 if(!proposed||typeof proposed!=="object"||Array.isArray(proposed)||Object.keys(proposed).some(k=>!QUICK_FIELDS.includes(k)))throw Error("Quick Edit permits only the listed cattle fields.");
 const rec=row.record||{},patch={};
 for(const [k,value] of Object.entries(proposed)){
  let v=quickText(value);if(v===quickText(rec[k]))continue;
  if(v.length>(k==="comments"?4000:200))throw Error("The entered value is too long.");
  if(k==="estimated_due_date"&&v){v=v.toUpperCase();if(!["LATE","JUNE/JULY"].includes(v)&&!validDate(v))throw Error("Use YYYY-MM-DD, LATE, JUNE/JULY or blank for the due date.");}
  if(v===quickText(rec[k]))continue;
  if(k==="animal_type"&&!QUICK_TYPES.includes(v))throw Error("Choose a valid animal type.");
  if(k==="breeding_status"&&!QUICK_STATUS.includes(v))throw Error("Choose a valid breeding status.");
  patch[k]=v;
 }
 if("dam" in patch&&quickText(rec.birth_dam_id))throw Error("The registered calf’s birth dam is protected. Review its full history.");
 if("animal_type" in patch&&calfInfo(row)&&patch.animal_type!=="Calf")throw Error("Use Replacement heifers to promote calves sharing the dam's tag.");
 if(["breeding_status","days_bred","estimated_due_date"].some(k=>k in patch)&&["bull","steer","calf"].includes(quickText(patch.animal_type??rec.animal_type).toLowerCase()))throw Error("Breeding changes require a cow or heifer.");
 return patch;
}
function quickPlan(records,proposals){
 if(!Array.isArray(proposals)||!proposals.length||proposals.length>QUICK_LIMIT)throw Error("Select 1 to 250 cattle.");
 const map=new Map(records.map(r=>[rowKey(r),r])),seen=new Set(),plan=[];
 for(const p of proposals){
  const k=rowKey(p.target),r=map.get(k);
  if(seen.has(k)||!r||String(r.updated_at)!==String(p.target.version)||status(r)!=="Active")throw Error("A selected animal changed. Reload the list and review.");
  seen.add(k);
  let patch;try{patch=quickPatch(r,p.fields)}catch(e){throw Error(r.owner+" "+displayLabel(r)+": "+e.message)}
  if(Object.keys(patch).length)plan.push({target:target(r),label:r.owner+" · "+tag(r)+" "+displayLabel(r),old:Object.fromEntries(Object.keys(patch).map(k=>[k,quickText(r.record[k])])),patch});
 }
 if(!plan.length)throw Error("No changes to preview.");
 return plan;
}
// Check new dam references against actual saved identities (not duplicated
// visible calf tag numbers) and reject self, ambiguous and cyclic links.
function quickCheckDams(records,plan){
 const changed=plan.filter(p=>"dam" in p.patch&&p.patch.dam);
 if(!changed.length)return;
 const patches=new Map(plan.map(p=>[rowKey(p.target),p.patch]));
 const proposed=records.map(r=>({...r,record:{...r.record,...(patches.get(rowKey(r))||{})}}));
 const byKey=new Map(proposed.map(r=>[rowKey(r),r]));
 const aliases=Object.fromEntries(Object.entries(TAGS).map(([o,t])=>[t,o]));
 for(const r of proposed)aliases[r.owner.toUpperCase()]=r.owner;
 const prefixes=Object.keys(aliases).sort((a,b)=>b.length-a.length);
 const lookup=v=>{
  const raw=quickText(v),u=raw.toUpperCase();if(!raw)return [];
  for(const prefix of prefixes){
   if(!u.startsWith(prefix))continue;
   const rest=u.slice(prefix.length);
   if(/^(?:\s*[:\-]\s*|\s+)/.test(rest)){
    const k=key(aliases[prefix],rest.replace(/^(?:\s*[:\-]\s*|\s+)/,""));
    return byKey.has(k)?[k]:[];
   }
  }
  const matches=new Set(proposed.filter(r=>quickText(r.animal_id).toLowerCase()===raw.toLowerCase()).map(rowKey));
  for(const [owner,t] of Object.entries(TAGS))if(u.startsWith(t)&&/^\d/.test(u.slice(t.length))){const k=key(owner,u.slice(t.length));if(byKey.has(k))matches.add(k)}
  return [...matches];
 };
 for(const p of changed){
  const start=rowKey(p.target),matches=lookup(p.patch.dam);
  if(matches.length!==1||matches[0]===start)throw Error(p.label+": dam must identify one different animal.");
  const mother=byKey.get(matches[0]);
  if(["bull","steer","calf"].includes(quickText(mother.record.animal_type).toLowerCase()))throw Error(p.label+": dam must be an adult female.");
  const visited=new Set([start]);let k=matches[0];
  while(k){
   if(visited.has(k))throw Error(p.label+": circular dam relationship.");
   visited.add(k);const next=lookup(byKey.get(k)?.record?.dam);k=next.length===1?next[0]:null;
  }
 }
}

root.Ranch={QUICK_FIELDS,QUICK_TYPES,QUICK_STATUS,QUICK_LIMIT,quickFilter,quickPatch,quickPlan,quickCheckDams,archiveInfo,displayId,displayLabel,calfInfo,automaticCalfId,recordedDamBirthCount,historyList,cropRows,cropYear,cropSex,CROP_DISPOSITIONS,notebookMatch,pastureReport,OWNERS,TAGS,COLORS,FIELDS,clone,maySeeSales,privateSalesRows,key,rowKey,status,today,validDate,target,tag,sort,safeKey,normalizeRow,project,reconcile,dependentIds,Api,ApiError,b64,unb64,random,derive,encrypt,decrypt,readVault,writeVault};
if(typeof module!=="undefined")module.exports=root.Ranch;
})(typeof window!=="undefined"?window:globalThis);
