// Rev21.28 candidate: metadata only. No dispatch, payment, signing or production activation.
const record=(id,title,scope,classification,{sensitive=false,source='draft',prefill=[]}={})=>Object.freeze({id,title,scope,classification,sensitive,source,prefill:Object.freeze(prefill),approved:false});
export const templates=Object.freeze([
record('09B-01','Student Safety & Contact Authorization','student','operational',{prefill:['student','guardian']}),
record('09B-02','Photography & Media Consent','student','optional',{prefill:['student','guardian']}),
record('09B-03','Contact & Authorization Changes','student_contact','operational',{prefill:['student','guardian']}),
record('09B-04','Family Information & Guardian Update','family','review',{prefill:['students','guardian']}),
record('09B-05','Communication Preferences','recipient','mixed',{prefill:['students','recipient']}),
record('09B-06','Tuition Responsibility & Payer Details','payer','conditional',{prefill:['students']}),
record('09B-07','Tablet, Pencil & Book Loan Acknowledgment','loan','conditional',{prefill:['student','guardian','asset_ids']}),
record('09B-08','Center Policies & Procedures Acknowledgment','family','proposed_required',{prefill:['students','guardian']}),
record('KUMON-ENROLLMENT','Original Kumon enrollment','student','existing',{source:'supplied'}),
record('KUMON-MEDIA','Official Kumon corporate media release','student','optional',{source:'supplied'}),
record('PAYLIANCE','Existing direct debit authorization','account_holder','conditional',{source:'supplied',sensitive:true,prefill:['students']}),
record('PP-2027','Center Policies & Procedures 2027','family','proposed_required',{source:'awaiting_center',prefill:['students','guardian']})
]);
export function deliveryOptions(id){
 const t=templates.find(x=>x.id===id);if(!t)throw Error('Unknown template');
 return Object.freeze({review:true,printDraft:t.source==='draft',issue:false,email:false,sms:false,remoteSign:false,manualAttachment:false,restrictedIntakeRequired:t.sensitive});
}
export function statusForWorkflow(classification,state){
 if(state==='declined'&&classification==='optional')return 'resolved_declined';
 if(state==='granted'||state==='accepted'||state==='not_applicable')return 'resolved';
 if(['revoked','suspended','expired','declined'].includes(state))return 'review_required';
 return 'pending';
}
