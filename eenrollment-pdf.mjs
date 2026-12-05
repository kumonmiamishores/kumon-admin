// Parse signed Kumon Notice to Parents locally; never upload source PDF to QBO.
export function parseEnrollmentPage(items,signatureItems=[]){
 const a=items.filter(x=>x.str?.trim()&&x.transform).map(x=>({t:x.str.trim(),x:x.transform[4],y:x.transform[5]}));
 const child=a.find(x=>x.t==='CHILD INFORMATION'),parent=a.find(x=>/^PARENT\/\s*GUARDIAN$/.test(x.t));
 if(!child||!parent||child.y<=parent.y)throw Error('Recognized eEnrollment Notice to Parents layout required.');
 const group=(label,section,min,max)=>{const l=a.find(x=>x.t.toLowerCase()===label.toLowerCase()&&x.x<120&&(section==='child'?x.y<child.y&&x.y>parent.y:x.y<parent.y));return l?a.filter(x=>x.x>=min&&x.x<max&&Math.abs(x.y-l.y)<=4).sort((x,y)=>x.x-y.x).map(x=>x.t).join(' '):'';};
 const c=k=>group(k,'child',120,['Date of Birth','Grade'].includes(k)?300:600);
 const address=get=>({line1:get('Home Address'),line2:get('Address Line 2'),city:get('City'),state:get('State'),zip:get('Zip Code'),country:get('Country')});
 const student={first:c('First Name'),middle:c('Middle Name'),last:c('Last Name'),dob:c('Date of Birth'),grade:c('Grade'),school:c('School Name'),address:address(c),phone:c('Phone'),email:c('Email'),subjects:[]};
 const requested=c('Subject');if(/math/i.test(requested))student.subjects.push('M');if(/reading/i.test(requested))student.subjects.push('R');if(/\bEFL\b/i.test(requested))student.subjects.push('EFL');
 if(!student.first||!student.last||!student.subjects.length||!/^\d{2}\/\d{2}\/\d{4}$/.test(student.dob))throw Error('Required student fields not found; use manual entry.');
 const parents=[0,1].map(i=>{const get=k=>group(k,'parent',i?350:120,i?600:350);return {name:[get('First Name'),get('Middle Name'),get('Last Name')].filter(Boolean).join(' '),relationship:get('Relationship'),phone:get('Cell Phone')||get('Home Phone')||get('Business Phone'),email:get('Email'),address:address(get)};}).filter(x=>x.name);
 if(!parents.length)throw Error('Parent information not found.');
 const signatureText=signatureItems.map(x=>x.str||'').join(' ');const signed=signatureText.match(/Signed Date:\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1]||'';
 return {student,parents,signed,requested,signatureVerified:false};
}
export async function extractEnrollmentPDF(file,getDocument){
 if(!file||file.size>20000000)throw Error('Select a PDF under 20 MB.');
 const d=await getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,disableFontFace:true,useSystemFonts:false}).promise;
 try{if(d.numPages<2||d.numPages>12)throw Error('Unexpected eEnrollment page count');const first=await d.getPage(1),last=await d.getPage(d.numPages);return parseEnrollmentPage((await first.getTextContent()).items,(await last.getTextContent()).items);}finally{await d.destroy();}
}
