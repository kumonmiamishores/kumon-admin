// CSV ingestion: a source snapshot, never authority for QBO payment posting.
const required=['FirstName','LastName','Status','DatePaid','BusinessInvoiceNumber','LineItemNumber','PurchaseAmount','PurchaseDate','CategoryDetailName','ServicePeriodStartDate','ServicePeriodEndDate','StudentSequenceNumber','TipaltiPaymentNumber','InvoiceDate','ProgramName'];
export function parseCSV(input){
 const text=input.replace(/^\uFEFF/,'');const rows=[];let row=[],cell='',mode=0;
 const finish=()=>{row.push(cell);if(row.some(v=>v!==''))rows.push(row);row=[];cell='';mode=0;};
 for(let i=0;i<text.length;i++){const c=text[i];if(mode===1){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else mode=2;}else cell+=c;continue;}
 if(c===','){row.push(cell);cell='';mode=0;}else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;finish();}else if(mode===2)throw Error('Unexpected text after quoted field');else if(c==='"'){if(cell)throw Error('Unexpected quote');mode=1;}else cell+=c;
 }
 if(mode===1)throw Error('Unclosed CSV quote');if(row.length||cell||mode===2)finish();return rows;
}
function cents(v){if(!/^\d+(?:\.\d{1,2})?$/.test(v))throw Error('Invalid amount');const [a,b='']=v.split('.'),n=Number(a)*100+Number(b.padEnd(2,'0'));if(!Number.isSafeInteger(n)||n<=0||n>100000000)throw Error('Invalid amount');return n;}
function date(v,required=false){if(!v&&!required)return '';const m=v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2}):(\d{2}) (AM|PM))?$/);if(!m)throw Error('Invalid source date');const [mo,d,y]=m.slice(1,4).map(Number),x=new Date(Date.UTC(y,mo-1,d));if(x.getUTCFullYear()!==y||x.getUTCMonth()!==mo-1||x.getUTCDate()!==d||m[4]&&(+m[4]<1||+m[4]>12||+m[5]>59||+m[6]>59))throw Error('Invalid source date');return x.toISOString().slice(0,10);}
export function parseStepUp(text,year){
 if(typeof text!=='string'||text.length>5000000||!/^20\d{2}-20\d{2}$/.test(year)||+year.slice(5)!==+year.slice(0,4)+1)throw Error('Select school year and valid CSV');
 const [header,...records]=parseCSV(text);if(!header||new Set(header).size!==header.length||required.some(k=>!header.includes(k))||!records.length||records.length>10000)throw Error('Unexpected Step Up report format');
 const ids=new Set(),rows=records.map((values,i)=>{if(values.length!==header.length)throw Error('Incomplete CSV row '+(i+2));const s=Object.fromEntries(header.map((k,j)=>[k,values[j].trim()]));const paid=s.Status==='Paid';
 if(!/^\d+-\d+$/.test(s.LineItemNumber)||ids.has(s.LineItemNumber)||!/^\d+$/.test(s.StudentSequenceNumber)||!s.FirstName||!s.LastName||!s.Status||paid&&!/^\d+$/.test(s.TipaltiPaymentNumber))throw Error('Invalid or duplicate source identity, row '+(i+2));ids.add(s.LineItemNumber);
 return {source:'step_up',school_year:year,source_id:s.LineItemNumber,student_identifier:s.StudentSequenceNumber,first_name:s.FirstName,last_name:s.LastName,status:s.Status,amount_cents:cents(s.PurchaseAmount),paid_date:date(s.DatePaid,paid),purchase_date:date(s.PurchaseDate,true),batch:s.TipaltiPaymentNumber,invoice_reference:s.BusinessInvoiceNumber,invoice_date:date(s.InvoiceDate),service_start:date(s.ServicePeriodStartDate),service_end:date(s.ServicePeriodEndDate),category:s.CategoryDetailName,program:s.ProgramName,raw:s};});
 return rows;
}
export function summarizeStepUp(rows){const paid=rows.filter(r=>r.status==='Paid'),groups=new Map();for(const r of paid){const g=groups.get(r.batch)||{batch:r.batch,count:0,amount_cents:0};g.count++;g.amount_cents+=r.amount_cents;groups.set(r.batch,g);}return {count:rows.length,paid:paid.length,paid_cents:paid.reduce((n,r)=>n+r.amount_cents,0),excluded:rows.length-paid.length,students:new Set(rows.map(r=>r.student_identifier)).size,batches:[...groups.values()]};}
export function compareStepUp(rows,previous){
 const map=new Map();for(const r of previous){if(map.has(r.source_id))throw Error('Duplicate historical source identity');map.set(r.source_id,r);}
 const fields=['school_year','student_identifier','status','amount_cents','paid_date','purchase_date','batch','invoice_reference','invoice_date','service_start','service_end','category'];
 return rows.map(r=>{const old=map.get(r.source_id);return {row:r,state:!old?'new':fields.some(k=>r[k]!==old[k])?'changed':'unchanged'};});
}
