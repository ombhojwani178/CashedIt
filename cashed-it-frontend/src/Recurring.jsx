import React,{useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {Editor,EntryFields,Select,days,btn,rupees,initialEntry,cleanEntry} from "./Ledger.jsx";
import {today} from "./finance.js";
import {label} from "./ledger.js";
import {period} from "./account.js";

export function Upcoming({api,scope,prefs}) {
  const [range,set]=useState("7"),[start,from]=useState(today()),[end,to]=useState(days(today(),29));
  const month=period(prefs,0,today(),"month");
  const params=range==="custom"?{start,end}:{start:today(),end:range==="month"?days(month.end,-1):days(today(),+range-1)};
  const q=useQuery({queryKey:[...scope,"upcoming",params],queryFn:()=>api.get("recurring",params)});
  return <section className="panel">
    <div className="fin-line"><h2>Upcoming</h2><Select title="Scheduled window" options={[["7","Next 7 days"],["30","Next 30 days"],["month","Financial month"],["custom","Custom dates"]]} value={range} onChange={set}/></div>
    {range==="custom"&&<div className="fin-grid"><label>From<input type="date" value={start} onChange={e=>from(e.target.value)}/></label>
      <label>Through<input type="date" value={end} onChange={e=>to(e.target.value)}/></label></div>}
    {q.isPending?<p>Loading…</p>:q.error?<p role="alert">{q.error.message}</p>:<>
      {q.data.rules.some(r=>!r.paused&&r.nextDate&&r.nextDate<today())&&<p>Past due items · check Recurring</p>}
      {!q.data.upcoming.length&&<p>Nothing scheduled in this window.</p>}
      <div className="scheduled">{q.data.upcoming.map(r=><div className="entry-line" key={r.id+r.date}>
        <div>{r.title}<p>{r.date} · {r.automatic?"Automatic":"Manual"} · Scheduled</p></div>
        <span>{r.kind==="INCOME"?"+":"−"}{rupees(r.amount)}</span>
      </div>)}</div></>}
  </section>;
}

export default function Recurring({api,scope,prefs,categories,accounts,save}) {
  const [edit,set]=useState(null),[selected,show]=useState(null),[error,fail]=useState(""),[busy,wait]=useState(false);
  const q=useQuery({queryKey:[...scope,"rules"],queryFn:()=>api.get("recurring"),refetchInterval:60000});
  const history=useQuery({queryKey:[...scope,"history",selected],queryFn:()=>api.get("recurring/"+selected+"/history"),enabled:!!selected});
  async function action(r,a) {
    if(a==="cancel"&&!confirm("Cancel this rule? Posted transactions will remain."))return;
    if(a==="resume"&&!confirm("Resume from today and skip paused dates?"))return;
    wait(true);
    try{await save(()=>api.write("recurring/"+r.id+"/"+a,null,{}),"Schedule updated.");fail("")}
    catch(e){fail(e.message)}finally{wait(false)}
  }
  return <div className="fin">
    <div className="page-heading"><h1>Recurring</h1><button className="btn primary" onClick={()=>set({...initialEntry(accounts),starts:today(),frequency:"MONTHLY",everyDays:1})}>New rule</button></div>
    {q.isPending?<p>Loading…</p>:q.error?<p role="alert">{q.error.message}</p>:<>
      <section className="panel"><h2>Recurring expenses</h2><strong>{rupees(q.data.monthly)} / month · {rupees(q.data.annual)} / year</strong>
        <p>Estimated from active rates, including manual expenses. End dates are not prorated.</p></section>
      <Upcoming {...{api,scope,prefs}}/>
      {error&&<p role="alert">{error}</p>}
      {!q.data.rules.length&&<p>Set up a regular payment or income to track its next date.</p>}
      <div className="fin-cards">{q.data.rules.map(r=><section className="panel" key={r.id}>
        <small>{label(r.kind)} · {r.frequency==="CUSTOM"?"Every "+r.everyDays+" days":label(r.frequency)}</small>
        <h2>{r.title}</h2><strong>{rupees(r.amount)}</strong>
        <p>{r.cancelled?"Cancelled":r.paused?"Paused":!r.nextDate?"Completed":(r.nextDate<=today()?"Due ":"Next ")+r.nextDate} · {r.automatic?"Automatic":"Manual"}</p>
        {r.lastDate&&<p>Last recorded {r.lastDate}</p>}
        <div className="fin-tools">
          {!r.cancelled&&<>
            <button onClick={()=>set(r)}>Edit</button>
            {r.nextDate&&<button disabled={busy} onClick={()=>action(r,r.paused?"resume":"pause")}>{r.paused?"Resume":"Pause"}</button>}
            {!r.paused&&!r.automatic&&r.nextDate&&r.nextDate<=today()&&<button disabled={busy} onClick={()=>action(r,"record")}>Record due</button>}
            <button disabled={busy} onClick={()=>action(r,"cancel")}>Cancel rule</button></>}
          <button onClick={()=>show(selected===r.id?null:r.id)}>History</button>
        </div>
        {selected===r.id&&(history.error?<p role="alert">{history.error.message}</p>:history.isPending?<p>Loading…</p>:history.data.length?
          history.data.map(h=><p key={h.scheduledDate}>{h.scheduledDate} · {h.entryId?rupees(h.amount):"Removed"}</p>):<p>No payments yet.</p>)}
      </section>)}</div>
    </>}
    {edit&&<Editor title="Recurring transaction" initial={edit} close={()=>set(null)} onSave={r=>{
      if(r.automatic&&r.starts<today()&&!confirm("Automatically post any missed dates since the start?"))return Promise.reject(Error("Choose a later start or manual recording."));
      return save(()=>api.write("recurring",r.id,{...cleanEntry(r),ends:r.ends||null}),"Rule saved.");
    }}>
      {form=><><EntryFields {...{form,categories,accounts}} rule/>
        {form.select("frequency","Repeat",["DAILY","WEEKLY","MONTHLY","QUARTERLY","YEARLY","CUSTOM"])}
        {form.row.frequency==="CUSTOM"&&form.input("everyDays","Every N days","number",{min:1,max:3650})}
        <div className="fin-grid">{form.input("starts","Start","date")}{form.input("ends","End (optional)","date",{required:false,min:form.row.starts})}</div>
        {form.check("automatic","Record automatically when due")}
      </>}
    </Editor>}
  </div>
}
