import {load, persist, request, send} from "./api.js";

import {today, toCents, shiftMonth} from "./finance.js";

export const kinds = ["EXPENSE","INCOME","TRANSFER"];
export const methods = ["UPI","CASH","DEBIT_CARD","CREDIT_CARD","NET_BANKING","BANK_TRANSFER","OTHER"];
export const accountTypes = ["SAVINGS","CURRENT","CASH","CREDIT_CARD","WALLET","OTHER"];
export const label = s => s.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase()).replace("Upi","UPI");
export const query = values => new URLSearchParams(Object.entries(values).filter(([,v])=>v!=="" && v!=null)).toString();

export function example() {
  const x=load();
  if (!x.accounts) {
    x.accounts=[{id:1,name:"Sample savings",kind:"SAVINGS",opening:10000,preferred:true,colour:"#82a787",icon:"Bank"},
      {id:2,name:"Pocket cash",kind:"CASH",opening:2000,colour:"#cc9565",icon:"Wallet"}];
    const salary=x.nextCategory++;
    x.categories.push({id:salary,name:"Salary",kind:"INCOME"});
    x.expenses.push({id:x.nextExpense++,title:"Example salary",kind:"INCOME",categoryId:salary,amount:25000,expenseDate:today()},
      {id:x.nextExpense++,title:"ATM withdrawal",kind:"TRANSFER",destinationId:2,amount:500,expenseDate:today()});
  }
  x.expenses=x.expenses.map(e=>({...e,kind:e.kind||"EXPENSE",accountId:e.accountId||1,
    paymentMethod:e.paymentMethod||"UPI",date:e.date||e.expenseDate,categoryName:x.categories.find(c=>c.id===e.categoryId)?.name}));
  x.rules??=[{id:1,title:"Example music plan",accountId:1,categoryId:x.categories.find(c=>c.kind!=="INCOME")?.id,amount:199,kind:"EXPENSE",starts:today(),nextDate:today(),frequency:"MONTHLY",paymentMethod:"UPI",automatic:false}];
  x.history??={};
  for(const r of x.rules)if(r.automatic&&!r.paused&&!r.cancelled){
    for(let i=0;r.nextDate&&r.nextDate<=today()&&i<100;i++)demoPost(x,r);
  }
  x.budgets??=[{id:1,name:"Sample monthly limit",amount:15000,kind:"MONTHLY",active:true,starts:today().slice(0,7)+"-01"}];
  persist(x);
  return x;
}

export function balances(x,end=today()) {
  return x.accounts.map(a=>{
    let balance=toCents(a.opening), income=0, spending=0, movements=0;
    for(const e of x.expenses) {
      if(e.date>end)continue;
      const cents=toCents(e.amount);
      if(e.accountId===a.id){
        balance+=e.kind==="INCOME"?cents:-cents;
        if(e.kind==="INCOME")income+=cents;
        if(e.kind==="EXPENSE")spending+=cents;
        movements++;
      }
      if(e.destinationId===a.id){ balance+=cents; movements++; }
    }
    return {...a,balance:balance/100,income:income/100,spending:spending/100,movements,
      outstanding:a.kind==="CREDIT_CARD"?Math.max(0,-balance)/100:0};
  });
}

export function matching(x,f) {
  return x.expenses.filter(e=>(!f.start||e.date>=f.start)&&(!f.end||e.date<=f.end)&&
    (!f.accountId||[e.accountId,e.destinationId].includes(+f.accountId))&&
    (!f.categoryId||e.categoryId===+f.categoryId)&&(!f.kind||e.kind===f.kind)&&
    (!f.paymentMethod||e.paymentMethod===f.paymentMethod)&&
    [e.title,e.description,e.categoryName].join(" ").toLowerCase().includes((f.search||"").toLowerCase()))
    .sort((a,b)=>f.sort==="highest"?b.amount-a.amount:f.sort==="lowest"?a.amount-b.amount:
      (b.date.localeCompare(a.date)||b.id-a.id)*(f.sort==="oldest"?-1:1));
}

export const financeApi = mode => ({
  get(path,params={}) {
    if(mode!=="demo")return request("/"+path+"?"+query(params));
    const x=example();
    if(path==="analytics"||path==="reports")return demoReport(x,params);
    if(path==="categories/totals")return group(x.expenses.filter(e=>e.categoryId),e=>e.categoryId).map(g=>({categoryId:g.name,quantity:g.count,amount:g.amount}));
    if(path==="recurring")return demoSchedule(x,params);
    if(path.endsWith("/history"))return x.history[path.split("/")[1]]||[];
    if(path==="accounts")return balances(x);
    if(path==="budgets")return demoBudgets(x,params);
    const rows=matching(x,params);
    const {page=0,size=20}=params;
    return {items:rows.slice(page*size,(page+1)*size),total:rows.length};
  },
  write(path,id,data) {
    if(mode!=="demo")return send("/"+path+(id?"/"+id:""),!data?"DELETE":id?"PUT":"POST",data);
    const x=example();
    if(path.startsWith("recurring")){
      const [,key,action]=path.split("/");
      const idKey=id||+key;
      const r=x.rules.find(row=>row.id===idKey);
      if(!r)x.rules.push({...data,id:Date.now(),nextDate:data.starts});
      else if(action==="record")demoPost(x,r);
      else if(action==="pause"||action==="resume")r.paused=action==="pause";
      else if(action==="cancel"){r.cancelled=true;r.nextDate=null}
      else Object.assign(r,data,{nextDate:r.starts===data.starts?r.nextDate:data.starts});
      return persist(x);
    }
    if(path==="budgets"){
      const b=x.budgets.find(b=>b.id===id);
      if(!data)x.budgets=x.budgets.filter(b=>b.id!==id);
      else if(b)Object.assign(b,data);
      else x.budgets.push({...data,id:Date.now()});
      return persist(x);
    }
    const list=path==="accounts"?x.accounts:x.expenses;
    const index=list.findIndex(row=>row.id===id);
    if(!data) {
      if(path==="accounts" && x.expenses.some(e=>[e.accountId,e.destinationId].includes(id)))throw Error("Archive an account with history.");
      list.splice(index,1);
    } else {
      const row={...data,id:id||(path==="transactions"?x.nextExpense++:Date.now())};
      if(path==="accounts"){
        if(row.kind==="CREDIT_CARD")row.opening=-row.opening;
        if(row.preferred)list.forEach(a=>a.preferred=false);
      } else row.expenseDate=row.date;
      if(id)list[index]=row;else list.push(row);
    }
    persist(x);
  }
});

export function demoBudgets(x,{start,end}) {
  return x.budgets.filter(b=>b.starts<=end&&(!b.ends||b.ends>=start)).map(b=>{
    const once=b.kind==="ONCE", from=once?b.starts:start, until=once?b.ends:end;
    const spent=matching(x,{start:from,end:until,kind:"EXPENSE",categoryId:b.categoryId}).reduce((n,e)=>n+toCents(e.amount),0)/100;
    const percent=Math.floor(spent*10000/b.amount)/100, remaining=Math.max(0,b.amount-spent);
    const daysRemaining=Math.max(0,1+(Date.parse(until)-Date.parse(today()))/86400000);
    return {budget:b,start:from,end:until,spent,percent,remaining,exceeded:Math.max(0,spent-b.amount),
      daysRemaining,daily:daysRemaining?remaining/daysRemaining:0,status:percent>=100?"Exhausted":percent>=90?"Near limit":percent>=70?"Caution":"Healthy"};
  });
}

function following(r,date) {
  const d=new Date(date);
  const months={MONTHLY:1,QUARTERLY:3,YEARLY:12}[r.frequency];
  if(months){
    d.setUTCMonth(d.getUTCMonth()+months+1,0);
    d.setUTCDate(Math.min(+r.starts.slice(8),d.getUTCDate()));
  }else d.setUTCDate(d.getUTCDate()+(r.frequency==="WEEKLY"?7:r.frequency==="CUSTOM"?+r.everyDays:1));
  const next=d.toISOString().slice(0,10);
  return r.ends&&next>r.ends?null:next;
}
function demoPost(x,r){
  const date=r.nextDate,id=x.nextExpense++;
  x.expenses.push({...r,date,expenseDate:date,id});
  (x.history[r.id]??=[]).push({scheduledDate:date,entryId:id,amount:r.amount});
  r.lastDate=date;
  r.nextDate=following(r,date);
}
export function demoSchedule(x,{start=today(),end=new Date(Date.now()+29*86400000).toISOString().slice(0,10)}={}){
  const upcoming=[];
  let annual=0;
  for(const r of x.rules.filter(r=>!r.paused&&!r.cancelled&&r.nextDate)){
    const times={MONTHLY:12,QUARTERLY:4,YEARLY:1,WEEKLY:52,DAILY:365}[r.frequency]||365/r.everyDays;
    if(r.kind==="EXPENSE")annual+=Math.round(toCents(r.amount)*times);
    for(let d=r.nextDate,i=0;d&&d<=end&&i<1000;d=following(r,d),i++)if(d>=start)upcoming.push({...r,date:d});
  }
  return {rules:x.rules,annual:annual/100,monthly:Math.round(annual/12)/100,upcoming:upcoming.sort((a,b)=>a.date.localeCompare(b.date))};
}

export function demoReport(x,f) {
  const transactions=matching(x,f);
  const buckets=transactions.map(e=>({...e,dayKey:e.date,quantity:1,largest:e.amount}));
  const start=f.start||transactions.map(e=>e.date).sort()[0]||today(),end=f.end||today();
  function compute(rows,date) {
    const accounts=balances(x,date).filter(a=>!f.accountId||+f.accountId===a.id);
    const sum=(list,key)=>list.reduce((n,item)=>n+toCents(key(item)),0);
    const incoming=sum(rows.filter(e=>e.kind==="INCOME"),e=>e.amount);
    const spent=sum(rows.filter(e=>e.kind==="EXPENSE"),e=>e.amount);
    const a=sum(accounts,a=>Math.max(0,a.balance)),l=sum(accounts,a=>Math.max(0,-a.balance));
    const savings=(incoming-spent)/100;
    return {income:incoming/100,expenses:spent/100,assets:a/100,liabilities:l/100,netWorth:(a-l)/100,
      savings,cashFlow:savings,savingsRate:incoming?(incoming-spent)*100/incoming:null,cardOutstanding:sum(accounts,a=>a.outstanding)/100};
  }
  const summary=compute(transactions,end),trend=[];
  for(let m=start.slice(0,7);m<=end.slice(0,7)&&trend.length<120;m=shiftMonth(m,1)){
    const close=new Date(Date.parse(shiftMonth(m,1)+"-01")-86400000).toISOString().slice(0,10);
    const t=compute(transactions.filter(e=>e.date.startsWith(m)),close>end?end:close);
    trend.push({...t,start:m+"-01",end:close,complete:m+"-01">=start&&close<=end&&close<today(),rate:t.savingsRate});
  }
  const spend=buckets.filter(b=>b.kind==="EXPENSE");
  return {summary,trend,transactions,buckets,start,end,accounts:balances(x,end).filter(a=>!f.accountId||a.id===+f.accountId),commitments:demoSchedule(x),
    budgets:demoBudgets(x,{start,end}).filter(b=>b.budget.active),
    averageExpense:summary.expenses/Math.max(1,spend.length),
    dailyAverage:summary.expenses/Math.max(1,1+(Date.parse(end)-Date.parse(start))/86400000),
    largestExpense:Math.max(0,...spend.map(b=>b.amount))};
}
