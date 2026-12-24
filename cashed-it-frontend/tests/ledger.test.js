import test from "node:test";
import assert from "node:assert/strict";
import {demoReport,demoSchedule,matching} from "../src/ledger.js";
import {reportCsv,sections,group} from "../src/reports.js";

const dates={start:"2024-02-01",end:"2024-02-29"};
const sample={
  accounts:[{id:1,name:"Bank",kind:"SAVINGS",opening:10000},{id:2,name:"Cash",kind:"CASH",opening:2000},
    {id:3,name:"Card",kind:"CREDIT_CARD",opening:0}],
  expenses:[["INCOME",5000,1],["EXPENSE",1500,1],["TRANSFER",2000,1,2],["EXPENSE",1000,3],["TRANSFER",500,1,3]]
    .map(([kind,amount,accountId,destinationId],id)=>({id,kind,amount,accountId,destinationId,
      title:"=unsafe",categoryName:"Sample",date:dates.start})),
  budgets:[{kind:"MONTHLY",amount:3000,active:true,starts:dates.start}],rules:[]
};

test("overview, trend and export share the same card and transfer totals",()=>{
  const r=demoReport(sample,dates);
  assert.deepEqual(r.accounts.map(a=>a.balance),[11000,4000,-500]);
  assert.equal(r.summary.cardOutstanding,500);
  assert.equal(r.trend[0].netWorth,14500);
  assert.deepEqual(sections(r)[0][2][0],[5000,2500,2500,2500,50,14500]);
  assert.equal(r.budgets[0].spent,2500);
  assert.equal(r.budgets[0].status,"Caution");
  assert.equal(matching(sample,{accountId:3}).length,2);
});

test("filtered CSV protects formulas and preserves paise",()=>{
  const r=demoReport(sample,{...dates,kind:"EXPENSE"});
  assert.equal(r.summary.savingsRate,null);
  assert.match(reportCsv(r),/"'=unsafe"/);
  assert.doesNotMatch(reportCsv(r),/TRANSFER/);
  assert.equal(group([{amount:.1},{amount:.2}],()=>"Food")[0].amount,.3);
});

test("upcoming estimates retain the original day after leap February",()=>{
  const rule={kind:"EXPENSE",frequency:"MONTHLY",starts:"2024-01-31",nextDate:"2024-01-31",amount:100};
  const s=demoSchedule({rules:[rule,{...rule,paused:true}]},{start:dates.start,end:"2024-03-31"});
  assert.equal(s.annual,1200);
  assert.deepEqual(s.upcoming.map(e=>e.date),["2024-02-29","2024-03-31"]);
});
