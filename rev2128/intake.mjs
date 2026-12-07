// Local scanner-output staging only. No storage, network, permission or billing mutation.
export async function stageOriginals(files,{max=20,maxBytes=100_000_000}={}){
 const input=Array.from(files);if(!input.length||input.length>max)throw Error('Select one to '+max+' PDF originals.');
 if(input.reduce((n,f)=>n+f.size,0)>maxBytes)throw Error('Batch exceeds local staging limit');
 const out=[];for(const file of input){
  if((file.type&&file.type!=='application/pdf')||file.size>20_000_000||file.size<5||!file.name.toLowerCase().endsWith('.pdf')||new TextDecoder().decode(await file.slice(0,5).arrayBuffer())!=='%PDF-'){out.push({file,error:'Invalid PDF or exceeds 20 MB'});continue;}
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
  out.push({file,digest,duplicate:out.some(x=>x.digest===digest),studentId:null,reviewed:false});
 }return out;
}
export function reviewReady(item){return !!item&&!item.error&&!item.duplicate&&!!item.studentId&&item.reviewed===true&&item.classification==='ordinary';}
