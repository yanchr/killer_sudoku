import type { Cage } from '../src/types';
// Independent verifier: search entire cage assignments with row/column/box occupancy.
// It neither imports application solver code nor reads an answer grid.
export function referenceCount(cages:Cage[]) {
  const values=Array(81).fill(0) as number[],houses=Array(27).fill(0) as number[];
  const memberships=Array.from({length:81},(_,i)=>[Math.floor(i/9),9+i%9,18+Math.floor(i/27)*3+Math.floor(i%9/3)]);
  const permutations=cages.map(c=>{
    const result:number[][]=[];
    function add(path:number[],sum:number,used:number){
      if(path.length===c.cells.length){if(sum===c.sum)result.push(path);return;}
      const left=c.cells.length-path.length;
      if(sum+left>c.sum||sum+9*left<c.sum)return;
      for(let n=1;n<=9;n++)if(!(used&(1<<n)))add([...path,n],sum+n,used|(1<<n));
    }
    add([],0,0);return result;
  });
  const assigned=cages.map(()=>false);let count=0,nodes=0;let solution:number[]|undefined;
  function dfs(depth:number){
    if(++nodes>2_000_000)throw Error('Independent verification work limit exceeded');
    if(depth===cages.length){count++;solution=[...values];return;}
    let selected=-1,choices:number[][]=[];
    for(let k=0;k<cages.length;k++)if(!assigned[k]){
      const options=permutations[k].filter(tuple=>tuple.every((n,j)=>memberships[cages[k].cells[j]].every(h=>!(houses[h]&(1<<n)))));
      if(!options.length)return;
      if(selected<0||options.length<choices.length){selected=k;choices=options;if(options.length===1)break;}
    }
    assigned[selected]=true;
    for(const tuple of choices){
      cages[selected].cells.forEach((cell,j)=>{values[cell]=tuple[j];for(const h of memberships[cell])houses[h]|=1<<tuple[j];});
      dfs(depth+1);
      cages[selected].cells.forEach((cell,j)=>{values[cell]=0;for(const h of memberships[cell])houses[h]^=1<<tuple[j];});
      if(count>=2)break;
    }
    assigned[selected]=false;
  }
  dfs(0);return {count,solution,nodes};
}
