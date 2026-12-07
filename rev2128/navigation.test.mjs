import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {navigation} from './ui-navigation.mjs';
const html=fs.readFileSync(new URL('../integrated-audit-rev2128-development.html',import.meta.url),'utf8');
const extract=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
class Element {
 constructor(tag='div',dataset={}){this.tagName=tag;this.dataset=dataset;this.children=[];this.attrs={};this.style={};this.textContent='';this.disabled=false;this.classes=new Set();this.classList={add:x=>this.classes.add(x),remove:x=>this.classes.delete(x),contains:x=>this.classes.has(x),toggle:(x,v)=>v?this.classes.add(x):this.classes.delete(x)}}
 append(...v){this.children.push(...v)} replaceChildren(...v){this.children=v} setAttribute(k,v){this.attrs[k]=v} getAttribute(k){return this.attrs[k]} click(){if(!this.disabled)this.onclick?.()} querySelectorAll(){return this.children} addEventListener(){}
}
function setup(){
 const ids=new Map(),get=id=>ids.get(id)||ids.set(id,new Element()).get(id);get('identity').textContent='synthetic-user';
 const main=['attendance','students','tuition','todo'].map(view=>new Element('button',{view}));main[0].id='attendanceMain';
 const screens=['checkin','monitor','board','students','tuition','todo','ksis','inventory'].map(screen=>new Element('section',{screen}));screens.forEach(e=>e.classList.add('hidden'));
 const legacy=['checkin','monitor','board'].map(view=>new Element('button',{view}));get('attendanceSubnav').children=legacy;
 const stats=new Element();let actions=[];
 const doc={createElement:t=>new Element(t),querySelectorAll:q=>q==='.app-view'?screens:q==='.app-tabs button'?main:[],querySelector:q=>q==='.stats'?stats:q==='.app-view:not(.hidden)'?screens.find(e=>!e.classList.contains('hidden')):q.includes('data-view=students')?main[1]:q==='[data-enrollment-queue]'?get('enrollmentQueue'):null};
 const context=vm.createContext({document:doc,$:get,staffActive:true,staffRole:'owner',financialRole:()=>context.staffActive&&['owner','instructor'].includes(context.staffRole),ksisStaff:{isBusy:()=>false},window:{scrollY:93,scrollTo:()=>{}},render:()=>{},setView:v=>actions.push(v),showTuitionDirectory:()=>actions.push('directory'),preparePaymentRequest:()=>actions.push('payment'),mountKsisFinancialReview:()=>actions.push('finance'),mountBatchPayments:()=>actions.push('batch'),mountReceiptRegister:()=>actions.push('receipts'),mountRecurringWorkspace:()=>actions.push('recurring'),mountBillingCycleReview:()=>actions.push('billing'),mountOperationalAccounting:()=>actions.push('accounting'),interrupted:null});
 vm.runInContext(extract('const sharedNavigation=','function markStudentAdmin('),context);
 for(const id of ['ksisOpen','addStudent','enrollmentQueue','auditReports','pilotAdmin'])get(id).onclick=()=>actions.push(id);const run=code=>vm.runInContext(code,context);const shell=get('sharedRouteShell');const allButtons=()=>shell.children.filter(x=>x.tagName==='nav').flatMap(x=>x.children);const selected=()=>allButtons().filter(x=>x.attrs['aria-current']==='page').map(x=>x.textContent);
 return {run,shell,get,main,screens,actions,selected,allButtons,context};
}
test('actual embedded navigation model matches shared module',()=>{const x=setup();assert.deepEqual(JSON.parse(x.run('JSON.stringify(sharedNavigation)')),navigation)});
test('all audit worksheet titles remain in To-Do context',()=>{const x=setup();for(const [label,view] of [['Student & Family','tuition'],['K-SIS Reconciliation','ksis'],['Recurring Transactions','audits'],['Security Deposits','audits'],['Enrollment Documents','audits'],['Center Inventory','inventory'],['Historical account cleanup','tuition']]){x.run('auditOrigin='+JSON.stringify(label)+';updateModuleNavigation('+JSON.stringify(view)+')');assert.equal(x.shell.children[0].textContent,'To-Do List');assert.equal(x.shell.children[2].textContent,label);assert.deepEqual(x.selected(),['Audits']);assert.equal(x.main[3].attrs['aria-selected'],'true')}});
test('quick check-in restores exact billing subsection and originating screen',()=>{const x=setup();x.screens.find(e=>e.dataset.screen==='tuition').classList.remove('hidden');x.run("sharedRoute('tuition','Billing & Payments','Receipt Register')");x.get('quickCheckin').click();assert.equal(x.shell.children[0].textContent,'Attendance');x.get('resumeInterrupted').click();assert.deepEqual(x.selected(),['Billing & Payments','Receipt Register']);assert.equal(x.screens.find(e=>e.dataset.screen==='tuition').classList.contains('hidden'),false)});
test('quick check-in restores named audit worksheet when shared navigation clicked',()=>{const x=setup();x.screens.find(e=>e.dataset.screen==='tuition').classList.remove('hidden');x.run("auditOrigin='Security Deposits';updateModuleNavigation('tuition')");x.get('quickCheckin').click();x.allButtons().find(b=>b.textContent==='Attendance Board').click();assert.equal(x.shell.children[2].textContent,'Security Deposits');assert.equal(x.run('auditOrigin'),'Security Deposits');assert.deepEqual(x.actions,[]);assert.equal(x.main[3].attrs['aria-selected'],'true')});
test('restricted roles cannot activate audit or accounting tabs',()=>{const x=setup();x.context.staffRole='front_desk';x.run("sharedRoute('tasks','Tasks')");const b=x.allButtons().find(b=>b.textContent==='Audits');assert.equal(b.disabled,true);b.click();x.run("sharedRoute('tuition','Accounting','Reports')");assert.ok(x.allButtons().every(b=>b.disabled));assert.deepEqual(x.actions,[])});
test('administrator review uses existing gated action',()=>{const x=setup();let n=0;x.get('pilotAdmin').onclick=()=>n++;x.run("sharedRoute('tuition','Accounting','Reports')");x.allButtons().find(b=>b.textContent==='Administrator QuickBooks Review').click();assert.equal(n,1)});
test('every shared attendance, student, tuition and task route dispatches its existing action',()=>{
 const x=setup();
 const routes=[
 ['attendance','Check In',null,[['Check In','checkin'],['Instructor Monitor','monitor'],['Attendance Board','board']]],
 ['students','Student Directory',null,[['Student Directory','students'],['K-SIS Reconciliation','ksisOpen'],['New Enrollment','addStudent'],['Enrollments in Progress','enrollmentQueue'],['Center Inventory & Loans','inventory']]],
 ['tuition','Overview',null,[['Overview','tuition'],['Student Accounts','tuition,directory'],['Billing & Payments','tuition,payment'],['Accounting','tuition,finance']]],
 ['tuition','Billing & Payments','Make a Payment',[['Make a Payment','payment'],['Batch Payments','batch'],['Receipt Register','receipts'],['Recurring Billing — Family Review','recurring'],['Billing Calendar & Invoice Review','billing']]],
 ['tuition','Accounting','Reports',[['Enrollment & Tuition Changes','finance'],['Accounting Reconciliation','accounting'],['Reports','auditReports'],['Administrator QuickBooks Review','pilotAdmin']]],
 ['tasks','Tasks',null,[['Tasks','todo'],['Audits','audits']]]];
 for(const [m,t,c,buttons] of routes){x.run('sharedRoute('+[m,t,c].map(JSON.stringify).join(',')+')');assert.equal(x.shell.children[0].textContent,navigation[m].title);for(const [label,expected] of buttons){x.actions.length=0;const b=x.allButtons().find(b=>b.textContent===label);assert.ok(b,label);b.click();assert.equal(x.actions.join(','),expected,label);}}
});
test('shared audit back action survives hidden legacy navigation, and busy K-SIS blocks navigation',()=>{const x=setup();x.run("auditOrigin='Center Inventory';updateModuleNavigation('inventory')");const b=x.shell.children.find(e=>e.textContent==='Back to audits');assert.ok(b);x.context.ksisStaff.isBusy=()=>true;b.click();assert.deepEqual(x.actions,[]);assert.equal(x.run('auditOrigin'),'Center Inventory');x.context.ksisStaff.isBusy=()=>false;b.click();assert.deepEqual(x.actions,['audits']);assert.equal(x.run('auditOrigin'),null)});
test('front desk cannot enter enrollment actions through shared tabs',()=>{const x=setup();x.context.staffRole='front_desk';x.run("sharedRoute('students','Student Directory')");for(const label of ['New Enrollment','Enrollments in Progress'])assert.equal(x.allButtons().find(b=>b.textContent===label).disabled,true);});
