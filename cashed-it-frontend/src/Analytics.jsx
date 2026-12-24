import {period} from "./account.js";
import React,{useState} from "react";
import {Link} from "react-router-dom";
import {useQuery} from "@tanstack/react-query";
import {ResponsiveContainer,ComposedChart,Bar,Line,CartesianGrid,XAxis,YAxis,Tooltip,Legend} from "recharts";
import {Entries,Filters,dates,rupees,btn,days} from "./Ledger.jsx";
import {Upcoming} from "./Recurring.jsx";
import {BudgetBars} from "./Budgets.jsx";
import {today,toCents,formatDate} from "./finance.js";
import {label} from "./ledger.js";
import {group,saveReport} from "./reports.js";

const pct=n=>n==null?"—":Number(n).toFixed(1)+"%";
const weekday=day=>new Date(day).toLocaleDateString("en-GB",{weekday:"long",timeZone:"UTC"});
const names={income:"Income",expenses:"Expenses",netWorth:"Net worth",rate:"Savings rate",savings:"Net flow",planned:"Planned",actual:"Actual",category:"Category"};
function Chart({title,rows,series,lines=false}) {
  return <section className="panel">
    <h2>{title}</h2>
    {!rows.length?<p>No records in this period.</p>:<div className="finance-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{top:10,left:5,right:12,bottom:2}}>
          <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5"/>
          <XAxis dataKey="tag" axisLine={false} tickLine={false} tick={{fontSize:11,fill:"var(--secondary)"}}/>
          <YAxis width={57} tickFormatter={v=>new Intl.NumberFormat("en-IN",{notation:"compact"}).format(v)}
            axisLine={false} tickLine={false} tick={{fontSize:11,fill:"var(--secondary)"}}/>
          <Tooltip cursor={{fill:"var(--hover)"}} contentStyle={{background:"var(--surface)",border:"1px solid var(--border)",borderRadius:10}}
            formatter={(v,key)=>key==="Savings rate"?pct(v):rupees(v)}/>
          <Legend wrapperStyle={{fontSize:12}}/>
          {series.map((key,i)=>lines||key==="savings"?
            <Line key={key} dataKey={key} name={names[key]} stroke={"var(--chart-"+(i+1)+")"} strokeWidth={2} dot={{r:3}}/>:
            <Bar key={key} name={names[key]} dataKey={key} fill={"var(--chart-"+(i+1)+")"} radius={[4,4,0,0]} maxBarSize={38}/>)}
        </ComposedChart>
      </ResponsiveContainer>
    </div>}
  </section>;
}

function Distribution({title,items}){
  const total=items.reduce((sum,g)=>sum+g.cents,0);
  return <section className="panel"><h2>{title}</h2>
    {!items.length&&<p>No matching expenses.</p>}
    {items.map((g,i)=><div className="distribution" key={g.name}>
      <div className="fin-line"><span>{g.name}</span><span>{rupees(g.amount)} · {pct(total?100*g.cents/total:0)}</span></div>
      <div><i style={{width:(total?100*g.cents/total:0)+"%",background:"var(--chart-"+(i%6+1)+")"}}/></div>
    </div>)}
  </section>;
}

function Heatmap({report:r,items,prefs}) {
  const [cursor,move]=useState(0);
  const end=days(r.end,-cursor*91);
  const start=days(end,-90)<r.start?r.start:days(end,-90);
  const amounts=new Map(group(items,b=>b.dayKey).map(g=>[g.name,g.amount]));
  const max=Math.max(1,...amounts.values());
  const week=["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
  if(prefs?.weekStart!=="sunday")week.push(week.shift());
  const cells=[];
  for(let date=start;date<=end;date=days(date,1)){
    const v=amounts.get(date)||0;
    const text=formatDate(date,prefs?.dateFormat)+" · "+rupees(v);
    cells.push(<span key={date} tabIndex={0} title={text} aria-label={text}
      style={{gridColumnStart:date===start?week.indexOf(weekday(date).slice(0,3))+1:undefined,
        background:"color-mix(in srgb,var(--accent) "+Math.round(90*v/max)+"%,var(--bg))",color:v>max*.55?"var(--on-accent)":"var(--text)"}}>{+date.slice(8)}</span>);
  }
  return <section className="panel"><h2>Spending calendar</h2>
    <div className="fin-line"><button disabled={start<=r.start} onClick={()=>move(cursor+1)}>← Earlier</button>
      <small>{start} – {end}</small><button disabled={!cursor} onClick={()=>move(cursor-1)}>Later →</button></div>
    <div className="heat">{week.map(w=><small key={w}>{w}</small>)}{cells}</div>
    <p>Daily intensity · ₹0 to {rupees(max)}</p></section>;
}

export function ReportButtons({api,filters}) {
  const [busy,set]=useState(false),[error,fail]=useState("");
  async function run(kind){
    set(true);fail("");
    try{saveReport(await api.get("reports",filters),kind)}
    catch(e){fail(e.message)}finally{set(false)}
  }
  return <div className="fin-tools">
    <button disabled={busy} onClick={()=>run("history")}>Transactions CSV</button>
    <button disabled={busy} onClick={()=>run("report")}>Report CSV</button>
    <button disabled={busy} onClick={()=>run("pdf")}>Print / Save PDF</button>
    {busy&&"Preparing…"}{error&&<p role="alert">{error}</p>}
  </div>;
}

function Metrics({pairs}){
  return <div className="figures">{pairs.map(([title,value])=><div key={title}><small>{title}</small><strong className="mono">{value}</strong></div>)}</div>;
}

export default function Analytics({shared,overview=false,user}) {
  const {api,scope,prefs,accounts,categories}=shared;
  const preset=overview?prefs?.dashboardRange||"month":"6";
  const [selection,set]=useState(()=>({preset,...dates(preset,prefs)}));
  const [offset,move]=useState(0);
  const range=period(prefs||{},offset,today(),preset);
  const filters=overview?{start:range.start,end:offset?days(range.end,-1):today()}:selection;
  const context={start:period(prefs||{},-5,filters.end||today(),"month").start,end:filters.end};
  const q=useQuery({queryKey:[...scope,"analytics",filters],queryFn:()=>api.get("analytics",filters),refetchInterval:60000});
  const recent=useQuery({queryKey:[...scope,"recent",filters],queryFn:()=>api.get("transactions",{...filters,size:5}),enabled:overview,refetchInterval:60000});
  const history=useQuery({queryKey:[...scope,"analytics","context",context],queryFn:()=>api.get("analytics",context),enabled:overview,refetchInterval:60000});
  return <div className="fin">
    <header className="page-heading"><div><h1>{overview?"Overview":"Analytics"}</h1>
      <p>{overview?(user?"Welcome back, "+user.fullName.split(/\s+/)[0]+".":"Fictional demo workspace."):"Explore your financial history."}</p></div>
      {overview&&<div className="fin-line">
        <button aria-label="Previous period" onClick={()=>move(offset-1)}>←</button>
        <button onClick={()=>move(0)} title="Return to current period">{range.label}</button>
        <button aria-label="Next period" disabled={!offset} onClick={()=>move(offset+1)}>→</button>
      </div>}
      {!overview&&<ReportButtons {...{api,filters}}/>}
    </header>
    {!overview&&<Filters {...{accounts,categories,prefs}} value={filters} set={set}/>}
    {q.isPending?<div className="panel skeleton">Calculating totals…</div>:q.error?<p role="alert">{q.error.message}</p>:
      <Results {...{overview,shared,filters}} report={q.data} trendReport={overview&&history.data?history.data:q.data} recent={recent.data?.items||[]}/>}
  </div>;
}

function Results({report:r,trendReport,overview,shared,filters,recent}){
  const {prefs,api,scope,accounts,categories}=shared;
  const s=r.summary;
  const trend=trendReport.trend.map(t=>({...t,tag:t.start.slice(0,7)}));
  const spending=r.buckets.filter(b=>b.kind==="EXPENSE");
  const daily=new Map(group(spending,b=>b.dayKey).map(g=>[g.name,g.amount]));
  const dailyRows=[];
  if(overview)for(let d=r.start;d<=r.end;d=days(d,1))dailyRows.push({tag:d.slice(5),expenses:daily.get(d)||0});
  const parts=group(spending,b=>b.categoryName);
  const methods=group(spending,b=>label(b.paymentMethod));
  const weekdays=group(spending,b=>weekday(b.dayKey));
  const split=group(spending,b=>[0,6].includes(new Date(b.dayKey).getUTCDay())?"Weekend":"Weekdays");
  const frequent=[...parts].sort((a,b)=>b.count-a.count)[0];
  const complete=trend.filter(t=>t.complete&&(t.income>0||t.expenses>0));
  const ranked=[...complete].sort((a,b)=>b.savings-a.savings);
  const [previous,last]=complete.slice(-2);
  const top=parts[0]?.name;
  const categoryTrend=trend.map(t=>({...t,category:spending.filter(b=>b.categoryName===top&&b.dayKey>=t.start&&b.dayKey<=t.end).reduce((v,b)=>v+toCents(b.amount),0)/100}));
  const limits=r.budgets.filter(u=>u.budget.kind==="MONTHLY"&&!u.budget.categoryId);
  const yearly=r.commitments.annual;
  const recurrent=r.commitments.rules.filter(t=>t.kind==="EXPENSE"&&!t.paused&&!t.cancelled&&t.nextDate);
  const recurringParts=group(recurrent.map(t=>({...t,amount:t.amount*({DAILY:365,WEEKLY:52,MONTHLY:12,QUARTERLY:4,YEARLY:1}[t.frequency]||365/t.everyDays)/12})),
    t=>categories.find(c=>c.id===t.categoryId)?.name||"Other");
  const exceeded=group(r.budgets.filter(u=>u.exceeded>0&&u.budget.categoryId&&u.end<today()).map(u=>({...u,amount:u.exceeded})),
    u=>categories.find(c=>c.id===u.budget.categoryId)?.name||"Other");
  const ratio=limits.length===1?limits[0].percent:null;
  return <>
    <section className="panel balance-hero">
      <div><span className="eyebrow">{filters.accountId?"Account balance":"Net worth"} · {r.end}</span>
        <div className="balance-number">{rupees(s.netWorth)}</div>
        <p>Available {rupees(s.assets)} · Liabilities {rupees(s.liabilities)}</p>
      </div>
      <div><small>{r.start} — {r.end}</small>
        <Metrics pairs={[["Income",rupees(s.income)],["Expenses",rupees(s.expenses)],["Savings / net flow",rupees(s.savings)],["Savings rate",pct(s.savingsRate)],["Card debt",rupees(s.cardOutstanding)],["Overall budget",pct(ratio)]]}/>
      </div>
    </section>
    {!accounts.length&&<section className="panel"><h2>Start with an account</h2><p>Add your cash, bank or card balance. Opening balances stay out of income.</p><Link className="text-link" to="/accounts">Set up accounts →</Link></section>}
    <div className="report-grid">
      <Chart title={overview?"Income & spending · six months":"Income, expenses & net flow"} rows={trend} series={["income","expenses","savings"]}/>
      <Chart title="Closing net worth" rows={trend} series={["netWorth"]} lines/>
    </div>
    {overview&&<Chart title="Daily spending" rows={dailyRows} series={["expenses"]}/>}
    <p>Balances include opening amounts and all postings through the closing date, independent of category and payment filters. Historical balances assume opening amounts existed before the first posting.</p>
    <div className="report-grid">
      <Distribution title="Spending distribution" items={parts}/>
      <section className="panel"><h2>Account balances</h2>
        {r.accounts.map(a=><div key={a.id} className="entry-line"><Link to={"/transactions?accountId="+a.id}>{a.name} {a.archived?"· Archived":""}</Link><strong>{rupees(a.balance)}</strong></div>)}
        <Link className="text-link" to="/accounts">Manage accounts →</Link>
      </section>
      <section className="panel"><h2>Budget progress</h2><p>Whole budget periods · all payment methods and accounts</p>
        <BudgetBars items={r.budgets.slice(-6)}/><Link className="text-link" to="/budgets">All budgets →</Link></section>
      {overview?<Upcoming {...{api,scope,prefs}}/>:<Distribution title="Payment methods" items={methods}/>}
    </div>
    <section className="panel"><h2>Financial highlights</h2>
      {!r.buckets.length&&<p>Add transactions to see spending patterns.</p>}
      {s.savingsRate!=null&&<p>Net savings are {pct(s.savingsRate)} of income for the selected dates.</p>}
      {weekdays.length>0&&<p>{weekdays[0].name} has the highest total spending · {rupees(weekdays[0].amount)}.</p>}
      {previous&&last&&days(previous.end,1)===last.start&&previous.expenses>0&&<p>Spending changed by {pct((last.expenses-previous.expenses)*100/previous.expenses)} in {last.tag} compared with {previous.tag} (completed periods).</p>}
      {yearly>0&&<p>Active recurring expenses are estimated at {rupees(r.commitments.monthly)} per month.</p>}
      {r.budgets.filter(u=>u.percent>=70).slice(-4).map(u=><p key={u.budget.id+u.start}>{u.budget.name} · {u.start} · {pct(u.percent)} utilized · {u.status}</p>)}
    </section>
    {overview?<section className="panel"><h2>Recent transactions</h2><Entries items={recent} {...{accounts,prefs}}/><Link className="text-link" to="/transactions">View transactions →</Link></section>:<>
      <div className="report-grid">
        <Chart title="Savings rate · %" rows={trend} series={["rate"]} lines/>
        <Chart title={top?top+" · highest spending category":"Category trend"} rows={categoryTrend} series={["category"]}/>
        <section className="panel"><h2>Spending behaviour</h2><Metrics pairs={[
          ["Daily average",rupees(r.dailyAverage)],["Average expense",rupees(r.averageExpense)],["Largest expense",rupees(r.largestExpense)],
          ["Most frequent",frequent?frequent.name+" · "+frequent.count:"—"],...split.map(g=>[g.name,rupees(g.amount)])]}/>
          {ranked.length>=2&&<p>Completed periods with activity · best savings {ranked[0].tag} ({rupees(ranked[0].savings)}) · lowest {ranked.at(-1).tag} ({rupees(ranked.at(-1).savings)})</p>}
          {trend.length>1&&<p>Change from first close to last · {rupees((toCents(trend.at(-1).netWorth)-toCents(trend[0].netWorth))/100)}</p>}
        </section>
        <Heatmap key={r.start+r.end} report={r} items={spending} prefs={prefs}/>
        <Chart title="Monthly overall budget" rows={limits.map(u=>({tag:u.start.slice(0,7),planned:u.budget.amount,actual:u.spent}))} series={["planned","actual"]}/>
        <section className="panel"><h2>Budget adherence</h2>
          <p>Completed periods within limit · {r.budgets.filter(u=>u.end<today()&&!u.exceeded).length} of {r.budgets.filter(u=>u.end<today()).length}</p>
          {exceeded.map(g=><p key={g.name}>{g.name} exceeded {g.count} times · {rupees(g.amount)} over</p>)}
        </section>
        <Distribution title="Recurring expenses · monthly estimate" items={recurringParts}/>
        <section className="panel"><h2>Next 30 days</h2><p>Current commitments · {rupees(yearly)} annualized expenses</p>
          {r.commitments.upcoming.map(e=><p key={e.id+e.date}>{e.date} · {e.title} · {label(e.kind)} {rupees(e.amount)}</p>)}
        </section>
      </div>
    </>}
  </>;
}
