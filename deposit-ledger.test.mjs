import assert from 'node:assert/strict';
import {parseDepositLedger,csvRows} from './deposit-ledger.mjs';
const csv='MIAMI INDEPENDENT LEARNERS, LLC'.replace(/.*/, '"$&"')+'\nTransaction Report\nAll Dates\n\n,Distribution account,Transaction date,Transaction type,Num,Name,Description,Account Name,Item split account,Amount,Balance,Student Name #1,Student Name #2,Student Name #3\n"Example, Parent (deleted)"\n,Customer Security Deposits,01/01/2026,Invoice,1,,"Deposit, collected",,,225.00,225.00,,,\n"Total for Example, Parent (deleted)",,,,,,,,,$225.00\n\n,Customer Security Deposits,01/02/2026,Invoice,2,,,,,-25.00,-25.00,,,\nTotal for --,,,,,,,,,-$25.00\nTOTAL,,,,,,,,,$200.00\n';
const x=parseDepositLedger(csv);assert.equal(x.total,20000);assert.equal(x.count,2);assert.equal(x.deletedPositive,1);assert.equal(x.negative,1);assert.equal(x.groups[1].unassigned,true);assert.equal(x.groups[0].lines[0].description,'Deposit, collected');
assert.throws(()=>parseDepositLedger(csv.replace('$200.00','$201.00')));
assert.throws(()=>parseDepositLedger(csv.replace('$225.00','$226.00')));
assert.throws(()=>parseDepositLedger(csv.replace('All Dates','Today')));
assert.throws(()=>csvRows('"unterminated'));
console.log('PASS deposit ledger: totals, unassigned, quoted CSV, invalid report and subtotal rejection');
