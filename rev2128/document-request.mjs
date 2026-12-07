import {templates} from './template-catalog.mjs';
// Local draft planning only. A reviewer assertion is not verified legal authority.
export function planDocumentRequest({templateId,studentIds,signer,reviewedStudentIds=[],familyVerified=false,anchorStudentId=null},roster){
 const template=templates.find(t=>t.id===templateId);
 if(!template)throw Error('Select a known document template');
 if(template.sensitive)throw Error('Restricted financial intake is not available in this workspace');
 if(!Array.isArray(studentIds)||!studentIds.length||studentIds.length>20||new Set(studentIds).size!==studentIds.length)throw Error('Select distinct students explicitly');
 if(anchorStudentId!==null&&!studentIds.includes(anchorStudentId))throw Error('Include the student whose record is open');
 if(!Array.isArray(roster))throw Error('Student roster unavailable');
 const students=studentIds.map(id=>{const matches=roster.filter(x=>x.id===id&&!x.retired_duplicate_of);if(matches.length!==1)throw Error('Student unavailable or ambiguous');return matches[0]});
 if(students.length>1&&template.scope!=='family')throw Error('This template requires a separate student-specific or recipient-specific request');
 if(students.length>1&&familyVerified!==true)throw Error('Review the family relationship independently before grouping siblings');
 if(typeof signer!=='string'||!signer.trim()||signer.trim().length>200)throw Error('Identify the intended signer');
 if(!Array.isArray(reviewedStudentIds)||!studentIds.every(id=>reviewedStudentIds.includes(id)))throw Error('Review intended signer authority separately for each covered student');
 return Object.freeze({templateId,templateTitle:template.title,studentIds:Object.freeze([...studentIds]),signer:signer.trim(),status:'draft_review_only',authority:'reviewer_asserted_not_verified',issuanceAllowed:false,permissionGranted:false});
}
