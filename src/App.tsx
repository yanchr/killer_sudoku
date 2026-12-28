import { createContext, useContext, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import starterPuzzles from './data/puzzles.json';
import { STRATEGIES, STRATEGY_LABEL, id, type Attempt, type Puzzle, type Store } from './types';
import { archiveCurrent, cycleHistoryStrategy, elapsedLabel, enter, erase, markSolutionUsed, newAttempt, undo } from './game';
import { exportBackup, loadStore, mergeBackup, saveStore } from './storage';
import { Board } from './components/Board';
import { Icon, type IconName } from './components/Icon';
import { Analysis } from './components/Analysis';
import { Keypad } from './components/Keypad';

type Tab = 'play' | 'analysis' | 'saved';
const OverlayStatus=createContext({busy:'',toast:''});
function Status({busy,toast}:{busy:string;toast:string}){return <>{busy&&<div className="busy-overlay" role="status"><span className="spinner"/>{busy}</div>}{toast&&<div className="toast" role="status">{toast}</div>}</>;}
function Modal({children,onClose,full=false,label}:{children:ReactNode;onClose:()=>void;full?:boolean;label:string}) {
  const ref=useRef<HTMLDialogElement>(null),status=useContext(OverlayStatus);
  useEffect(()=>{const d=ref.current!;d.showModal();return ()=>d.close();},[]);
  return <dialog ref={ref} className={full?'settings-dialog':'confirm-dialog'} aria-label={label} onCancel={e=>{e.preventDefault();onClose();}}>{children}<Status {...status}/></dialog>;
}
export default function App() {
  const [store,setStore]=useState<Store|null>(null),[loadError,setLoadError]=useState('');
  const state=useRef<Store|null>(null),queue=useRef(Promise.resolve()),running=useRef<number|null>(null);
  const [paused,setPaused]=useState(true),[tab,setTab]=useState<Tab>('play'),[selected,setSelected]=useState(0),[notes,setNotes]=useState(false);
  const [settingsOpen,setSettingsOpen]=useState(false),[confirm,setConfirm]=useState<{puzzle?:Puzzle;source?:string}|null>(null);
  const [unlocked,setUnlocked]=useState(false),[reveal,setReveal]=useState(0),[savedView,setSavedView]=useState<string|null>(null);
  const [toast,setToast]=useState(''),[fatal,setFatal]=useState(''),[busy,setBusy]=useState(''),[offlineReady,setOfflineReady]=useState(false),[updateReady,setUpdateReady]=useState(false);
  const [imported,setImported]=useState<Store|null>(null),[applyPreferences,setApplyPreferences]=useState(false),[waiting,setWaiting]=useState(false);
  const [,tick]=useState(0); const toastTimer=useRef<ReturnType<typeof setTimeout>>();
  const starting=useRef(false);
  const fileInput=useRef<HTMLInputElement>(null),worker=useRef<Worker|null>(null),seed=useRef(Math.floor(Math.random()*2_000_000_000));
  const notify=useCallback((message:string)=>{setToast(message);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),4500);},[]);
  const commit=useCallback((change:(s:Store)=>Store):Promise<Store>=>{
    const operation=queue.current.then(async()=>{
      if(!state.current)throw new Error('Game is still loading.');
      let base=structuredClone(state.current);
      if(running.current!==null&&base.current?.status==='playing') {
        const now=performance.now(); base.current.elapsedMs+=Math.max(0,now-running.current);running.current=now;
      }
      let next=change(base);
      if(next.current?.status==='completed')next=archiveCurrent(next);
      const saved=await saveStore(next,state.current.revision);
      state.current=saved;setStore(saved);return saved;
    });
    queue.current=operation.then(()=>{},e=>{running.current=null;setPaused(true);setFatal(e instanceof Error?e.message:'Could not save. Your last saved game is preserved.');});
    return operation;
  },[]);
  const relock=useCallback(()=>{setUnlocked(false);setReveal(0);},[]);
  const pause=useCallback(()=>{
    relock();setPaused(true);
    const anchor=running.current;const delta=anchor===null?0:Math.max(0,performance.now()-anchor);running.current=null;
    if(anchor!==null)void commit(s=>{if(s.current?.status==='playing')s.current.elapsedMs+=delta;return s;}).catch(()=>{});
  },[commit,relock]);
  useEffect(()=>{
    let alive=true;
    void (async()=>{
      try {
        let data=await loadStore();
        const existing=new Set(data.puzzles.map(p=>p.id));
        data.puzzles.push(...(starterPuzzles as Puzzle[]).filter(p=>!existing.has(p.id)));
        const fresh=!data.current;
        if(fresh){const pool=data.puzzles.filter(p=>!data.used.includes(p.id));const p=pool[Math.floor(Math.random()*pool.length)]??data.puzzles[0];data.current=newAttempt(p,data.settings);data.used.push(p.id);}
        data=await saveStore(data,data.revision);
        if(!alive)return;state.current=data;setStore(data);
        if(fresh&&document.visibilityState==='visible'){running.current=performance.now();setPaused(false);}
      }catch(e){if(alive)setLoadError(e instanceof Error?e.message:'Could not open your saved game.');}
    })();
    return ()=>{alive=false;};
  },[]);
  useEffect(()=>{
    const hidden=()=>{if(document.visibilityState==='hidden'){pause();worker.current?.terminate();worker.current=null;}};
    const blur=()=>pause();
    document.addEventListener('visibilitychange',hidden);window.addEventListener('pagehide',pause);window.addEventListener('blur',blur);
    const timer=setInterval(()=>tick(t=>t+1),250);
    const checkpoint=setInterval(()=>{if(running.current!==null)void commit(s=>s).catch(()=>{});},4000);
    return ()=>{document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',pause);window.removeEventListener('blur',blur);clearInterval(timer);clearInterval(checkpoint);};
  },[commit,pause]);
  useEffect(()=>{
    if(!('serviceWorker' in navigator)||!import.meta.env.PROD)return;
    let timer:ReturnType<typeof setInterval>;
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL}).then(reg=>{
      timer=setInterval(()=>{if(reg.waiting)setUpdateReady(true);},5000);
      navigator.serviceWorker.addEventListener('message',e=>{if(e.data==='offline-ready')setOfflineReady(true);});
      void navigator.serviceWorker.ready.then(()=>setOfflineReady(true));
    }).catch(()=>notify('Offline setup could not finish. Open the app online and try again.'));
    return ()=>clearInterval(timer);
  },[notify]);
  useEffect(()=>{
    const refill=()=>{
      const s=state.current;if(!s||worker.current||document.visibilityState==='hidden'||s.puzzles.filter(p=>!s.used.includes(p.id)).length>=8)return;
      const w=new Worker(new URL('./puzzle.worker.ts',import.meta.url),{type:'module'});worker.current=w;
      w.onmessage=e=>{const p=e.data.puzzle as Puzzle|null;w.terminate();worker.current=null;if(p)void commit(s=>{if(!s.puzzles.some(x=>x.id===p.id))s.puzzles.push(p);return s;}).catch(()=>{});};
      w.onerror=()=>{w.terminate();worker.current=null;};w.postMessage({seed:seed.current++});
    };
    const interval=setInterval(refill,1500);return ()=>{clearInterval(interval);worker.current?.terminate();};
  },[commit]);
  const current=store?.current;
  const puzzle=store?.puzzles.find(p=>p.id===current?.puzzleId);
  const isPlaying=!!current&&current.status==='playing';
  const active=!!store&&isPlaying&&!paused&&tab==='play'&&!settingsOpen&&!fatal&&!confirm;
  const elapsed=(current?.elapsedMs??0)+(running.current!==null?Math.max(0,performance.now()-running.current):0);
  useEffect(()=>{if(current?.status==='completed'){running.current=null;setPaused(false);relock();}},[current?.status,relock]);
  function resume(){if(!isPlaying||fatal)return;running.current=performance.now();setPaused(false);}
  function changeTab(next:Tab){if(next===tab)return;pause();setSavedView(null);setTab(next);}
  function mutateAttempt(fn:(a:Attempt,p:Puzzle)=>Attempt){if(!active||unlocked)return;void commit(s=>{if(s.current){const p=s.puzzles.find(p=>p.id===s.current!.puzzleId)!;s.current=fn(s.current,p);}return s;}).catch(()=>{});}
  const doEnter=useCallback((n:number)=>{if(!active||unlocked)return;void commit(s=>{if(s.current)s.current=enter(s.current,s.puzzles.find(p=>p.id===s.current!.puzzleId)!,selected,n,notes);return s;}).catch(()=>{});},[active,unlocked,commit,selected,notes]);
  useEffect(()=>{
    function keyboard(e:KeyboardEvent){
      if(tab!=='play'||settingsOpen||confirm||fatal||!state.current||e.target instanceof HTMLSelectElement||e.target instanceof HTMLInputElement)return;
      if(unlocked)return;
      const directions:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-9,ArrowDown:9};
      if(e.key in directions&&active){e.preventDefault();setSelected(i=>(i+directions[e.key]+81)%81);return;}
      if(e.key>='1'&&e.key<='9'&&!e.metaKey&&!e.ctrlKey){e.preventDefault();doEnter(Number(e.key));}
      else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&active){e.preventDefault();void commit(s=>{if(s.current)s.current=undo(s.current);return s;}).catch(()=>{});}
      else if(active&&(e.key==='Backspace'||e.key==='Delete')){e.preventDefault();void commit(s=>{if(s.current)s.current=erase(s.current,selected);return s;}).catch(()=>{});}
      else if(active&&!e.repeat&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&['q','n'].includes(e.key.toLowerCase())){e.preventDefault();setNotes(v=>!v);}
    }
    window.addEventListener('keydown',keyboard);return ()=>window.removeEventListener('keydown',keyboard);
  },[active,tab,settingsOpen,confirm,fatal,unlocked,commit,selected,doEnter]);
  async function startGame(replay?:Puzzle,source?:string){
    if(starting.current)return;
    setConfirm(null);
    try {
      let chosen=replay;
      if(!chosen){const s=state.current!;const pool=s.puzzles.filter(p=>!s.used.includes(p.id));chosen=pool[Math.floor(Math.random()*pool.length)];}
      if(!chosen){setWaiting(true);return;}
      const p=chosen;
      starting.current=true;setWaiting(false);
      await commit(s=>{s=archiveCurrent(s);s.current=newAttempt(p,s.settings,source);if(!s.used.includes(p.id))s.used.push(p.id);return s;});
      setSelected(0);setNotes(false);setTab('play');setSavedView(null);setWaiting(false);relock();running.current=performance.now();setPaused(false);
    }catch{setWaiting(false);}finally{starting.current=false;}
  }
  useEffect(()=>{if(waiting&&store?.puzzles.some(p=>!store.used.includes(p.id)))void startGame();},[waiting,store?.puzzles.length]);
  function requestNew(p?:Puzzle,source?:string){pause();if(isPlaying)setConfirm({puzzle:p,source});else void startGame(p,source);}
  async function star(){
    try{await commit(s=>{if(s.current){const snapshot=structuredClone(s.current);snapshot.undo=[];s.snapshots.push({id:id(),savedAt:new Date().toISOString(),attempt:snapshot});}return s;});notify('Board saved. Find the snapshot in Saved.');}catch{/* Error is reported by commit. */}
  }
  function toggleSolution(){
    const opening=!unlocked;
    setUnlocked(opening);setReveal(0);
    if(opening)void commit(s=>{if(s.current)s.current=markSolutionUsed(s.current);return s;}).catch(()=>{});
  }
  function expose(amount:number){setReveal(amount);if(amount>0&&!state.current?.current?.revealed)void commit(s=>{if(s.current)s.current=markSolutionUsed(s.current);return s;}).catch(()=>{});}
  async function exportData(){
    try{const s=await commit(s=>s);const blob=new Blob([exportBackup(s)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=`killer-sudoku-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);notify('JSON backup exported.');}catch{/* Error is reported by commit. */}
  }
  async function importFile(file:File){
    if(file.size>25_000_000){notify('Choose a JSON backup smaller than 25 MB.');return;}
    setBusy('Checking backup…');
    try{
      const text=await file.text();
      const validated=await new Promise<Store>((resolve,reject)=>{
        const validator=new Worker(new URL('./backup.worker.ts',import.meta.url),{type:'module'});
        validator.onmessage=e=>{if(e.data.progress)setBusy(e.data.progress);else if(e.data.store){validator.terminate();resolve(e.data.store);}else if(e.data.error){validator.terminate();reject(new Error(e.data.error));}};
        validator.onerror=()=>{validator.terminate();reject(new Error('Backup validation could not finish. Your local data is unchanged.'));};
        validator.postMessage(text);
      });
      setImported(validated);setApplyPreferences(false);
    }catch(e){notify(e instanceof Error?e.message:'Could not read this backup.');}finally{setBusy('');}
  }
  async function acceptImport(){
    if(!imported)return;setBusy('Importing backup…');
    let added=0,conflicts=0;
    try{await commit(s=>{const result=mergeBackup(s,imported,applyPreferences);added=result.added;conflicts=result.conflicts;return result.store;});setImported(null);notify(`Imported ${added} records. ${conflicts?`${conflicts} conflicts kept the local version.`:'No conflicts.'}`);}catch{/* Error is reported by commit. */}finally{setBusy('');}
  }
  async function updateApp(){try{pause();await queue.current;const reg=await navigator.serviceWorker.getRegistration();reg?.waiting?.postMessage('activate-update');navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload(),{once:true});}catch{notify('Could not apply the update. Try again later.');}}
  function tool(name:IconName,label:string,onClick:()=>void,disabled=false,pressed?:boolean){return <button className={`tool ${pressed?'tool-active':''}`} onClick={onClick} disabled={disabled} aria-label={label} aria-pressed={pressed} aria-keyshortcuts={name==='pencil'?'Q N':undefined} title={name==='pencil'?'Toggle notes (Q or N)':label}><span className="tool-icon"><Icon name={name} size={34}/>{name==='pencil'&&<small>{notes?'ON':'OFF'}</small>}</span><span>{label}</span></button>;}

  if(loadError)return <main className="loading-screen"><Icon name="grid" size={48}/><h1>Could not open your game</h1><p>{loadError}</p><button className="primary" onClick={()=>location.reload()}>Try again</button></main>;
  if(!store||!current||!puzzle)return <main className="loading-screen"><Icon name="grid" size={48}/><h1>Killer Sudoku</h1><p>Getting your board ready…</p></main>;
  const viewed=store.snapshots.find(s=>s.id===savedView);
  const viewedPuzzle=store.puzzles.find(p=>p.id===viewed?.attempt.puzzleId);
  return <OverlayStatus.Provider value={{busy,toast}}><div className={`app-shell ${tab==='play'?'play-active':''}`}>
    <header className="app-header"><a className="brand" href="#" onClick={e=>{e.preventDefault();changeTab('play');}}><span className="brand-symbol"><Icon name="grid" size={25}/></span><span>Killer Sudoku</span></a>
      <nav className="tabs" aria-label="Main navigation">{([['play','grid','Play'],['analysis','chart','Analysis'],['saved','star','Saved']] as [Tab,IconName,string][]).map(([t,icon,label])=><button key={t} className={tab===t?'tab active':'tab'} aria-current={tab===t?'page':undefined} onClick={()=>changeTab(t)}><Icon name={icon} size={19}/><span>{label}</span>{t==='saved'&&store.snapshots.length>0&&<small>{store.snapshots.length}</small>}</button>)}</nav>
      <button className="icon-button settings-trigger" aria-label="Open settings" onClick={()=>{pause();setSettingsOpen(true);}}><Icon name="settings" size={27}/></button>
    </header>
    <main>
      {tab==='play'&&<section className="play-page" aria-label="Play Killer Sudoku">
        <div className="play-heading"><span className="analysis-exclusion" role="status">{current.revealed?'Excluded from default analysis':''}</span><div className="board-extras"><button className="icon-button" onClick={()=>void star()} aria-label="Save board snapshot" title="Save a snapshot"><Icon name="star" size={22}/></button><button className={`icon-button ${unlocked?'is-active':''}`} aria-label={unlocked?'Lock solution reveal':'Unlock solution reveal'} aria-pressed={unlocked} title="Unlock to reveal the solution. Excludes this attempt from default analysis." disabled={!active} onClick={toggleSolution}><Icon name={unlocked?'unlock':'lock'} size={21}/></button></div></div>
        <div className="game-layout"><div className="board-column"><div className="game-stats"><div><span>Difficulty</span><strong>Expert</strong></div><div><span>Mistakes</span><strong aria-live="polite">{current.mistakes}</strong></div><div className="time-stat"><span>Time</span><strong>{elapsedLabel(elapsed)}</strong></div><button className="pause-button" aria-label={paused?'Resume game':'Pause game'} disabled={!isPlaying} onClick={()=>paused?resume():pause()}><Icon name={paused?'play':'pause'} size={24}/></button></div>
          <Board puzzle={puzzle} attempt={current} selected={selected} onSelect={setSelected} paused={paused&&isPlaying} onResume={resume} unlocked={unlocked} onReveal={expose} onRelock={relock} reveal={reveal}/>
          <div className="board-caption"><span>{unlocked?'Drag right to reveal. Release to hide. Space also reveals.':`Puzzle ${puzzle.id.replace('ks-v1-','')}${current.replay?' · Replay':''}`}</span><span className="expert-tag">EXPERT</span></div>
        </div><aside className="controls-panel" aria-label="Game controls"><div className="tools-row">{tool('undo','Undo',()=>mutateAttempt(a=>undo(a)),!active||unlocked||!current.undo.length)}{tool('erase','Erase',()=>mutateAttempt(a=>erase(a,selected)),!active||unlocked)}{tool('pencil','Notes',()=>setNotes(!notes),!active||unlocked,notes)}</div>
          <Keypad notes={notes} disabled={!active||unlocked} contextKey={`${current.id}:${selected}:${notes}`} onNumber={doEnter}/>
          <button className="primary new-game" onClick={()=>requestNew()}>New Game</button>
          <button className="strategy-button" onClick={()=>void commit(s=>{if(s.current?.status==='playing')s.current.strategy=STRATEGIES[(STRATEGIES.indexOf(s.current.strategy)+1)%3];return s;}).catch(()=>{})} disabled={!isPlaying} aria-label={`Strategy: ${STRATEGY_LABEL[current.strategy]}. Click to change.`}><span>Strategy<strong>{STRATEGY_LABEL[current.strategy]}</strong></span><span className="strategy-dots">{STRATEGIES.map(s=><i key={s} className={current.strategy===s?'chosen':''}/>)}</span><Icon name="chevron" size={18}/></button>
          <p className="keyboard-note">1–9 to enter · Q / N for notes · ⌘ / Ctrl Z to undo</p>
          {current.status==='completed'&&<div className="completion-card" role="status"><span className="completion-check"><Icon name="check" size={28}/></span><h2>Beautifully solved.</h2><p>{elapsedLabel(current.elapsedMs)} · {current.mistakes} {current.mistakes===1?'mistake':'mistakes'}</p><small>{current.revealed?'Saved with solution reveal.':'Your result is saved in Analysis.'}</small></div>}
        </aside></div>
      </section>}
      {tab==='analysis'&&<Analysis history={store.history} onCycleStrategy={attemptId=>{
        void commit(s=>cycleHistoryStrategy(s,attemptId)).then(saved=>{
          const attempt=saved.history.find(a=>a.id===attemptId);
          if(attempt)notify(`Strategy: ${STRATEGY_LABEL[attempt.strategy]}`);
        }).catch(()=>{});
      }}/>}
      {tab==='saved'&&<section className="saved-page"><div className="page-heading"><div><span className="eyebrow">WORTH ANOTHER LOOK</span><h1>Saved boards</h1><p>Snapshots of your boards, ready to revisit.</p></div><span className="count-badge">{store.snapshots.length} saved</span></div>
        {viewed&&viewedPuzzle?<><button className="text-button back-button" onClick={()=>setSavedView(null)}>← All saved boards</button><div className="snapshot-detail"><Board puzzle={viewedPuzzle} attempt={viewed.attempt} readOnly/><div><span className="eyebrow">SAVED SNAPSHOT</span><h2>{new Date(viewed.savedAt).toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})}</h2><p>{elapsedLabel(viewed.attempt.elapsedMs)} · {viewed.attempt.mistakes} mistakes</p><p>{STRATEGY_LABEL[viewed.attempt.strategy]}{viewed.attempt.revealed?' · Solution revealed':''}</p><dl><dt>Remove candidates</dt><dd>{viewed.attempt.settings.autoRemove?'On':'Off'}</dd><dt>Highlight matches</dt><dd>{viewed.attempt.settings.highlight?'On':'Off'}</dd></dl><button className="primary" onClick={()=>requestNew(viewedPuzzle,viewed.attempt.id)}><Icon name="refresh" size={19}/>Play again</button><p className="chart-note">Starts this puzzle empty as a new attempt. This snapshot stays exactly as it is.</p></div></div></>:store.snapshots.length?<div className="saved-grid">{[...store.snapshots].reverse().map(s=>{const p=store.puzzles.find(p=>p.id===s.attempt.puzzleId)!;return <article className="saved-card" key={s.id}><button className="snapshot-open" onClick={()=>setSavedView(s.id)} aria-label={`Open saved board from ${new Date(s.savedAt).toLocaleString()}`}><Board puzzle={p} attempt={s.attempt} miniature/><div><h3>{new Date(s.savedAt).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'})}</h3><span>{elapsedLabel(s.attempt.elapsedMs)} · {STRATEGY_LABEL[s.attempt.strategy]}</span></div></button><div className="saved-card-actions"><button className="text-button" onClick={()=>requestNew(p,s.attempt.id)}>Play again <Icon name="refresh" size={16}/></button><button className="icon-button" aria-label="Remove saved snapshot" onClick={()=>void commit(st=>({...st,snapshots:st.snapshots.filter(x=>x.id!==s.id)})).catch(()=>{})}><Icon name="trash" size={18}/></button></div></article>;})}</div>:<div className="empty-state saved-empty"><span className="empty-icon"><Icon name="star" size={40}/></span><h2>Keep a board for later</h2><p>Tap the star while playing to preserve your numbers,<br/>notes, and the moment you saved it.</p><button className="subtle-button" onClick={()=>changeTab('play')}>Back to your puzzle <Icon name="chevron" size={17}/></button></div>}
      </section>}
    </main>
    <footer className="app-footer"><span><i className={offlineReady?'status-dot ready':'status-dot'}/>{offlineReady?'Ready to play offline':import.meta.env.DEV?'Local development':'Preparing offline play'}</span><span>Stored on this device.</span></footer>
    {settingsOpen&&<Modal full label="Settings" onClose={()=>setSettingsOpen(false)}><div className="settings-shell"><header><div><span className="eyebrow">MAKE IT YOURS</span><h1>Settings</h1></div><button className="icon-button" aria-label="Close settings" onClick={()=>setSettingsOpen(false)}><Icon name="close" size={27}/></button></header><section className="settings-section"><h2>While you play</h2><p>These preferences are saved with each attempt.</p>{([['autoRemove','Remove candidates automatically','Remove a placed digit from notes in its row, column, box, and cage.'],['highlight','Highlight matching numbers','See other filled cells with the same digit as your selection.']] as const).map(([key,label,description])=><label className="setting-row" key={key}><span><strong>{label}</strong><small>{description}</small></span><input className="switch" type="checkbox" checked={current.status==='playing'?current.settings[key]:store.settings[key]} onChange={e=>{const value=e.target.checked;void commit(s=>{s.settings={...(s.current?.status==='playing'?s.current.settings:s.settings),[key]:value};if(s.current?.status==='playing'){s.current.settings={...s.settings};s.current.settingsChanges.push({atMs:s.current.elapsedMs,settings:{...s.settings}});}return s;}).catch(()=>{});}}/></label>)}</section>
      <section className="settings-section"><h2>Your data</h2><p>Stored on this device. Export a backup to keep it safe or move it to another browser.</p><div className="backup-buttons"><button className="subtle-button" onClick={()=>void exportData()}><Icon name="download" size={20}/>Export JSON</button><button className="subtle-button" onClick={()=>fileInput.current?.click()}><Icon name="upload" size={20}/>Import JSON</button></div><input type="file" accept=".json,application/json" hidden ref={fileInput} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void importFile(f);}}/><p className="chart-note">Backups include your current game, history, settings, and saved boards. Importing merges records and keeps local versions when they conflict.</p></section>
      <section className="settings-section"><h2>Offline & app</h2><p>{offlineReady?'This app is ready for offline play.':'Open the installed production app online once to prepare offline play.'}</p><div className="settings-meta"><span>Verified puzzles ready</span><strong>{store.puzzles.filter(p=>!store.used.includes(p.id)).length}</strong></div><button className="text-button" onClick={()=>void navigator.storage?.persist?.().then(granted=>notify(granted?'Persistent storage is enabled.':'The browser manages storage automatically. Keep a JSON backup.')).catch(()=>notify('Persistent storage is unavailable. Keep a JSON backup.'))}>Request persistent storage</button>{updateReady&&<button className="subtle-button" onClick={()=>void updateApp()}>Install app update</button>}<p className="chart-note">Killer Sudoku · Version 1.0<br/>Expert difficulty is calibrated by logical deductions. No guessing is required.</p></section>
    </div></Modal>}
    {confirm&&<Modal label="Start a new game" onClose={()=>setConfirm(null)}><span className="dialog-icon"><Icon name="refresh" size={30}/></span><h2>{confirm.puzzle?'Play this puzzle again?':'Start a new game?'}</h2><p>Your current attempt will be saved as unfinished. Your saved snapshots stay available.</p><div className="dialog-actions"><button className="subtle-button" onClick={()=>setConfirm(null)}>Keep playing</button><button className="primary" onClick={()=>void startGame(confirm.puzzle,confirm.source)}>{confirm.puzzle?'Play again':'New Game'}</button></div></Modal>}
    {imported&&<Modal label="Import JSON backup" onClose={()=>setImported(null)}><h2>Import your backup</h2><p>{imported.history.length} attempts · {imported.snapshots.length} saved boards · {imported.puzzles.length} puzzles</p><label className="import-preferences"><input type="checkbox" checked={applyPreferences} onChange={e=>setApplyPreferences(e.target.checked)}/>Also apply the imported default settings</label><p className="chart-note">Existing records are preserved. A current game is restored only when there is no local current game.</p><div className="dialog-actions"><button className="subtle-button" onClick={()=>setImported(null)}>Cancel</button><button className="primary" onClick={()=>void acceptImport()}>Import backup</button></div></Modal>}
    {waiting&&<Modal label="Preparing puzzle" onClose={()=>setWaiting(false)}><span className="spinner"/><h2>Preparing your next challenge</h2><p>Checking the cages, unique solution, and logical difficulty. Your current game is safe.</p><button className="subtle-button" onClick={()=>setWaiting(false)}>Cancel</button></Modal>}
    {fatal&&<Modal label="Could not save game" onClose={()=>{}}><h2>Let’s protect your game</h2><p>{fatal}</p><p className="chart-note">Play is paused. The last successfully saved game remains on this device.</p><button className="primary" onClick={()=>location.reload()}>Reload saved game</button></Modal>}
    {!settingsOpen&&!confirm&&!imported&&!waiting&&!fatal&&<Status busy={busy} toast={toast}/>}
  </div></OverlayStatus.Provider>;
}
