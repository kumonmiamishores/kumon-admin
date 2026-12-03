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

// Compare source allocations, not bank settlement. Missing links/credits remain review items.
export function reconcile(invoices,payments,credits,ids) {
 const by=new Map(invoices.map(i=>[i.id,i]));
 if(by.size!==invoices.length)throw Error('Duplicate invoice evidence');
 const seen=new Set(), applied=new Map(), uncertain=new Set(), issues=[];
 for(const p of payments){
  if(!ids.has(p.customer_id)||!p.id||seen.has(p.id))throw Error('Duplicate or out-of-scope payment');
  seen.add(p.id);
  if(p.has_ambiguous_allocations||p.has_non_invoice_links)issues.push('Payment '+p.id+': mixed or ambiguous allocation; inspect source links.');
  if(!Array.isArray(p.linked_invoices)){issues.push('Payment '+p.id+': links unavailable.');continue;}
  for(const l of p.linked_invoices){
   if(!by.has(l.invoice_id)){issues.push('Payment '+p.id+': linked invoice '+l.invoice_id+' outside retrieved family scope.');continue;}
   if(p.has_ambiguous_allocations||p.has_non_invoice_links||l.applied_amount==null){uncertain.add(l.invoice_id);continue;}
   const c=cents(l.applied_amount);if(c<0){uncertain.add(l.invoice_id);continue;}
   applied.set(l.invoice_id,(applied.get(l.invoice_id)||0)+c);
  }
  if(p.unapplied_amount!=null&&cents(p.unapplied_amount)>0)issues.push('Payment '+p.id+': unapplied amount '+(cents(p.unapplied_amount)/100).toFixed(2)+' USD; review before netting.');
 }
 for(const c of credits)if(c.remaining_credit==null||cents(c.remaining_credit)>0)issues.push('Credit memo '+c.id+': remaining credit requires review.');
 const rows=invoices.map(i=>{
  const reduction=cents(i.total_amount)-cents(i.balance), linked=applied.get(i.id)||0;
  return {id:i.id,number:i.invoice_number,customer:i.customer_id,reduction,linked,difference:reduction-linked,state:uncertain.has(i.id)?'Ambiguous allocation':reduction!==linked?'Review difference':'Arithmetic match only'};
 });
 return {rows,issues};
}
