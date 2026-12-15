const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const sum = xs => xs.reduce((a,b)=>a+b,0);
const usd = n => n == null ? "N/A" : n.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0});
const pct = n => n == null ? "N/A" : (n>0?"+":"")+n.toFixed(2)+"%";
const sign = n => n == null || !n ? "" : n>0 ? "pos" : "neg";
const pair = (name,value) => `<div class="pair"><span>${name}</span><b>${value}</b></div>`;
const table = (head,rows) => `<div class="scroll"><table><thead><tr>${head.map(x=>"<th>"+x+"</th>").join("")}</tr></thead><tbody>${rows.map(r=>"<tr>"+r.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("")}</tbody></table></div>`;
const labels = ["Jan ’25","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec","Jan ’26"];
const cases = BOOKS.cases;
const explanations = {
  base:"Start with $250,000 in five fictional companies and cash.",
  early:"Deposit $50,000 on February 1. Leave it in cash.",
  middle:"Deposit $50,000 on July 1. Leave it in cash.",
  late:"Deposit $50,000 on December 1. Leave it in cash.",
  transfer:"Move $5,000 from Core to Reserve. No contribution, no gain.",
  split:"Double VRN shares and halve its price, unit basis and dividend per share.",
  call:"Collect $400 and recognize an equal liability. The open call ends at −$150, a $250 net gain.",
  gap:"Remove the June valuation. Do not interpolate the missing month.",
  stale:"Remove the current closing price for ORA.",
  duplicate:"Replay the KST purchase with its original transaction ID.",
  basis:"Remove the opening lot cost for TID, but keep the market value.",
  partial:"Remove one account statement from October’s combined valuation."
};
let key="base", tab="summary", view="returns", selected=12;
function openPanel(body) {
  $("content").innerHTML=body;
  $("drawer").showModal();
  $("drawer").scrollTop=0;
}
function options(keys) {
  return keys.map(k=>`<button class="scenario" data-case="${k}" aria-pressed="${key===k}">${cases[k].name}<span>${explanations[k]}</span></button>`).join("");
}
const faults=Object.keys(cases).slice(7);
$("faults").innerHTML=options(faults);
$("lab").onclick=()=>openPanel(`<small>Scenario lab / synthetic</small><h2>Change one assumption</h2>
<p>Each experiment starts from the same book. Compare results without stacking changes.</p>
<h3>Contribution timing</h3>${options(["early","middle","late"])}
<h3>Accounting events</h3>${options(["transfer","split","call"])}
<h3>Break the data</h3>${options(faults)}${options(["base"])}`);
$("method").onclick=()=>openPanel(`<small>Research notes</small><h2>How to read this book</h2>
<h3>Time-weighted return</h3><p>Link the 12 monthly growth factors after subtracting each period’s closing deposit. Contributions are not profits. Cash left idle changes subsequent exposure.</p>
<h3>Money-weighted return</h3><p>Solve for the annual rate that grows starting capital and dated contributions into the closing value using actual days over 365. No withdrawals in these examples.</p>
<h3>Risk &amp; benchmark</h3><p>Drawdown measures the flow-adjusted index below its prior high at monthly observations, not intraday lows. The comparison index is a fictional total-return series, not market data.</p>
<h3>Bookkeeping</h3><p>Opening positions start at cost. Dividends stay in cash. FIFO means oldest lots are sold first. The covered call is marked, not exercised. The allocation denominator is positive assets before option liabilities. No taxes, interest, fees or live prices.</p>`);
function inspect(symbol) {
  const h=cases[key].holdings.find(x=>x.symbol===symbol);
  openPanel(`<small>${h.symbol} / ${h.sector}</small><h2>${h.name}</h2>
    ${pair("Shares",h.units)}${pair("Closing price",h.price==null?"N/A":"$"+h.price.toFixed(2))}
    ${pair("Market value",usd(h.value))}${pair("Remaining basis",usd(h.basis))}
    ${pair("Realized gain",usd(h.realized))}${pair("Unrealized gain",usd(h.unreal))}
    ${pair("Dividends",usd(h.income))}${pair("Total contribution",usd(h.pnl))}
    <h3>Remaining FIFO lots</h3>${h.lots ? table(["Shares","Unit cost","Basis"],h.lots.map(([n,p])=>[n,usd(p),usd(n*p)])):"No supported opening cost."}
    <p>${symbol==="KST"?"The sale used 600 shares from the first lot and 20 from the second. Only the later lot remains.":"Contribution excludes any separate option position."}</p>`);
}
function choose(k) {
  key=k;
  if($("drawer").open) $("drawer").close();
  if(tab!=="audit" || !faults.includes(k)) tab="summary";
  view="returns"; selected=12;
  render();
  window.scrollTo(0,0);
}
$("reset").onclick=()=>choose("base");
document.addEventListener("click",e=>{
  const btn=e.target.closest("button");
  if(!btn)return;
  const d=btn.dataset;
  if(d.case) choose(d.case);
  if(d.tab||d.jump){tab=d.tab||d.jump;render();window.scrollTo(0,0)}
  if(d.view){view=d.view;selected=12;chart()}
  if(d.symbol)inspect(d.symbol);
});
function chart() {
  if(tab!=="summary")return;
  const book=cases[key], box=$("plot"), dollars=view==="values", risk=view==="risk";
  const series=dollars?book.values:risk?book.returns?.draw:book.returns?.curve;
  const bench=dollars?null:risk?BOOKS.bench.map((v,i)=>100*((v+100)/(100+Math.max(...BOOKS.bench.slice(0,i+1)))-1)):BOOKS.bench;
  all("[data-view]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.view===view));
  $("legend").innerHTML='<span><i class="dot"></i>'+(dollars?"Account value":risk?"Portfolio drawdown":"Time-weighted return")+'</span>'+(bench?'<span><i class="dot bench"></i>Sample index</span>':"");
  if(!series){
    box.innerHTML="<p>Series withheld. "+book.issues[0]+"</p>";
    $("readout").innerHTML='<button class="text" data-jump="audit">Review data integrity →</button>';
    return;
  }
  const w=box.clientWidth,h=w<500?235:255;
  const points=[...series,...(bench||[])].filter(v=>v!=null);
  const interval=dollars?40000:10;
  const min=Math.floor(Math.min(...points)/interval)*interval;
  const max=Math.ceil(Math.max(...points)/interval)*interval;
  const x=i=>48+i*(w-73)/12, y=v=>12+(max-v)*(h-46)/(max-min);
  const path=arr=>arr.map((v,i)=>v==null?"":(i===0||arr[i-1]==null?"M":"L")+x(i)+" "+y(v)).join(" ");
  let svg=`<svg role="img" tabindex="0" aria-label="Monthly ${view}. Arrow keys select observation." viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="wash" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#199568" stop-opacity=".26"/><stop offset="1" stop-color="#199568" stop-opacity=".015"/></linearGradient></defs>`;
  for(let v=min;v<=max;v+=interval){
    svg+=`<path d="M48 ${y(v)}H${w-24}" stroke="${v===0?"#9bb6aa":"#e0e5dc"}" stroke-dasharray="4 4"/><text x="1" y="${y(v)+4}" font-size="11" fill="#5e7268">${dollars?"$"+v/1000+"k":v+"%"}</text>`;
  }
  labels.forEach((label,i)=>{
    if(i%(w<480?3:1)===0)svg+=`<text text-anchor="middle" x="${x(i)}" y="${h-6}" font-size="11" fill="#53665b">${label}</text>`;
  });
  if(series.every(v=>v!=null))svg+=`<path d="${path(series)} L${x(12)} ${y(risk?0:min)} H48Z" fill="url(#wash)"/>`;
  if(bench)svg+=`<path d="${path(bench)}" fill="none" stroke="#b8863c" stroke-width="2.2" stroke-dasharray="6 4"/>`;
  svg+=`<path d="${path(series)}" fill="none" stroke="#087559" stroke-width="3" stroke-linejoin="round"/><g id="cursor"></g></svg>`;
  box.innerHTML=svg;
  function focus(i) {
    selected=Math.max(0,Math.min(i,12));
    const v=series[selected],fmt=dollars?usd:pct;
    $("cursor").innerHTML=`<path d="M${x(selected)} 10V${h-32}" stroke="#537c68" stroke-dasharray="2 3"/>`+
      (v==null?"":`<circle cx="${x(selected)}" cy="${y(v)}" r="6" fill="#087559" stroke="white" stroke-width="2"/>`);
    $("readout").innerHTML=`<b>${BOOKS.dates[selected]}</b><span>Portfolio <b>${fmt(v)}</b></span>`+
      (bench?`<span>Index <b>${pct(bench[selected])}</b></span>`:"<span>Deposit "+usd(book.flows[selected])+"</span>");
  }
  const el=box.querySelector("svg");
  el.onpointermove=el.onpointerdown=e=>focus(Math.round((e.clientX-el.getBoundingClientRect().left-48)*12/(w-73)));
  el.onkeydown=e=>{if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();focus(selected+(e.key==="ArrowLeft"?-1:1))}};
  focus(selected);
}
window.addEventListener("resize",chart);
function allocation(book,cash,close) {
  if(close==null)return "<p>Allocation withheld until all closing prices are available.</p>";
  const gross=close+book.liability;
  const slices=[...book.holdings.map(h=>[h.name,h.value]),["Cash",cash]].sort((a,b)=>b[1]-a[1]);
  const colors=["#123f35","#479575","#d5a554","#87b7a2","#707f9a","#b97661"];
  let offset=0;
  const arcs=slices.map(([,value],i)=>{
    const portion=100*value/gross;
    const arc=`<circle cx="90" cy="90" r="74" fill="none" stroke="${colors[i]}" stroke-width="21" pathLength="100" stroke-dasharray="${portion-.35} 100" stroke-dashoffset="${-offset}"/>`;
    offset+=portion;
    return arc;
  });
  return `<div class="ring"><svg viewBox="0 0 180 180" aria-hidden="true">${arcs.join("")}</svg><b>${(100*cash/gross).toFixed(1)}%<small>Cash</small></b></div>`+
    slices.map(([name,v],i)=>`<div class="key"><svg width="10" height="10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="${colors[i]}"/></svg><span>${name}</span><span>${(100*v/gross).toFixed(1)}%</span></div>`).join("")+
    (book.liability?'<p class="hint">Gross assets before the $150 option liability.</p>':"");
}
function bar(label,n,max,symbol) {
  const tag=symbol?"button":"div";
  const width=n==null?0:Math.abs(n)*100/max;
  return `<${tag} class="item" ${symbol?'data-symbol="'+symbol+'"':""}><strong>${label}</strong><svg width="100%" height="12" aria-hidden="true"><rect width="100%" height="12" fill="#edf0e8"/><rect height="12" width="${width}%" fill="${n<0?"#bf6a51":"#16825c"}"/></svg><span class="${sign(n)}">${usd(n)}</span></${tag}>`;
}
function render(){
  const s=cases[key], r=s.returns, hs=s.holdings, close=s.values.at(-1), net=sum(s.flows);
  const cash=sum(Object.values(s.cash));
  all("[data-tab]").forEach(b=>{const id=b.dataset.tab;$(id).hidden=id!==tab;b.setAttribute("aria-pressed",tab===id)});
  all("[data-case]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.case===key));
  $("reset").disabled=key==="base";
  $("notice").className=s.issues.length?"warn":"";
  $("notice").textContent=key==="base"?"":s.name+" · "+(s.issues[0]||explanations[key])+
    (net?" Profit is unchanged. TWR moved from "+pct(cases.base.returns.twr)+" to "+pct(r.twr)+".":"");
  const stats=[["Closing value",usd(close),usd(net)+" contributed",0],
    ["Investment profit",usd(s.profit),"Excludes contributions",s.profit],
    ["Time-weighted",pct(r?.twr),r?(r.twr-BOOKS.bench.at(-1)).toFixed(2)+" pp vs. index":"Missing valuation",r?.twr],
    ["Money-weighted",pct(r?.mwr),"Max drawdown "+pct(r?.worst),r?.mwr]];
  $("kpis").innerHTML=stats.map(([name,value,hint,n])=>`<div class="kpi"><small>${name}</small><strong class="${sign(n)}">${value}</strong><div class="hint">${hint}</div></div>`).join("");
  $("compare").hidden=!net;
  if(net){
    const timing=["early","middle","late"];
    $("compare").innerHTML="<h2>Same cash, different timing</h2><p>All three deposits stay in cash. Earlier deposits reduce exposure for longer. The money-weighted result also reflects how long each dollar was invested.</p>"+
      table(["Deposit date","Profit","Time-weighted","Money-weighted"],timing.map(k=>{
        const trial=cases[k];
        return [BOOKS.dates[trial.flows.findIndex(Boolean)],usd(trial.profit),pct(trial.returns.twr),pct(trial.returns.mwr)];
      }));
    $("compare").querySelectorAll("tbody tr")[timing.indexOf(key)].setAttribute("aria-current","true");
  }
  chart();
  $("allocation").innerHTML=allocation(s,cash,close);
  const link=h=>`<button data-symbol="${h.symbol}">${h.symbol} ↗<span>${h.name}</span></button>`;
  $("positions").innerHTML=table(["Company","Shares","Value","Profit"],hs.map(h=>[link(h),h.units,usd(h.value),`<b class="${sign(h.pnl)}">${usd(h.pnl)}</b>`]));
  $("bridge").innerHTML=pair("Opening value",usd(s.values[0]))+pair("External cash",usd(net))+pair("Investment profit",usd(s.profit))+pair("Closing value",usd(close))+
    '<p class="hint"><button class="text" data-jump="journal">Inspect ledger →</button></p>';
  const max=Math.max(...hs.map(h=>Math.abs(h.pnl||0)));
  $("attribution").innerHTML=hs.map(h=>bar(h.symbol,h.pnl,max,h.symbol)).join("")+(s.premium?bar("Call",s.premium-s.liability,max):"");
  $("income").innerHTML="<h3>"+usd(sum(s.income))+"</h3><p>Cash dividends only. Option premiums are separate.</p>"+[3,6,9,12].map((n,i)=>bar("Q"+(i+1),s.income[n],Math.max(...s.income))).join("");
  $("decomp").innerHTML=table(["Asset","Basis","Realized","Unrealized","Income","Profit"],hs.map(h=>[link(h),...[h.basis,h.realized,h.unreal,h.income,h.pnl].map(usd)]))+
    (s.premium?pair("Open call: premium less liability",usd(s.premium-s.liability)):"");
  $("events").innerHTML=s.events.map(([i,title,detail])=>`<div class="event"><small>${BOOKS.dates[i]}</small><b>${title}</b><p>${detail}</p></div>`).join("");
  $("cash").innerHTML=Object.entries(s.cash).map(([account,n])=>pair(account,usd(n))).join("")+pair("Open option liability",usd(-s.liability));
  $("observations").innerHTML=table(["As of","Deposit","Value"],s.values.map((v,i)=>[BOOKS.dates[i],usd(s.flows[i]),usd(v)]));
  const supported=hs.every(h=>h.pnl!=null);
  const checks=[["Valuations",!!r,s.values.filter(v=>v!=null).length+" / 13 complete. Linking needs both accounts and current marks."],
    ["Transaction IDs",key!=="duplicate",key==="duplicate"?"Repeated ID isolated. The original is still posted.":"No duplicate IDs detected."],
    ["Profit attribution",supported && sum(hs.map(h=>h.pnl))+s.premium-s.liability===s.profit,supported?"Holdings plus option result compared with endpoint profit.":"No complete gain breakdown without reliable marks and lot costs."],
    ["External flows",close!=null && close-s.values[0]-net===s.profit,"Closing value less opening value and net contributions."]];
  $("checks").innerHTML=checks.map(([label,ok,note])=>`<div class="check ${ok?"":"warn"}"><b>${label} · ${ok?"Pass":"Review"}</b><p>${note}</p></div>`).join("");
}
render();
