import { useMemo, useState } from 'react';
import { DEFAULT_FILTERS, densityGroups, filterAttempts, stats, type Filters } from '../analysis';
import { elapsedLabel } from '../game';
import { STRATEGIES, STRATEGY_LABEL, type Attempt } from '../types';
const COLORS={default:'#365eaa',marking:'#c58940',mixed:'#638b7b'};
function initialFilters():Filters { try { return {...DEFAULT_FILTERS,...JSON.parse(localStorage.getItem('killer-filters')||'{}')}; } catch { return {...DEFAULT_FILTERS}; } }
export function Analysis({history}:{history:Attempt[]}) {
  const [filters,setFilters]=useState<Filters>(initialFilters),[expanded,setExpanded]=useState(false);
  const records=useMemo(()=>filterAttempts(history,filters),[history,filters]),groups=useMemo(()=>densityGroups(records),[records]);
  function update(key:keyof Filters,value:string) { const next={...filters,[key]:value};setFilters(next);try{localStorage.setItem('killer-filters',JSON.stringify(next));}catch{/* Filters are optional preferences. */} }
  const maxX=Math.max(1,...groups.flatMap(g=>g.curve.map(p=>p[0])),...records.map(a=>a.elapsedMs/60000))*1.03;
  const maxY=Math.max(.001,...groups.flatMap(g=>g.curve.map(p=>p[1])))*1.12;
  const x=(v:number)=>65+v/maxX*760,y=(v:number)=>265-v/maxY*210;
  const format=(v:number|null)=>v===null?'—':elapsedLabel(v);
  const select=(label:string,key:keyof Filters,options:[string,string][]) => <label className="filter-field">{label}<select value={filters[key]} onChange={e=>update(key,e.target.value)}>{options.map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>;
  const yesNo:[string,string][]=[['all','Any'],['yes','On'],['no','Off']];
  return <section className="analysis-page"><div className="page-heading"><div><span className="eyebrow">YOUR RESULTS</span><h1>Analysis</h1><p>Compare your solving strategies.</p></div><span className="count-badge">{history.length} {history.length===1?'game':'games'}</span></div>
    <div className="analysis-card"><div className="section-heading"><div><h2>Time distribution</h2><p>{records.length} matching {records.length===1?'attempt':'attempts'}</p></div><button className="subtle-button" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Hide filters':'Filters'} <span className="filter-dot"/></button></div>
      {expanded&&<div className="filters">
        {select('Strategy','strategy',[['all','All strategies'],...STRATEGIES.map(s=>[s,STRATEGY_LABEL[s]] as [string,string])])}
        {select('Remove candidates','autoRemove',yesNo)}{select('Highlight matches','highlight',yesNo)}
        {select('Settings changed','changed',[['all','Any'],['no','Unchanged'],['yes','Changed']])}
        {select('Completion','completion',[['completed','Completed'],['abandoned','Unfinished'],['all','All attempts']])}
        {select('Solution revealed','revealed',[['no','Not revealed'],['yes','Revealed'],['all','Any']])}
        {select('Replayed puzzles','replay',[['all','Include replays'],['no','First attempts'],['yes','Replays only']])}
        <label className="filter-field">From<input type="date" value={filters.from} onChange={e=>update('from',e.target.value)}/></label><label className="filter-field">To<input type="date" value={filters.to} onChange={e=>update('to',e.target.value)}/></label>
        <button className="text-button" onClick={()=>{setFilters({...DEFAULT_FILTERS});try{localStorage.removeItem('killer-filters');}catch{}}}>Reset filters</button>
      </div>}
      <div className="chart-legend">{groups.map(g=><span key={g.strategy}><i style={{background:COLORS[g.strategy]}}/>{STRATEGY_LABEL[g.strategy]}<small>{g.values.length}</small></span>)}</div>
      {records.length>0?<><svg className="density-chart" viewBox="0 0 860 320" role="img" aria-label="Probability density of recorded playing time by strategy">
        {Array.from({length:5},(_,i)=><g key={i}><line x1="65" x2="825" y1={55+i*52.5} y2={55+i*52.5} stroke="#e7ebf0" strokeDasharray="3 5"/><text x="55" y={59+i*52.5} textAnchor="end">{((4-i)/4*maxY).toFixed(3)}</text></g>)}
        <line x1="65" x2="825" y1="265" y2="265" stroke="#bcc7d3"/>
        {Array.from({length:6},(_,i)=><text x={65+i*152} y="289" key={i} textAnchor="middle">{Math.round(maxX*i/5)}</text>)}
        <text x="445" y="316" textAnchor="middle">{filters.completion==='completed'?'Solve time':'Recorded play time'} (minutes)</text><text transform="translate(15 160) rotate(-90)" textAnchor="middle">Probability density</text>
        {groups.map((g,index)=><g key={g.strategy}>{g.curve.length?<path d={g.curve.map(([a,b],i)=>`${i?'L':'M'}${x(a).toFixed(2)},${y(b).toFixed(2)}`).join(' ')} fill="none" stroke={COLORS[g.strategy]} strokeWidth="2.6"/>:g.values.map((v,i)=><circle key={i} cx={x(v)} cy={255-index*13} r="4" fill={COLORS[g.strategy]}><title>{STRATEGY_LABEL[g.strategy]}: {v.toFixed(1)} minutes</title></circle>)}</g>)}
      </svg><p className="chart-note">{groups.some(g=>g.values.length>0&&!g.curve.length)?'Dots show observations. Curves appear with at least 5 games and varied times.':'Each curve has an area of one. All strategies use the same smoothing.'}{filters.completion!=='completed'?' Includes unfinished attempts; these times are not all solve times.':''}</p></>:<div className="empty-state chart-empty"><span className="empty-chart"><i/><i/><i/><i/><i/><i/><i/></span><h3>{history.length?'No games match these filters':'Your results start here'}</h3><p>{history.length?'Try adjusting the filters above.':'Finish your first puzzle to start comparing your strategies.'}</p></div>}
    </div>
    <div className="analysis-card"><div className="section-heading"><div><h2>At a glance</h2><p>Times shown as minutes : seconds</p></div></div><div className="table-scroll"><table><thead><tr><th>Strategy</th><th>Games</th><th>Mean</th><th>Median</th><th>SD</th></tr></thead><tbody>{[...STRATEGIES,'total' as const].map(s=>{const st=stats(records.filter(a=>s==='total'||a.strategy===s).map(a=>a.elapsedMs));return <tr key={s} className={s==='total'?'total-row':''}><th>{s==='total'?'Total':<><i className="table-dot" style={{background:COLORS[s]}}/>{STRATEGY_LABEL[s]}</>}</th><td>{st.count}</td><td>{format(st.mean)}</td><td>{format(st.median)}</td><td>{format(st.sd)}</td></tr>;})}</tbody></table></div><p className="chart-note">SD is sample standard deviation; it needs at least two games. Default view: completed games without a solution reveal.</p></div>
    {!!history.length&&<details className="history-details"><summary>View matching attempts <span>{records.length}</span></summary><div className="attempt-list">{[...records].reverse().map(a=><div key={a.id}><span>{new Date(a.startedAt).toLocaleDateString()}<small>{STRATEGY_LABEL[a.strategy]}{a.replay?' · Replay':''}{a.revealed?' · Revealed':''}</small></span><span>{elapsedLabel(a.elapsedMs)}<small>{a.mistakes} mistakes · {a.status==='completed'?'Finished':'Unfinished'}</small></span></div>)}</div></details>}
  </section>;
}
