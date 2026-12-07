// Browser-local evidence helpers. Never confer permission or create a verified QBO link.
export function auditNamedInvoices(invoices, matches){
 if(!Array.isArray(invoices))throw Error('Invoice evidence unavailable');
 const seen=new Map();
 for(const i of invoices){
  if(!Array.isArray(i.student_fields)||!i.student_fields.some(f=>matches(f.value)))continue;
  if(i.id===null||i.id===undefined||String(i.id)==='')throw Error('Invoice identifier unavailable');
  const key=String(i.id),value=JSON.stringify(auditCanonical(i));
  if(seen.has(key)&&seen.get(key).value!==value)throw Error('Conflicting duplicate invoice evidence');
  seen.set(key,{invoice:i,value});
 }
 return [...seen.values()].map(x=>x.invoice).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||String(b.number||'').localeCompare(String(a.number||''),undefined,{numeric:true}));
}
export function auditCanonical(value){
 if(Array.isArray(value))return value.map(auditCanonical);
 if(value!==null&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,auditCanonical(value[k])]));
 return value;
}
export function auditEvidenceFingerprint(e,invoices,response){
 return JSON.stringify(auditCanonical({parent:e.parent_id,parentDisplay:e.parent_display,parentActive:e.parent_active,child:e.student_display,childActive:e.student_active,match:e.match_source,scope:response?.invoice_view,customers:[...(response?.customer_ids||[])].map(String).sort(),invoices:invoices.map(i=>({id:String(i.id),number:i.number,fields:i.student_fields,total:i.total_cents,balance:i.balance_cents,date:i.date,lines:i.lines})).sort((a,b)=>a.id.localeCompare(b.id))}));
}
export function auditChoiceAfterRefresh(previousFingerprint,intendedFingerprint,freshFingerprint,evidenceReviewable){
 return {reviewed:!!evidenceReviewable&&!!previousFingerprint&&previousFingerprint===freshFingerprint,selected:!!evidenceReviewable&&!!intendedFingerprint&&intendedFingerprint===freshFingerprint};
}
