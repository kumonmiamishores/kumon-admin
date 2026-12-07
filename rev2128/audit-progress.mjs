// Read-only audit summaries. Absent or ambiguous evidence is not completion.
export function auditPopulation(rows){
 if(!Array.isArray(rows))return null;
 const groups=new Map();
 for(const row of rows){if(!row||typeof row.student_id!=='string'||!row.student_id)return null;const a=groups.get(row.student_id)||[];a.push(row);groups.set(row.student_id,a);}
 const active=[],inactive=[],unknown=[];
 for(const [id,group] of groups){if(group.length!==1){unknown.push(id);continue;}const x=group[0];if(x.attendance_active===true)active.push(x);else if(x.attendance_active===false)inactive.push(x);else unknown.push(id);}
 return {active,inactive,unknown};
}
export function auditRecurringSummary(active,rows){
 if(!Array.isArray(active)||!Array.isArray(rows))return null;
 const byStudent=new Map();for(const r of rows){const a=byStudent.get(r.student_id)||[];a.push(r);byStudent.set(r.student_id,a);}
 let verified=0,pending=0,unlinked=0,ambiguous=0;
 for(const s of active){if(s.association_verified!==true){unlinked++;continue;}const a=byStudent.get(s.student_id)||[];if(a.length>1){ambiguous++;continue;}if(a[0]?.decision==='confirmed')verified++;else pending++;}
 return {verified,pending,unlinked,ambiguous};
}
export function auditActiveScope(associations,accounting){
 const p=auditPopulation(associations);if(!p||!Array.isArray(accounting))return null;
 const index=auditUniqueRows(accounting);if(!index)return null;
 const ids=new Set(),verified=p.active.filter(x=>x.association_verified===true);let mapped=0;
 for(const row of verified){const link=index.unique.get(row.student_id);
  if(!link||link.verified!==true||String(link.parent_customer_id)!==String(row.parent_id)||!/^\d{1,30}$/.test(String(link.parent_customer_id)))continue;
  mapped++;for(const id of [link.parent_customer_id,link.student_customer_id])if(/^\d{1,30}$/.test(String(id)))ids.add(String(id));}
 return {ids:[...ids],active:p.active.length,verified:verified.length,mapped,unknown:p.unknown.length};
}

// Ambiguous records are excluded rather than silently accepting the last row.
export function auditUniqueRows(rows){
 if(!Array.isArray(rows))return null;
 const unique=new Map(),duplicates=new Set();
 for(const row of rows){
  if(!row||typeof row.student_id!=='string'||!row.student_id)return null;
  const id=row.student_id;
  if(unique.has(id)||duplicates.has(id)){unique.delete(id);duplicates.add(id);continue;}
  unique.set(id,row);
 }
 return {unique,duplicates};
}
