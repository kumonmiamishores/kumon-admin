export const normalizeID=x=>typeof x==='string' && /^\d{13}(?:_USA)?$/.test(x.trim())?x.trim().replace(/_USA$/,''):null;
const name=x=>String(x??'').trim().toLowerCase();
const subjects={Math:'M',Reading:'R',EFL:'EFL'};
export function parseDraft(d){
 if(!d||d.center!=='Miami Shores'||d.schema!=='ksis-draft-v1'||d.status!=='UNVERIFIED_DRAFT'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)||!Number.isSafeInteger(d.expected)||d.expected<1||d.expected>10000||!Array.isArray(d.rows)||d.rows.length!==d.expected)throw Error('Invalid or incomplete draft');
 return {month:d.month,rows:d.rows.map((r,i)=>{
  if(!r||!Array.isArray(r.flags)||!['subject','kumon_id','first_name','last_name','st1','st2','enroll_date','st2_end_month'].every(k=>typeof r[k]==='string'&&r[k].length<=300))throw Error('Invalid row');
  return {...r,original:{...r},index:i,checked:false};
 })};
}
export function reconcile(rows,students){
 const by=new Map(),groups=new Map(),exceptions=[];
 for(const s of students){
  if(s.retired_duplicate_of)continue;
  const id=normalizeID(s.kumon_id);if(id){if(by.has(id))throw Error('Duplicate Attendance ID');by.set(id,s);}
 }
 for(const r of rows){
  const id=normalizeID(r.kumon_id);
  if(!id||!subjects[r.subject]||!name(r.first_name)||!name(r.last_name)){exceptions.push(r);continue;}
  if(!groups.has(id))groups.set(id,[]);groups.get(id).push(r);
 }
 const matches=[];
 for(const [id,rs] of groups){
  const s=by.get(id),first=rs[0].first_name,last=rs[0].last_name;
  const conflict=rs.some(r=>name(r.first_name)!==name(first)||name(r.last_name)!==name(last))||new Set(rs.map(r=>r.subject)).size!==rs.length;
  const flagged=rs.some(r=>r.flags.length&&!r.checked);
  const namesMatch=s&&name(s.first_name)===name(first)&&name(s.last_name)===name(last);
  const baseline=s&&s.ksis_verified_at&&s.ksis_verified_kumon_id===id&&name(s.ksis_verified_first_name)===name(first)&&name(s.ksis_verified_last_name)===name(last);
  const subjectSet=[...new Set(rs.map(r=>subjects[r.subject]))].sort().join('/');
  const subjectDiff=s&&[...s.subjects].sort().join('/')!==subjectSet;
  let state=conflict?'Conflicting report rows':flagged?'Source correction required':!s?'No matching Attendance ID':!namesMatch?'Name conflict':baseline?'Verified identity':s.ksis_verified_at?'Changed verified identity':'Initial verification';
  matches.push({id,first,last,rows:rs,student:s,state,subjectSet,subjectDiff,canVerify:!conflict&&!flagged&&!!namesMatch&&!baseline,review:state!=='Verified identity'||subjectDiff||!s?.active||rs.some(r=>r.st1!=='C'||r.st2)});
 }
 return {matches,exceptions,absent:students.filter(s=>s.active&&!s.retired_duplicate_of&&(!normalizeID(s.kumon_id)||!groups.has(normalizeID(s.kumon_id))))};
}
