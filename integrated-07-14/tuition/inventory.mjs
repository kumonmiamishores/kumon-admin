// Source facts only. No student inference or write action.
export function classifyOpen(invoices, today, cents){
 const seen=new Set(),groups={current:[],past:[],unknown:[]};let current=0,past=0,unknown=0;
 for(const i of invoices){
  if(typeof i.id!=='string'||seen.has(i.id)||i.currency!=='USD')throw Error('Duplicate or unresolved invoice/currency');
  seen.add(i.id);const b=cents(i.balance);if(b<0)throw Error('Negative balance');if(!b)continue;
  const k=!/^\d{4}-\d{2}-\d{2}$/.test(i.due_date||'')?'unknown':i.due_date<today?'past':'current';
  groups[k].push(i);if(k==='current')current+=b;else if(k==='past')past+=b;else unknown+=b;
 }
 return {groups,current,past,unknown,total:current+past+unknown};
}
