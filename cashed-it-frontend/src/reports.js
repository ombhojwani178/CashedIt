import {csvRows, toCents} from "./finance.js";

export function group(rows, key) {
  const groups=new Map();
  for(const b of rows){
    const name=key(b);
    const item=groups.get(name)||{name,cents:0,count:0};
    item.cents+=toCents(b.amount);
    item.count+=b.quantity||1;
    groups.set(name,item);
  }
  return [...groups.values()].sort((a,b)=>b.cents-a.cents).map(g=>({...g,amount:g.cents/100}));
}

export function sections(r) {
  const s=r.summary;
  const name=id=>r.accounts.find(a=>a.id===id)?.name||(id==null?"":"Account #"+id);
  return [
    ["Financial summary",["Income","Expenses","Cash flow","Savings","Savings rate (%)","Net worth"],
      [[s.income,s.expenses,s.cashFlow,s.savings,s.savingsRate??"—",s.netWorth]]],
    ["Accounts at close",["Account","Type","Balance","Card outstanding"],r.accounts.map(a=>[a.name,a.kind,a.balance,a.outstanding])],
    ["Spending by category",["Category","Count","Expenses"],group(r.buckets.filter(b=>b.kind==="EXPENSE"),b=>b.categoryName).map(g=>[g.name,g.count,g.amount])],
    ["Budget performance · whole periods",["Budget","Start","End","Limit","Spent","Utilization (%)"],
      r.budgets.map(u=>[u.budget.name,u.start,u.end,u.budget.amount,u.spent,u.percent])],
    ["Transactions",["Date","Title","Type","Account","Destination","Category","Method","Amount","Notes"],
      r.transactions.map(e=>[e.date,e.title,e.kind,name(e.accountId),name(e.destinationId),e.categoryName,e.paymentMethod,e.amount,e.description])]
  ];
}
export function reportCsv(r) {
  return csvRows([["Cashed It","INR",r.start,r.end],...sections(r).flatMap(([title,headers,rows])=>[[],[title],headers,...rows])]);
}
export function saveReport(r,format) {
  if(format!=="pdf"){
    const text=format==="history"?csvRows(sections(r).at(-1).slice(1).flatMap((v,i)=>i?v:[v])):reportCsv(r);
    const a=document.createElement("a");
    a.href=URL.createObjectURL(new Blob(["\ufeff",text],{type:"text/csv;charset=utf-8"}));
    a.download="cashed-it-"+format+"-"+r.start+"-"+r.end+".csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    return;
  }
  // Use the browser's PDF engine for searchable text, Unicode and repeated table headers.
  const report=document.createElement("article");
  report.className="print-report";
  const append=(parent,tag,text)=>{
    const el=document.createElement(tag);
    el.textContent=text??"";
    parent.append(el);
    return el;
  };
  append(report,"h1","cashed it.   /   Financial report");
  append(report,"p",r.start+" — "+r.end+"    ·    INR    ·    Private");
  for(const [title,headers,rows] of sections(r)){
    append(report,"h2",title);
    const table=append(report,"table");
    const head=append(append(table,"thead"),"tr");
    headers.forEach(h=>append(head,"th",h));
    const body=append(table,"tbody");
    for(const row of rows){
      const tr=append(body,"tr");
      row.forEach(cell=>append(tr,"td",cell));
    }
    if(!rows.length)append(report,"p","No matching records");
  }
  document.body.append(report);
  try{window.print()}finally{report.remove()}
}
