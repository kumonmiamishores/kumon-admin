import assert from 'node:assert/strict';
const drafts=new Map(),checked=new Set(),bulk={};let submitting=false,uncertain=false,discovering=false;
const make=(at)=>({at,evidenceReviewed:true,selected:{checked:true},refreshing:false,invalid:false});
const old=make(Date.now()-15*60000),fresh=make(Date.now());drafts.set('a',old);drafts.set('b',fresh);checked.add('a');checked.add('b');
const expired=d=>Date.now()-d.at>=14*60*1000;const reviewed=d=>!!d&&!d.refreshing&&!d.invalid&&d.evidenceReviewed===true;const ready=d=>reviewed(d)&&!expired(d);const updateBulk=()=>{for(const [id,d] of drafts){d.selected.disabled=!reviewed(d)||submitting||uncertain;d.updateAction?.();if(!d.refreshing&&!reviewed(d)){d.selected.checked=false;checked.delete(id);}}bulk.textContent='Confirm selected ('+checked.size+')';bulk.disabled=discovering||submitting||uncertain||!checked.size||checked.size>25||[...checked].some(id=>!reviewed(drafts.get(id)));};
 
updateBulk();assert.equal(checked.size,2);assert.equal(old.selected.checked,true);assert.equal(bulk.disabled,false);assert.equal(ready(old),false);
old.refreshing=true;old.evidenceReviewed=false;updateBulk();assert.equal(checked.size,2);assert.equal(old.selected.checked,true);
old.refreshing=false;old.evidenceReviewed=true;old.at=Date.now();updateBulk();assert(ready(old));assert.equal(checked.size,2);
old.invalid=true;updateBulk();assert.equal(checked.size,1);assert.equal(fresh.selected.checked,true);assert.equal(old.selected.checked,false);
console.log('11 worksheet selection assertions passed');
