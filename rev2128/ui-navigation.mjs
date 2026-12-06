// Shared UI navigation model; no database or payment actions.
export const navigation=Object.freeze({
 attendance:{title:'Attendance',tabs:['Check In','Instructor Monitor','Attendance Board']},
 students:{title:'Student Administration',tabs:['Student Directory','K-SIS Reconciliation','New Enrollment','Enrollments in Progress','Center Inventory & Loans']},
 tuition:{title:'Tuition',tabs:['Overview','Student Accounts','Billing & Payments','Accounting'],children:{
 'Billing & Payments':['Make a Payment','Batch Payments','Receipt Register','Recurring Billing — Family Review','Billing Calendar & Invoice Review'],
 'Accounting':['Enrollment & Tuition Changes','Accounting Reconciliation','Reports','Administrator QuickBooks Review']}},
 tasks:{title:'To-Do List',tabs:['Tasks','Audits'],children:{Audits:['Student & Family','K-SIS Reconciliation','Recurring Transactions','Security Deposits','Enrollment Documents','Center Inventory','Historical account cleanup']}}
});
export const taskFilters=Object.freeze(['All','Instructor','Assistant','Accounting']);
export function routeContext(module,tab,worksheet=null){
 const m=navigation[module];if(!m||!m.tabs.includes(tab))throw Error('Unknown navigation context');
 if(worksheet!==null&&!m.children?.[tab]?.includes(worksheet))throw Error('Unknown child route');
 return {module,moduleTitle:m.title,tab,worksheet,tabs:m.tabs.slice(),childTabs:module==='tuition'?m.children?.[tab]?.slice()??[]:[],back:worksheet?{module,tab,worksheet:null}:null};
}
export function sharedAuditContext(name){return routeContext('tasks','Audits',name)}
export const standardOrder=Object.freeze(['module-title','secondary-navigation','worksheet-title-if-needed','contextual-actions','source-date','statistics','filters','content','feedback']);
