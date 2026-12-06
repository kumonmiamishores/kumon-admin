import test from 'node:test';import assert from 'node:assert/strict';import {stageOriginals,reviewReady} from './intake.mjs';
const pdf=(name='a.pdf')=>new File(['%PDF-1.4\nexample'],name,{type:'application/pdf'});
test('batch stages without student assignment, and duplicates flagged',async()=>{const s=await stageOriginals([pdf(),pdf('b.pdf')]);assert.equal(s[0].studentId,null);assert.equal(s[1].duplicate,true);assert.equal(reviewReady(s[0]),false);});
test('invalid PDF rejected',async()=>{const [s]=await stageOriginals([new File(['bad PDF'],'a.pdf')]);assert.ok(s.error);});
test('explicit assignment review and ordinary class required',()=>{const r={studentId:'synthetic',reviewed:true};assert.equal(reviewReady(r),false);assert.equal(reviewReady({...r,classification:'restricted'}),false);assert.equal(reviewReady({...r,classification:'ordinary'}),true);});
