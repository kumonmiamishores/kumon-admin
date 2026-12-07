import test from 'node:test';
import assert from 'node:assert/strict';
import {mountDocumentRequest} from './document-request-ui.mjs';
function element(tag){return {tag,children:[],value:'',checked:false,disabled:false,append(...xs){this.children.push(...xs)},prepend(...xs){this.children.unshift(...xs)},replaceChildren(...xs){this.children=xs},setAttribute(){}}}
function find(e,tag){return [ ...(e.tag===tag?[e]:[]), ...e.children.flatMap(c=>find(c,tag))]}
test('changing signer invalidates every child authority review; changing covered students invalidates family confirmation',()=>{
 const doc=globalThis.document,opt=globalThis.Option;
 globalThis.document={createElement:element};globalThis.Option=function(label,value){const e=element('option');e.value=value;e.textContent=label;return e};
 try{
  const root=element('div');mountDocumentRequest(root,[{id:'a',first_name:'A',last_name:'Test'},{id:'b',first_name:'B',last_name:'Test'}],'a');
  const kind=find(root,'select')[0];kind.value='09B-04';kind.onchange();
  const [signer,selectA,reviewA,selectB,reviewB,family]=find(root,'input');
  selectB.checked=true;selectB.onchange();reviewA.checked=reviewB.checked=family.checked=true;
  signer.value='Changed signer';signer.oninput();assert.equal(reviewA.checked,false);assert.equal(reviewB.checked,false);
  family.checked=true;selectB.checked=false;selectB.onchange();assert.equal(family.checked,false);assert.equal(reviewB.disabled,true);
 }finally{globalThis.document=doc;globalThis.Option=opt;}
});
