// Batch-level source identity, not a payment transaction ID. Payliance report
// rows have no immutable provider transaction reference in observed layout.
export function paylianceBatchSnapshots(rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>10000)throw Error('Invalid report rows');
 const groups=new Map(), keys=new Set();
 for(const r of rows){
  if(typeof r.batch!=='string'||!/^[-A-Za-z0-9]{1,100}$/.test(r.batch)||typeof r.customer_id!=='string'||!r.customer_id.trim()||r.customer_id.length>100||typeof r.payer!=='string'||!r.payer.trim()||r.payer.length>200||!Number.isSafeInteger(r.amount_cents)||!r.amount_cents||Math.abs(r.amount_cents)>100000000||!validDay(r.bank_date)||!validDay(r.check_date)||typeof r.reason!=='string'||r.reason.length>250||r.amount_cents<0&&!r.reason.trim())throw Error('Invalid Payliance source row');
  const row={customer_id:r.customer_id.trim(),payer:r.payer.trim(),bank_date:r.bank_date,check_date:r.check_date,amount_cents:r.amount_cents,reason:r.reason.trim()};
  const key=JSON.stringify([r.batch,row.customer_id,row.bank_date,row.check_date,row.amount_cents,row.reason]);if(keys.has(key))throw Error('Ambiguous duplicate source rows require review');keys.add(key);
  const settlement_key=r.bank_date+'|'+r.batch;const g=groups.get(settlement_key)||{settlement_key,batch_id:r.batch,bank_date:r.bank_date,rows:[]};g.rows.push(row);groups.set(settlement_key,g);
 }
 return [...groups.values()].map(g=>({...g,rows:g.rows.sort((a,b)=>{const x=JSON.stringify(a),y=JSON.stringify(b);return x<y?-1:x>y?1:0;})})).sort((a,b)=>a.settlement_key<b.settlement_key?-1:a.settlement_key>b.settlement_key?1:0);
}
function validDay(v){return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}

// Matching the original source credit is evidence only, not a QBO payment match.
export function findReturnSourceCredits(debit,rows){
 if(!debit||debit.amount_cents>=0)return [];
 return rows.filter(r=>r.amount_cents===-debit.amount_cents&&r.customer_id===debit.customer_id&&r.batch===debit.batch&&r.check_date===debit.check_date&&r.bank_date<debit.bank_date);
}
