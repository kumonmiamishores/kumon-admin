// Pure proposal engine. No QBO mutation; a missing or incomplete evidence set blocks proposals.
// Amounts are integer cents. Payment identity is source-specific, not amount-only.
export function proposeBatchRow(row,context){
 const result=(state,detail,extra={})=>({state,detail,...extra});
 if(row.status!=='Paid')return result('excluded','Source does not report a paid transaction.');
 if(!Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0||!row.source_id)return result('review','Invalid payment evidence.');
 if(context?.sourceConflict)return result('review','Source identity has conflicting observations.');
 if(!context?.verifiedMapping||!context.student_id||!context.customer_ids?.length)return result('review','Confirm student and billing relationship.');
 if(context.reconciled)return result('review','Previously reconciled: inspect saved allocation, never propose again.');
 if(!context.completePayments||!context.completeInvoices||!Array.isArray(context.payments)||!Array.isArray(context.invoices))return result('review','Complete QBO invoice and payment evidence required.');
 const scope=new Set(context.customer_ids);
 if(scope.size!==context.customer_ids.length||context.payments.some(p=>!p.id||!scope.has(p.customer_id)||!Number.isSafeInteger(p.amount_cents))||context.invoices.some(i=>!i.id||!scope.has(i.customer_id)||!Number.isSafeInteger(i.balance_cents)||i.balance_cents<0)||new Set(context.payments.map(p=>p.id)).size!==context.payments.length||new Set(context.invoices.map(i=>i.id)).size!==context.invoices.length)return result('review','Inconsistent accounting evidence.');
 const exact=context.payments.filter(p=>p.source_id===row.source_id&&p.source===row.source);
 if(exact.length)return result('review','Existing source reference in QBO; review posted allocation.',{payment_ids:exact.map(p=>p.id)});
 // A combined payment may cover this row; amounts alone must never certify nonduplication.
 if(context.payments.some(p=>p.batch===row.batch&&row.batch||p.amount_cents===row.amount_cents||p.date===row.paid_date))return result('review','Possible already-posted or combined payment; inspect QBO history.');
 const candidates=context.invoices.filter(i=>i.student_id===context.student_id&&i.attribution==='student'&&i.balance_cents>=row.amount_cents&&i.service_confirmed===true&&i.pending_cents===0);
 if(row.invoice_reference){const exact=candidates.filter(i=>i.number===row.invoice_reference);if(exact.length===1)return result('proposal','Exact invoice reference; confirm before accounting review.',{invoice_id:exact[0].id,amount_cents:row.amount_cents});}
 return result('review','No unique verified invoice reference. Select correct service invoice.',{candidate_ids:candidates.map(i=>i.id)});
}

// Review-only comparison. A source reference may be a batch reference, not an
// individual payment identifier; even an exact reference is evidence, not proof.
export function inspectBatchEvidence(row, evidence){
 const result=(state,detail,payment_ids=[],invoice_ids=[])=>({state,detail,payment_ids,invoice_ids});
 if(row.status!=='Paid')return result('excluded','Non-credit source record; review separately.');
 if(!Number.isSafeInteger(row.amount_cents)||row.amount_cents<=0)return result('review','Invalid source amount.');
 if(evidence?.sourceConflict)return result('review','Conflicting source observations.');
 if(!evidence?.complete||!Array.isArray(evidence.payments)||!Array.isArray(evidence.invoices))return result('review','Accounting history unavailable or incomplete.');
 const refs=[row.source_id,row.batch].filter(x=>typeof x==='string'&&x.trim()).map(x=>x.trim().toLowerCase());
 const exact=evidence.payments.filter(p=>typeof p.reference==='string'&&refs.includes(p.reference.trim().toLowerCase()));
 const possible=evidence.payments.filter(p=>p.total_cents===row.amount_cents||p.date===row.paid_date);
 const candidates=evidence.invoices.filter(i=>i.attribution==='student'||i.attribution==='shared');
 const invoiceMatches=row.invoice_reference?candidates.filter(i=>String(i.number)===row.invoice_reference):[];
 const ids=[...new Set([...exact,...possible].map(p=>p.id))];
 if(exact.length)return result('existing_reference','Existing QBO reference; inspect payment and allocation.',ids,invoiceMatches.map(i=>i.id));
 if(possible.length)return result('possible_duplicate','Same amount or date in QBO; inspect possible existing or combined payment.',ids,invoiceMatches.map(i=>i.id));
 if(invoiceMatches.length===1)return result('invoice_candidate','Invoice reference found; verify identity, service and pending receipts.',[],invoiceMatches.map(i=>i.id));
 return result('review','No precise reference match. Select service invoice and verify payment; no duplicate clearance.',[],candidates.filter(i=>i.balance_cents>=row.amount_cents).map(i=>i.id));
}
