import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Attempt, Puzzle } from '../types';
import { bit, PEERS } from '../engine/solver';
import { Icon } from './Icon';
export function cagePaths(puzzle: Puzzle): string[] {
  return puzzle.cages.map(cage => cage.cells.map(i => {
    const x=i%9*100,y=Math.floor(i/9)*100,has=(j:number)=>cage.cells.includes(j), left=i%9>0&&has(i-1),right=i%9<8&&has(i+1),top=has(i-9),bottom=has(i+9);
    const paths=[];
    if(!top)paths.push(`M${x+(left?0:7)} ${y+7}H${x+100-(right?0:7)}`);
    if(!bottom)paths.push(`M${x+(left?0:7)} ${y+93}H${x+100-(right?0:7)}`);
    if(!left)paths.push(`M${x+7} ${y+(top?0:7)}V${y+100-(bottom?0:7)}`);
    if(!right)paths.push(`M${x+93} ${y+(top?0:7)}V${y+100-(bottom?0:7)}`);
    return paths.join(' ');
  }).join(' '));
}
interface Props { puzzle: Puzzle; attempt: Attempt; selected?:number; onSelect?:(i:number)=>void; paused?:boolean; onResume?:()=>void; unlocked?:boolean; onReveal?:(amount:number)=>void; onRelock?:()=>void; reveal?:number; miniature?:boolean; readOnly?:boolean }
export function Board({puzzle,attempt,selected=-1,onSelect,paused,onResume,unlocked,onReveal,onRelock,reveal=0,miniature,readOnly}:Props) {
  const dragStart=useRef<number|null>(null);
  const previousAttempt=useRef({id:attempt.id,status:attempt.status});
  const [finishingAttempt,setFinishingAttempt]=useState<string|null>(null);
  const finishing=finishingAttempt===attempt.id&&attempt.status==='completed'&&!miniature&&!readOnly;
  useEffect(()=>{
    const previous=previousAttempt.current;
    previousAttempt.current={id:attempt.id,status:attempt.status};
    // Celebrate only the live completion, never restored games or saved snapshots.
    if(previous.id===attempt.id&&previous.status==='playing'&&attempt.status==='completed'&&!miniature&&!readOnly){
      setFinishingAttempt(attempt.id);
      const timeout=setTimeout(()=>setFinishingAttempt(null),1400);
      return ()=>clearTimeout(timeout);
    }
    setFinishingAttempt(null);
  },[attempt.id,attempt.status,miniature,readOnly]);
  const sums = new Map(puzzle.cages.map(c=>[Math.min(...c.cells),c.sum]));
  const matching=selected>=0?attempt.values[selected]:0;
  function cells(solution=false) { return Array.from({length:81},(_,i)=> {
    const n=solution?puzzle.solution[i]:attempt.values[i];
    const related=selected>=0&&PEERS[selected].includes(i);
    const match=attempt.settings.highlight&&matching>0&&n===matching;
    const className=['cell',i===selected?'selected':related?'related':'',match?'matching':'',n&&!solution&&n!==puzzle.solution[i]?'wrong':''].filter(Boolean).join(' ');
    const finishStyle=finishing?{'--finish-delay':`${(Math.floor(i/9)+i%9)*25}ms`} as CSSProperties:undefined;
    const content=<>
      {sums.has(i)&&<span className="cage-sum">{sums.get(i)}</span>}
      {n?<span className="digit">{n}</span>:<span className="cell-notes">{Array.from({length:9},(_,j)=><span key={j}>{attempt.notes[i]&bit(j+1)?j+1:''}</span>)}</span>}
    </>;
    if(miniature||readOnly||solution)return <div key={i} className={className}>{content}</div>;
    return <button key={i} type="button" role="gridcell" tabIndex={i===selected||selected===-1&&i===0?0:-1} className={className} style={finishStyle} onClick={()=>!unlocked&&onSelect?.(i)} disabled={!!paused} aria-rowindex={Math.floor(i/9)+1} aria-colindex={i%9+1} aria-label={`Row ${Math.floor(i/9)+1}, column ${i%9+1}${sums.has(i)?`, cage sum ${sums.get(i)}`:''}${n?`, ${n}`:', empty'}${!n&&attempt.notes[i]?`, notes ${Array.from({length:9},(_,j)=>j+1).filter(n=>attempt.notes[i]&bit(n)).join(', ')}`:''}`}>{content}</button>;
  }); }
  const edges=<svg className="cages" viewBox="0 0 900 900" aria-hidden="true">{cagePaths(puzzle).map((d,i)=><path key={i} d={d}/>)}</svg>;
  return <div className={`board ${miniature?'miniature':''} ${unlocked?'reveal-enabled':''} ${finishing?'is-finishing':''}`} aria-label={miniature?'Saved board preview':'Killer Sudoku board'}
    onPointerDown={e=>{if(unlocked&&!paused){dragStart.current=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);}}}
    onPointerMove={e=>{if(dragStart.current!==null&&unlocked){const width=e.currentTarget.getBoundingClientRect().width;onReveal?.(Math.max(0,Math.min(1,(e.clientX-dragStart.current)/width)));}}}
    onPointerUp={()=>{if(dragStart.current!==null){dragStart.current=null;onRelock?.();}}}
    onPointerCancel={()=>{dragStart.current=null;onRelock?.();}}
    onKeyDown={e=>{if(unlocked&&e.code==='Space'){e.preventDefault();onReveal?.(1);}}}
    onKeyUp={e=>{if(unlocked&&e.code==='Space'){e.preventDefault();onRelock?.();}}}
    tabIndex={unlocked?0:undefined}>
    <div className={`board-content ${paused?'concealed':''}`} aria-hidden={paused||miniature||undefined}><div className="cells" role="grid" aria-label="Puzzle cells" aria-rowcount={9} aria-colcount={9}>{cells()}</div>{edges}</div>
    {!paused&&reveal>0&&<div className="solution-layer" aria-hidden="true" style={{clipPath:`inset(0 ${(1-reveal)*100}% 0 0)`}}><div className="cells">{cells(true)}</div>{edges}</div>}
    {paused&&<div className="pause-cover"><button className="resume-circle" onClick={onResume} aria-label="Resume game"><Icon name="play" size={38}/></button><span>Game paused</span></div>}
  </div>;
}
