// Read-only display scope, never authorization or confirmation evidence.
export function parseAuditScope(p){
 if(p?.type!=='ekms-active-audit-scope'||!Array.isArray(p.ids)||p.ids.length>2000||p.ids.some(x=>typeof x!=='string'||!/^\d{1,30}$/.test(x)))return null;
 if(!['active','verified','mapped','unknown'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)||p.verified>p.active||p.mapped>p.verified||new Set(p.ids).size!==p.ids.length)return null;
 if((p.mapped===0)!==(p.ids.length===0))return null;
 return {ids:new Set(p.ids),active:p.active,verified:p.verified,mapped:p.mapped,unknown:p.unknown};
}
export function scopeSummary(s){return s?s.mapped+' of '+s.active+' active students mapped to accounting scope; '+s.verified+' billing links verified; '+(s.verified-s.mapped)+' verified but unmapped; '+s.unknown+' unknown roster status.':'Active-family scope unavailable; no coverage or historical classification inferred.';}
export function uniqueDepositCustomer(group,customers,scope){
 if(!scope||group?.deleted||group?.unassigned||!Array.isArray(customers))return null;
 const name=String(group?.name||'').trim().toLowerCase();if(!name)return null;
 const matches=customers.filter(c=>String(c.display_name||'').trim().toLowerCase()===name);
 if(matches.length!==1||matches[0].active!==true||!scope.ids.has(String(matches[0].id)))return null;
 return matches[0];
}
