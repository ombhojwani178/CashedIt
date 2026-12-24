import React,{useState,useEffect,useRef} from "react";
import {useQuery} from "@tanstack/react-query";
import {Link,useSearchParams} from "react-router-dom";
import {Plus,Wallet,Landmark,Smartphone,CreditCard,Banknote,ArrowRightLeft} from "lucide-react";
import {kinds,methods,accountTypes,label,financeApi} from "./ledger.js";
import {today,formatMoney,toCents,formatDate,shiftMonth} from "./finance.js";
import {period} from "./account.js";

export const rupees = v=>formatMoney(toCents(v??0));
export const btn="btn secondary";
const icons={Wallet,Bank:Landmark,Phone:Smartphone,Card:CreditCard,Cash:Banknote};
export const choices=xs=>xs.map(x=>[x.id,x.name]);

export function Select({title,value,onChange,options,empty,required=false}) {
  return <label>{title}<select value={value??""} required={required} onChange={e=>onChange(e.target.value)}>
    {empty&&<option value="">{empty}</option>}
    {options.map(o=>Array.isArray(o)?<option key={o[0]} value={o[0]}>{o[1]}</option>:<option key={o} value={o}>{label(o)}</option>)}
  </select></label>
}

export function Editor({title,initial,onSave,close,children}) {
  const [row,set]=useState(initial),[error,fail]=useState(""),[busy,wait]=useState(false);
  const ref=useRef(null);
  useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[]);
  const change=patch=>set(v=>({...v,...patch}));
  const input=(field,title,type="text",props={})=><label>{title}<input type={type} required
    value={row[field]??""} onChange={e=>change({[field]:e.target.value})} {...props}/></label>;
  const select=(field,title,options,empty,required=true)=><Select {...{title,options,empty,required}} value={row[field]} onChange={v=>change({[field]:v})}/>;
  const check=(field,title)=><label className="tick"><input type="checkbox" checked={!!row[field]} onChange={e=>change({[field]:e.target.checked})}/>{title}</label>;
  return <dialog className="dialog fin" aria-label={title} ref={ref} onCancel={e=>{e.preventDefault();if(!busy)close()}}>
    <h2>{title}</h2>
    <form onSubmit={async e=>{e.preventDefault();wait(true);try{await onSave(row);close()}catch(ex){fail(ex.message)}finally{wait(false)}}}>
      {children({row,change,input,select,check})}
      {error&&<p className="account-error" role="alert">{error}</p>}
      <div className="dialog-actions"><button className={btn} type="button" disabled={busy} onClick={close}>Cancel</button>
      <button className="btn primary" disabled={busy}>{busy?"Saving…":"Save"}</button></div>
    </form>
  </dialog>
}

export function EntryFields({form,accounts,categories,rule=false}) {
  const {row,input,change,select}=form;
  const active=accounts.filter(a=>!a.archived), transfer=row.kind==="TRANSFER";
  return <>
    <div className="segmented">{kinds.slice(0,rule?2:3).map(k=><button type="button" key={k} aria-pressed={k===row.kind}
      onClick={()=>change({kind:k,categoryId:"",destinationId:""})}>{label(k)}</button>)}</div>
    {input("title","Title","text",{maxLength:100})}
    <div className="fin-grid">
      {input("amount","Amount · INR","number",{min:0.01,step:"0.01",max:"9999999999.99"})}
      {!rule&&input("date","Date","date",{max:today()})}
      {select("accountId",transfer?"From":"Account",choices(active),"Select account")}
      {transfer?select("destinationId","To",choices(active.filter(a=>a.id!==+row.accountId)),"Select destination"):
        select("categoryId","Category",choices(categories.filter(c=>(c.kind||"EXPENSE")===row.kind)),"Select category")}
      {select("paymentMethod","Payment method",methods)}
    </div>
    {input("description","Notes (optional)","text",{required:false,maxLength:500})}
    {!active.length&&<p role="alert">Create or restore a financial account first.</p>}
    {!transfer&&!categories.some(c=>(c.kind||"EXPENSE")===row.kind)&&<p role="alert">Create a matching category on the Categories page first.</p>}
  </>
}
export function cleanEntry(row) {
  return {...row,accountId:+row.accountId,categoryId:row.kind==="TRANSFER"?null:+row.categoryId,
    destinationId:row.kind==="TRANSFER"?+row.destinationId:null};
}
export const initialEntry=accounts=>({kind:"EXPENSE",date:today(),paymentMethod:"UPI",
  accountId:accounts.find(a=>a.preferred)?.id||accounts.find(a=>!a.archived)?.id||""});

export function Accounts({accounts,save,api}) {
  const [edit,set]=useState(null),[error,fail]=useState("");
  const data=a=>({...a,opening:a.kind==="CREDIT_CARD"?Math.abs(a.opening):a.opening});
  async function action(a,patch) {
    if(!patch&&!window.confirm("Delete this empty account?"))return;
    try{await save(()=>api.write("accounts",a.id,patch?{...data(a),...patch}:null),"Accounts updated.");fail("")}
    catch(e){fail(e.message)}
  }
  return <div className="fin">
    <div className="page-heading"><h1>Accounts</h1><button className="btn primary" onClick={()=>set({kind:"SAVINGS",opening:0,colour:"#829d83",icon:"Bank"})}>New account</button></div>
    <p>Track balances manually. Use nicknames only. Never enter card numbers, passwords or banking credentials.</p>
    {error&&<p role="alert">{error}</p>}
    {!accounts.length&&<div className="panel">Add your first account to start recording transactions.</div>}
    <div className="fin-cards">{accounts.map(a=>{
      const Icon=icons[a.icon]||Wallet,card=a.kind==="CREDIT_CARD";
      return <section key={a.id} className="panel">
        <div className="fin-line"><Icon color={a.colour}/><small>{label(a.kind)} {a.archived?"· Archived":a.preferred?"· Default":""}</small></div>
        <h2>{a.name}</h2><strong className="mono">{rupees(a.balance)}</strong>
        {card&&<p>Outstanding {rupees(a.outstanding)} of {rupees(a.creditLimit)} · Bill day {a.billingDay} · Due day {a.dueDay}</p>}
        <p>{a.description}</p><p>Income {rupees(a.income)} · Spent {rupees(a.spending)}</p>
        <Link className="text-link" to={"/transactions?accountId="+a.id}>{a.movements} transactions →</Link>
        <div className="fin-tools"><button onClick={()=>set(data(a))}>Edit</button>
          {!a.preferred&&!a.archived&&<button onClick={()=>action(a,{preferred:true})}>Make default</button>}
          <button onClick={()=>action(a,{archived:!a.archived,preferred:false})}>{a.archived?"Restore":"Archive"}</button>
          {!a.movements&&<button onClick={()=>action(a,null)}>Delete</button>}
        </div></section>})}</div>
    {edit&&<Editor title="Account details" initial={edit} close={()=>set(null)}
      onSave={row=>save(()=>api.write("accounts",row.id,{...row,creditLimit:row.creditLimit||null,billingDay:row.billingDay||null,dueDay:row.dueDay||null}),"Account saved.")}>
      {({row,input,select,check})=><>
        {input("name","Account nickname","text",{maxLength:70})}
        {select("kind","Type",accountTypes)}
        {input("opening",row.kind==="CREDIT_CARD"?"Opening outstanding · INR":"Opening balance · INR","number",{step:"0.01",min:row.kind==="CREDIT_CARD"?0:undefined})}
        {row.kind==="CREDIT_CARD"&&<>{input("creditLimit","Credit limit","number",{min:0.01,step:"0.01"})}
          <div className="fin-grid">{input("billingDay","Billing day","number",{min:1,max:31})}{input("dueDay","Payment due day","number",{min:1,max:31})}</div></>}
        <div className="fin-grid">{input("colour","Colour","color")}{select("icon","Icon",Object.keys(icons))}</div>
        {input("description","Description (optional)","text",{required:false,maxLength:300})}
        {!row.archived&&check("preferred","Default account")}
      </>}
    </Editor>}
  </div>
}

export function days(date,n) {
  return new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
}
export function dates(preset,prefs) {
  const end=today();
  const current=period(prefs,0,end,"month");
  if(preset==="all"||preset==="custom")return {};
  if(preset==="year")return {start:end.slice(0,4)+"-01-01",end};
  if(preset==="previous")return {start:period(prefs,-1,end,"month").start,end:days(current.start,-1)};
  if(preset==="week")return {start:period(prefs,0,end,"week").start,end};
  if(["today","7","30"].includes(preset))return {start:days(end,1-(+preset||1)),end};
  return {start:period(prefs,1-(+preset||1),end,"month").start,end};
}
export function Filters({value,set,accounts,categories,prefs}) {
  const select=(name,title,options)=><Select {...{title,options}} value={value[name]} empty="All"
    onChange={v=>set({...value,[name]:v})}/>;
  return <div className="filters-fin">
    <Select title="Period" value={value.preset||"all"} onChange={v=>set({...value,start:"",end:"",...dates(v,prefs),preset:v})}
      options={[["all","All time"],["today","Today"],["7","Last 7 days"],["30","Last 30 days"],["week","This week"],["month","Financial month"],["previous","Previous month"],["3","Last 3 months"],["6","Last 6 months"],["year","Current year"],["custom","Custom dates"]]}/>
    {value.preset==="custom"&&["start","end"].map(k=><label key={k}>{label(k)}<input type="date" value={value[k]||""} onChange={e=>set({...value,[k]:e.target.value})}/></label>)}
    {select("accountId","Account",choices(accounts))}
    {select("categoryId","Category",categories.map(c=>[c.id,c.name+" · "+label(c.kind||"EXPENSE")]))}
    {select("kind","Type",kinds)}
    {select("paymentMethod","Method",methods)}
  </div>
}

export function Entries({items,accounts,prefs,edit,remove}) {
  const account=id=>accounts.find(a=>a.id===id)?.name;
  return !items.length?<p>No transactions in this selection.</p>:items.map(e=>
    <div key={e.id} className="entry-line">
      <div><strong>{e.title}</strong><p>{formatDate(e.date,prefs?.dateFormat)} · {account(e.accountId)} {e.destinationId?"→ "+account(e.destinationId):"· "+e.categoryName} · {label(e.paymentMethod)}</p>
        {e.description&&<p>{e.description}</p>}</div>
      <div className="mono">{e.kind==="INCOME"?"+":e.kind==="TRANSFER"?"↔ ":"−"}{rupees(e.amount)}</div>
      {edit&&<div className="fin-tools"><button onClick={()=>edit(e)}>Edit</button><button onClick={()=>remove(e)}>Delete</button></div>}
    </div>);
}
export function Transactions({accounts,categories,save,api,scope,prefs,edit,Reports}) {
  const [params]=useSearchParams();
  const [filters,set]=useState({accountId:params.get("accountId")||"",page:0,size:15,sort:"newest"});
  const [error,fail]=useState("");
  const change=v=>set({...v,page:0});
  const q=useQuery({queryKey:[...scope,"transactions",filters],queryFn:()=>api.get("transactions",filters)});
  async function remove(e){
    if(!window.confirm("Delete "+e.title+"? This updates account balances."))return;
    try{await save(()=>api.write("transactions",e.id,null),"Transaction deleted.");
      if(filters.page&&q.data.items.length===1)set({...filters,page:filters.page-1});
    }catch(ex){fail(ex.message)}
  }
  return <div className="fin"><h1>Transactions</h1>
    <Filters {...{accounts,categories,prefs}} value={filters} set={change}/>
    <Reports api={api} filters={filters}/>
    <section className="panel">
      <div className="fin-line"><input type="search" aria-label="Search transactions" placeholder="Search transactions" onChange={e=>change({...filters,search:e.target.value})}/>
        <Select title="Sort" options={["newest","oldest","highest","lowest"]} value={filters.sort} onChange={sort=>change({...filters,sort})}/></div>
      {error&&<p role="alert">{error}</p>}
      {q.isPending?<p className="skeleton">Loading…</p>:q.error?<p role="alert">{q.error.message}</p>:<>
        <Entries {...{accounts,prefs,edit,remove}} items={q.data.items}/>
        <div className="fin-line"><button className={btn} disabled={!filters.page} onClick={()=>set({...filters,page:filters.page-1})}>Previous</button>
          <small>{q.data.total} records · Page {filters.page+1}</small>
          <button className={btn} disabled={(filters.page+1)*filters.size>=q.data.total} onClick={()=>set({...filters,page:filters.page+1})}>Next</button>
        </div></>}
    </section>
  </div>
}
