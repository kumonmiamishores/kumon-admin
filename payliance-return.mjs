// Read-only returned-payment review. Never constructs a provider write payload.
// The returned-payment clearing item and actual bank debit are separate gates.
const cents=v=>Number.isSafeInteger(v)&&v>=0;
export function returnPaymentCandidates(row,payments){
 if(!Number.isSafeInteger(row?.amount_cents)||row.amount_cents>=0||!Array.isArray(payments))return [];
 return payments.filter(p=>cents(p.total_cents)&&p.total_cents>=-row.amount_cents&&typeof p.date==='string'&&p.date<=row.bank_date).sort((a,b)=>Number(b.total_cents===-row.amount_cents)-Number(a.total_cents===-row.amount_cents)||b.date.localeCompare(a.date));
}
export function previewReturnedPayment(row,payment,context){
 const hold=detail=>({state:'review',detail});
 if(!Number.isSafeInteger(row?.amount_cents)||row.amount_cents>=0||!row.reason)return hold('Validated debit and return reason required.');
 const amount=-row.amount_cents;
 if(context?.sourceConflict||context?.previousAdjustment)return hold('Source conflict or prior adjustment requires review.');
 if(!context?.complete||!context?.verifiedAccount||!Array.isArray(context.invoices)||!Array.isArray(context.payments)||!Array.isArray(context.customer_ids))return hold('Complete verified account evidence required.');
 if(!payment||context.payments.filter(p=>p.id===payment.id).length!==1||!context.customer_ids.includes(payment.customer_id)||payment.date>row.bank_date)return hold('Select original payment in the verified account.');
 if(!cents(payment.total_cents)||payment.total_cents!==amount||payment.unapplied_cents!==0)return hold('Partial return or unapplied original payment requires individual allocation review.');
 if(payment.has_non_invoice_links!==false||payment.has_ambiguous_allocations!==false||!Array.isArray(payment.linked_invoices)||!payment.linked_invoices.length)return hold('Original payment allocation is ambiguous.');
 const invoices=new Map(context.invoices.map(i=>[i.id,i])),seen=new Set(),restore=[];
 if(invoices.size!==context.invoices.length)return hold('Duplicate invoice evidence.');
 for(const l of payment.linked_invoices){
  const i=invoices.get(l.invoice_id),raw=l.applied_amount,applied=typeof raw==='number'&&Number.isFinite(raw)&&Math.abs(raw*100-Math.round(raw*100))<0.00001?Math.round(raw*100):null;
  if(!i||seen.has(i.id)||i.customer_id!==payment.customer_id||!cents(i.total_cents)||!cents(i.balance_cents)||!cents(applied)||applied===0||i.balance_cents+applied>i.total_cents)return hold('Invoice allocation or balance cannot be verified.');
  seen.add(i.id);restore.push({invoice_id:i.id,number:i.number,before_cents:i.balance_cents,restore_cents:applied,after_cents:i.balance_cents+applied});
 }
 if(restore.reduce((s,i)=>s+i.restore_cents,0)!==amount)return hold('Original allocations do not equal returned amount.');
 return {state:'preview',detail:'Illustrative reassignment only; confirm original source, clearing item, prior adjustment and bank debit before accounting approval.',original_payment_id:payment.id,returned_invoice_cents:amount,original_payment_reassigned_cents:amount,returned_invoice_balance_cents:0,restored_invoices:restore,execution_enabled:false};
}
