export function csvRows(text){
 const rows=[];let row=[],field='',quoted=false;
 text=text.replace(/^\uFEFF/,'');
 for(let i=0;i<text.length;i++){const c=text[i];if(c==='"'){if(quoted&&text[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(!quoted&&c===','){row.push(field);field='';}else if(!quoted&&(c==='\n'||c==='\r')){if(c==='\r'&&text[i+1]==='\n')i++;row.push(field);rows.push(row);row=[];field='';}else field+=c;}
 if(quoted)throw Error('Unclosed CSV quotation');if(row.length||field){row.push(field);rows.push(row);}return rows;
}
function cents(s){const t=String(s).trim().replace(/[$,]/g,'');if(!/^-?\d+\.\d{2}$/.test(t))throw Error('Invalid currency');const neg=t.startsWith('-');const n=Number(t.replace('-','').replace('.',''));if(!Number.isSafeInteger(n))throw Error('Invalid currency range');return neg?-n:n;}
export function parseDepositLedger(text){
 const rows=csvRows(text);if(rows[0]?.[0]!=='MIAMI INDEPENDENT LEARNERS, LLC'||rows[1]?.[0]!=='Transaction Report'||rows[2]?.[0]!=='All Dates')throw Error('Wrong report entity or date range');
 const header=rows.findIndex(r=>r[1]==='Distribution account'&&r[2]==='Transaction date'&&r[9]==='Amount');if(header<0)throw Error('Wrong report columns');
 const groups=[];let pending=[],total=null;
 for(const r of rows.slice(header+1)){
  if(r[1]==='Customer Security Deposits'){if(total!==null)throw Error('Rows after grand total');if(!/^\d{2}\/\d{2}\/\d{4}$/.test(r[2]))throw Error('Invalid transaction date');pending.push({date:r[2],type:r[3],number:r[4],description:r[6],amount:cents(r[9]),students:r.slice(11,14).filter(Boolean)});}
  else if(r[0]?.startsWith('Total for ')){if(!pending.length)throw Error('Empty group');const name=r[0].slice(10),balance=pending.reduce((n,x)=>n+x.amount,0);if(balance!==cents(r[9]))throw Error('Group subtotal mismatch');groups.push({name,balance,deleted:/\(deleted\)$/.test(name),unassigned:name==='--',lines:pending});pending=[];}
  else if(r[9]&&r[0]?.trim().toUpperCase()==='TOTAL'){if(pending.length||total!==null)throw Error('Unexpected grand total');total=cents(r[9]);}
  else if(r[9]||r[1])throw Error('Unexpected accounting row');
 }
 if(pending.length||total===null||groups.reduce((n,g)=>n+g.balance,0)!==total)throw Error('Grand total mismatch');
 const positive=groups.filter(g=>g.balance>0),negative=groups.filter(g=>g.balance<0),deleted=positive.filter(g=>g.deleted);
 return {groups,total,count:groups.reduce((n,g)=>n+g.lines.length,0),positive:positive.length,negative:negative.length,zero:groups.length-positive.length-negative.length,positiveTotal:positive.reduce((n,g)=>n+g.balance,0),negativeTotal:negative.reduce((n,g)=>n+g.balance,0),deletedPositive:deleted.length,deletedTotal:deleted.reduce((n,g)=>n+g.balance,0)};
}
