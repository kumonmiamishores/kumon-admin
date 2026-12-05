// Local PDF text extraction. No network transmission of original PDFs.
const labels=['Subject','Student ID','Last Name','First Name','DOB','Grade','Level','ASHR','ST1','ST2','Enroll Date','Month','Attendance Type'];
const keys=['subject','kumon_id','last_name','first_name','dob','grade','level','ashr','st1','st2','enroll_date','st2_end_month','attendance_type'];
const validDate=s=>/^\d{2}\/\d{2}\/\d{4}$/.test(s)&&(()=>{const [m,d,y]=s.split('/').map(Number),v=new Date(Date.UTC(y,m-1,d));return v.getUTCFullYear()===y&&v.getUTCMonth()===m-1&&v.getUTCDate()===d;})();
export async function extractKsisBatch(files,month,getDocument){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)||!files.length||files.length>100)throw Error('Select report month and PDF parts.');
 const parts=[];
 for(const file of files){
  if(file.size>20000000)throw Error('PDF exceeds size limit.');
  const pdf=await getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false}).promise;
  try{
   let cols=null,height=null,range=null,rows=[];
   for(let p=1;p<=pdf.numPages;p++){
    const page=await pdf.getPage(p),items=(await page.getTextContent()).items.filter(x=>x.str?.trim()&&x.transform);
    if(p===1){
     const anchor=items.find(x=>x.str.trim()==='Subject');const header=labels.map(l=>items.find(x=>x.str.trim()===l&&anchor&&Math.abs(x.transform[5]-anchor.transform[5])<.5));
     if(header.some(x=>!x))throw Error('Full landscape K-SIS columns required.');
     cols=header.map(x=>x.transform[4]);height=header[0].height;
     if(cols.some((x,i)=>i&&x<=cols[i-1]))throw Error('Unexpected column layout.');
    }
    const pageText=items.map(x=>x.str).join(' '),m=pageText.match(/(\d+)\s*-\s*(\d+)\s+of\s+(\d+)\s+items/i);
    if(m){if(range)throw Error('Multiple result ranges in one PDF.');range=m.slice(1).map(Number);}
    const anchors=items.filter(x=>['Math','Reading','EFL'].includes(x.str.trim())&&Math.abs(x.transform[4]-cols[0])<3&&Math.abs(x.height-height)<.3);
    for(const [i,a] of anchors.entries()){
     const cells=keys.map(()=>[]);
     for(const x of items){
      if(Math.abs(x.transform[5]-a.transform[5])>.5||Math.abs(x.height-height)>.3)continue;
      const j=cols.findLastIndex(c=>x.transform[4]>=c-1);
      if(j>=0)cells[j].push(x);
     }
     const r=Object.fromEntries(keys.map((k,j)=>[k,cells[j].sort((a,b)=>a.transform[4]-b.transform[4]).map(x=>x.str.trim()).join(' ')]));
     if(!/^\d{13}$/.test(r.kumon_id)||!r.first_name||!r.last_name||!validDate(r.dob)||!validDate(r.enroll_date)||!['N','EO','IT','C','R','A','D','OT'].includes(r.st1)||!r.attendance_type)throw Error('Incomplete student row: '+file.name+' page '+p+' row '+(i+1)+'.');
     rows.push({...r,flags:[],source_file:file.name,source_page:p,row:i+1});
    }
   }
   if(!range||range[1]-range[0]+1!==rows.length)throw Error('Extracted record count does not match report footer: '+file.name);
   parts.push({range,rows});
  }finally{await pdf.destroy();}
 }
 parts.sort((a,b)=>a.range[0]-b.range[0]);let next=1;const expected=parts[0].range[2],rows=[];
 for(const p of parts){if(p.range[0]!==next||p.range[2]!==expected)throw Error('Missing, overlapping or inconsistent report parts.');next=p.range[1]+1;rows.push(...p.rows);}
 if(rows.length!==expected||next!==expected+1||new Set(rows.map(r=>r.kumon_id+':'+r.subject)).size!==expected)throw Error('Incomplete or duplicate subject records.');
 return {schema:'ksis-draft-v1',center:'Miami Shores',status:'UNVERIFIED_DRAFT',month,expected,rows};
}
