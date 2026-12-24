import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Editor,choices,days,btn,rupees} from "./Ledger.jsx";
import {period} from "./account.js";
import {today} from "./finance.js";

export function BudgetBars({items}) {
  return items.length?items.map(u=><div className="budget-bar" key={u.budget.id+u.start}>
    <div className="fin-line"><strong>{u.budget.name}</strong><small>{rupees(u.spent)} / {rupees(u.budget.amount)}</small></div>
    <progress aria-label={u.budget.name} className={u.percent>=90?"danger":u.percent>=70?"warn":""} value={Math.min(100,u.percent)} max="100"/>
    <p>{u.status} · {u.percent}% · {u.exceeded>0?rupees(u.exceeded)+" over":rupees(u.remaining)+" left"}</p>
  </div>):<p>No active limits for this period.</p>;
}

export default function Budgets({api,scope,categories,prefs,save}) {
  const [offset,move]=useState(0),[edit,set]=useState(null),[error,fail]=useState("");
  const month=period(prefs,offset,today(),"month");
  const q=useQuery({queryKey:[...scope,"budgets",month],queryFn:()=>api.get("budgets",{start:month.start,end:days(month.end,-1)})});
  const rows=q.data||[], active=rows.filter(u=>u.budget.active);
  const eligible=categories.filter(c=>c.kind!=="INCOME");
  function draft(u) {
    const b=u.budget;
    return {...b,starts:b.kind==="MONTHLY"?u.start:b.starts};
  }
  function store(row) {
    return save(()=>api.write("budgets",row.id,{...row,categoryId:+row.categoryId||null,ends:row.kind==="ONCE"?row.ends:null}),"Budget saved.");
  }
  async function action(u,remove) {
    if(remove&&!confirm("Delete this budget? Completed monthly limits will be preserved."))return;
    try{
      if(remove)await save(()=>api.write("budgets",u.budget.id,null),"Budget removed.");
      else await store({...draft(u),active:!u.budget.active});
      fail("");
    }catch(e){fail(e.message)}
  }
  return <div className="fin">
    <div className="page-heading"><h1>Budgets</h1><button className="btn primary" onClick={()=>set({kind:"MONTHLY",starts:month.start,active:true})}>New budget</button></div>
    <div className="fin-line"><button className={btn} onClick={()=>move(offset-1)}>← Previous</button>
      <strong>{month.label}</strong><button className={btn} onClick={()=>move(offset+1)}>Next →</button></div>
    {q.isPending?<p>Loading budgets…</p>:q.error?<p role="alert">{q.error.message}</p>:<>
      <section className="panel"><h2>Planned vs spent</h2>
        <p>Overall and category limits are tracked separately. Custom limits cover their entire date range.</p>
        <BudgetBars items={active}/>
      </section>
      {error&&<p role="alert">{error}</p>}
      <div className="fin-cards">{rows.map(u=>{
        const b=u.budget, historic=b.kind==="MONTHLY"&&(u.end<today()||b.ends);
        return <section className="panel" key={b.id+u.start}>
          <small>{categories.find(c=>c.id===b.categoryId)?.name||"Overall"} · {b.active?b.kind==="ONCE"?"One time":"Monthly":"Archived"}</small>
          <h2>{b.name}</h2><p>{u.start} – {u.end}</p><p>{b.description}</p>
          <strong className="mono">{rupees(u.remaining)} remaining</strong>
          <p>{u.daysRemaining} days left · {rupees(u.daily)} / day</p>
          {u.projected!=null&&u.daysRemaining>0&&<p>Projected spend · {rupees(u.projected)}</p>}
          {!historic&&<div className="fin-tools"><button onClick={()=>set(draft(u))}>Edit</button>
            <button onClick={()=>action(u,false)}>{b.active?"Archive":"Restore"}</button>
            <button onClick={()=>action(u,true)}>Delete</button></div>}
        </section>})}</div>
    </>}
    {edit&&<Editor initial={edit} title="Budget limit" onSave={store} close={()=>set(null)}>
      {({row,input,select})=><>
        {input("name","Budget name","text",{maxLength:80})}
        {input("amount","Limit · INR","number",{step:".01",min:".01"})}
        {select("kind","Period",[["MONTHLY","Monthly · repeats"],["ONCE","One time"]])}
        {select("categoryId","Scope",choices(eligible),"Overall spending",false)}
        {input("starts",row.kind==="MONTHLY"?"Apply from financial month containing":"Start date","date")}
        {row.kind==="ONCE"?input("ends","End date","date",{min:row.starts}):<p>Monthly edits apply from this financial period forward.</p>}
        {input("description","Notes","text",{required:false,maxLength:300})}
      </>}
    </Editor>}
  </div>;
}
