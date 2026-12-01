export function cents(n) {
  if(typeof n!=='number'||!Number.isFinite(n)||!Number.isSafeInteger(Math.round(n*100))||Math.abs(n*100-Math.round(n*100))>1e-5)throw Error('Invalid money evidence');
  return Math.round(n*100);
}
export function hierarchy(customers,id) {
  const by=new Map(customers.map(c=>[c.id,c]));
  if(by.size!==customers.length||!by.has(id))throw Error('Customer inventory incomplete');
  let root=by.get(id),seen=new Set();
  while(root.parent_id){if(seen.has(root.id)||!by.has(root.parent_id))throw Error('Unresolved parent hierarchy');seen.add(root.id);root=by.get(root.parent_id);}
  const group=[root],ids=new Set([root.id]);
  for(let i=0;i<group.length;i++)for(const c of customers)if(c.parent_id===group[i].id){if(ids.has(c.id))throw Error('Hierarchy cycle');ids.add(c.id);group.push(c);}
  return group;
}
export function summarize(invoices,ids,today){
  const seen=new Set();let outstanding=0,overdue=0,unknownDue=0;
  for(const i of invoices){
    if(!ids.has(i.customer_id)||seen.has(i.id)||i.currency!=='USD')throw Error('Invoice identity/currency unresolved');
    seen.add(i.id);const b=cents(i.balance);if(b<0)throw Error('Negative invoice balance');outstanding+=b;
    if(b>0){if(!/^\d{4}-\d{2}-\d{2}$/.test(i.due_date||''))unknownDue++;else if(i.due_date<today)overdue+=b;}
  }
  return {outstanding,overdue,unknownDue,count:seen.size};
}
export function exceptions(customer,invoices,templates){
  const issues=[];
  if(customer.active===false)issues.push('Inactive accounting account; enrollment status requires K-SIS verification.');
  for(const i of invoices){
    if(!i.student_fields?.length)issues.push('Invoice '+(i.invoice_number||i.id)+': student field evidence unavailable.');
    if(i.student_fields?.length && (i.lines||[]).filter(x=>x.detail_type==='SalesItemLineDetail').length>i.student_fields.length)issues.push('Invoice '+(i.invoice_number||i.id)+': compare invoice lines with incomplete custom-field evidence.');
  }
  for(const t of templates)if(!t.student_fields?.length)issues.push('Recurring template '+t.id+': student mapping requires review.');
  return issues;
}

export function reviewDraft(d){
 if(!d||d.schema!=='ksis-draft-v1'||d.center!=='Miami Shores'||d.status!=='UNVERIFIED_DRAFT'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(d.month)||!Number.isSafeInteger(d.expected)||d.expected<1||d.expected>10000||!Array.isArray(d.rows)||d.rows.length>10000)throw Error('Invalid K-SIS draft');
 const seen=new Set(), ids=new Set();let flagged=0;
 for(const r of d.rows){
  if(!r||!Array.isArray(r.flags)||!['subject','kumon_id','first_name','last_name','st1','st2','enroll_date','st2_end_month'].every(k=>typeof r[k]==='string'&&r[k].length<=300))throw Error('Invalid draft row');
  const key=r.kumon_id+'|'+r.subject;
  if(r.flags.length||!/^\d{13}$/.test(r.kumon_id)||seen.has(key))flagged++;
  if(/^\d{13}$/.test(r.kumon_id))ids.add(r.kumon_id);
  seen.add(key);
 }
 return {rows:d.rows.length,expected:d.expected,countMatches:d.rows.length===d.expected,flagged,candidateIds:ids.size};
}
export function newestFirst(a,b){return String(b.invoice_date??b.payment_date??b.credit_date??'').localeCompare(String(a.invoice_date??a.payment_date??a.credit_date??''));}
