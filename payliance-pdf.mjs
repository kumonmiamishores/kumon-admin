// Conservative interpretation of the observed Check Reconciliation layout.
// Unknown rows or returns fail closed; reviewed legacy extraction remains available.
const amount=s=>{if(!/^\$\d{1,3}(?:,\d{3})*\.\d{2}$|^\$\d+\.\d{2}$/.test(s))throw Error('Unreadable money');return Number(s.replace(/[$,.]/g,''));};
function day(s){const m=s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);if(!m)throw Error('Unreadable date');const [mo,d,y]=m.slice(1).map(Number),x=new Date(Date.UTC(y,mo-1,d));if(x.getUTCMonth()!==mo-1||x.getUTCDate()!==d)throw Error('Invalid date');return x.toISOString().slice(0,10);}
export function parsePaylianceText(text){
 if(!/Check Reconciliation Report/i.test(text))throw Error('Unexpected report type');
 let bank='',pending=[],rows=[],reported=null;const batches=new Set();
 const totals=rs=>({credit:rs.reduce((s,r)=>s+Math.max(0,r.amount_cents),0),debit:rs.reduce((s,r)=>s+Math.max(0,-r.amount_cents),0)});
 const net=s=>s.startsWith('(')&&s.endsWith(')')?-amount(s.slice(1,-1)):amount(s);
 // Known OCR variants of the empty debit-column dash, observed in historical scanned reports.
 const blank=/^(?:---|tate|-o-|=<|seo|oo|soo|eno)$/;
 for(const raw of text.split(/\r?\n/)){const l=raw.trim();if(!l)continue;
  let m=l.match(/^Bank Date:\s*(\d{1,2}\/\d{1,2}\/\d{4})$/i);if(m){if(pending.length)throw Error('Missing batch subtotal');bank=day(m[1]);continue;}
  m=l.match(/^([A-Z0-9-]+)\s+(.+?)\s+(?:\(\d{3}\)\s*\d{3}-\d{4}\s+)?(\$[\d,.]+|---)\s+(\S+)\s+Recurring(?:\s+(R[0-9O][0-9OIL]))?\s+(\d{1,2}\/\d{1,2}\/\d{4})$/i);
  if(m){if(!bank)throw Error('Missing bank date');const credit=m[3].startsWith('$'),debit=m[4].startsWith('$'),reason=m[5]?.toUpperCase().replaceAll('O','0').replace(/[IL]/g,'1')||'';
   if(credit===debit||credit&&(!blank.test(m[4])||reason)||debit&&(m[3]!=='---'||!/^R\d{2}$/.test(reason)))throw Error('Unverified credit/debit column or return reason');
   pending.push({customer_id:m[1],payer:m[2],amount_cents:credit?amount(m[3]):-amount(m[4]),bank_date:bank,check_date:day(m[6]),reason});continue;}
  m=l.match(/^Batch:\s*(\S+)\s+(\$[\d,.]+)\s+(\$[\d,.]+)\s*=\s*(\(?\$[\d,.]+\)?)$/);
  if(m){const key=bank+'|'+m[1],t=totals(pending);if(!bank||batches.has(key)||!pending.length||t.credit!==amount(m[2])||t.debit!==amount(m[3])||net(m[4])!==t.credit-t.debit)throw Error('Batch totals or duplicate settlement mismatch');batches.add(key);rows.push(...pending.map(r=>({...r,batch:m[1]})));pending=[];continue;}
  m=l.match(/^Report Totals:\s*\((\d+) Checks\)\s+(\$[\d,.]+)\s+(\$[\d,.]+)\s*=\s*(\(?\$[\d,.]+\)?)$/i);if(m){if(reported)throw Error('Multiple report totals');reported={count:+m[1],credit_cents:amount(m[2]),debit_cents:amount(m[3]),net:net(m[4])};}
 }
 const t=totals(rows);
 if(pending.length||!reported||reported.count!==rows.length||reported.credit_cents!==t.credit||reported.debit_cents!==t.debit||reported.net!==t.credit-t.debit||!rows.length)throw Error('Report totals or rows require manual source review');
 return {...reported,rows};
}
export async function extractPayliancePDF(file,pdfjs,createWorker,options){
 const data=new Uint8Array(await file.arrayBuffer()),pdf=await pdfjs.getDocument({data,isEvalSupported:false,disableFontFace:true,useSystemFonts:false}).promise;let worker;
 try{if(pdf.numPages>50)throw Error('Too many pages');const chunks=[];
 for(let i=1;i<=pdf.numPages;i++){const page=await pdf.getPage(i),content=await page.getTextContent();const txt=content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('');if(txt.includes('Check Reconciliation Report')&&txt.includes('Report Totals:')){chunks.push(txt);continue;}
 worker??=await createWorker('eng',1,options);const canvas=document.createElement('canvas'),viewport=page.getViewport({scale:3});canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;try{chunks.push((await worker.recognize(canvas)).data.text);}finally{canvas.width=canvas.height=0;}}
 return parsePaylianceText(chunks.join('\n'));
 }finally{if(worker)await worker.terminate();await pdf.destroy();}
}
