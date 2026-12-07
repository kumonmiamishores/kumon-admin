// Offline-tested client contract; not activated against a live endpoint.
export async function stageReviewedIntake(adapter,item,{requestId,studentId,kind,formVersion}){
 if(!adapter||typeof adapter.reserve!=='function'||typeof adapter.upload!=='function'||typeof adapter.finalize!=='function')throw Error('Intake adapter unavailable');
 if(!item?.file||item.error||item.duplicate||item.reviewed!==true||item.classification!=='ordinary'||item.studentId!==studentId||!studentId)throw Error('Review ordinary document and assignment first');
 if(typeof requestId!=='string'||!requestId||!kind||!formVersion||!/^[a-f0-9]{64}$/.test(item.digest||'')||item.file.size<5||item.file.size>20_000_000)throw Error('Invalid intake metadata');
 const r=await adapter.reserve({request_id:requestId,student_id:studentId,kind,form_version:formVersion,filename:item.file.name,size:item.file.size,digest:item.digest,classification:'ordinary',reviewed:true});
 const validate=x=>{if(x?.request_id!==requestId||!/^[0-9a-f-]{36}\.pdf$/.test(x.storage_path||'')||x.permission_granted!==false)throw Error('Untrusted intake response');return x};
 validate(r);
 if(r.status==='registered_pending_review'&&r.document_id)return r;
 if(r.status!=='reserved'||r.document_id)throw Error('Unexpected reservation state');
 // Retrying after a failed response must not overwrite an original. Adapter reports only an existing reserved object.
 const u=await adapter.upload(r.storage_path,item.file,{upsert:false});
 if(u?.status!=='stored'&&u?.status!=='already_exists')throw Error('Original upload not confirmed');
 const f=validate(await adapter.finalize({request_id:requestId}));
 if(f.status!=='registered_pending_review'||!f.document_id||f.storage_path!==r.storage_path)throw Error('Registration not confirmed');
 return f;
}
