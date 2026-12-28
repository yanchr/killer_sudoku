import type { Attempt, Strategy } from './types';
export interface Filters { strategy:string; autoRemove:string; highlight:string; changed:string; completion:string; revealed:string; replay:string; from:string; to:string }
export const DEFAULT_FILTERS: Filters={strategy:'all',autoRemove:'all',highlight:'all',changed:'all',completion:'completed',revealed:'no',replay:'all',from:'',to:''};
export function filterAttempts(history:Attempt[],f:Filters) {
  const bool=(value:boolean,filter:string)=>filter==='all'||value===(filter==='yes');
  const day=(v:string)=>{const d=new Date(v);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
  return history.filter(a=>(f.strategy==='all'||a.strategy===f.strategy)&&bool(a.settings.autoRemove,f.autoRemove)&&bool(a.settings.highlight,f.highlight)&&bool(a.settingsChanges.length>0,f.changed)&&(f.completion==='all'||a.status===f.completion)&&bool(a.revealed,f.revealed)&&bool(a.replay,f.replay)&&(!f.from||day(a.startedAt)>=f.from)&&(!f.to||day(a.startedAt)<=f.to));
}
export function stats(values:number[]) {
  if(!values.length)return {count:0,mean:null,median:null,sd:null};
  const sorted=[...values].sort((a,b)=>a-b),n=values.length,mean=values.reduce((s,v)=>s+v,0)/n;
  return {count:n,mean,median:n%2?sorted[(n-1)/2]:(sorted[n/2-1]+sorted[n/2])/2,sd:n>1?Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(n-1)):null};
}
export function densityGroups(records:Attempt[]): {strategy:Strategy;values:number[];curve:[number,number][]}[] {
  const max=Math.max(1,...records.map(a=>a.elapsedMs/60000));
  const groups=(['default','marking','mixed'] as Strategy[]).map(strategy=>({strategy,values:records.filter(a=>a.strategy===strategy).map(a=>a.elapsedMs/60000)}));
  // Same bandwidth for all strategies. Reflect kernels at zero to retain nonnegative support.
  const all=records.map(a=>a.elapsedMs/60000),summary=stats(all);
  const h=Math.max(.25,1.06*(summary.sd??1)*Math.max(1,all.length)**(-.2));
  const end=max+4*h;
  return groups.map(g=>({...g,curve:g.values.length<5||new Set(g.values).size<2?[]:Array.from({length:241},(_,i)=>{
    const x=i*end/240,y=g.values.reduce((s,v)=>s+Math.exp(-.5*((x-v)/h)**2)+Math.exp(-.5*((x+v)/h)**2),0)/(g.values.length*h*Math.sqrt(2*Math.PI));return [x,y] as [number,number];
  })}));
}
