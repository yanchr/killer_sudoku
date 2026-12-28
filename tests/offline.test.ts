import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
function harness() {
 const source=readFileSync('scripts/service-worker.js','utf8').replace('__CACHE__','killer-assets-test').replace('__ASSETS__',JSON.stringify(['./index.html','./assets/main.js','./assets/puzzle.worker.js']));
 const events=new Map<string,(event:any)=>void>(),files=new Map<string,Map<string,string>>();
 const self:any={location:{href:'https://example.test/sudoku/sw.js',origin:'https://example.test'},clients:{claim:async()=>{},matchAll:async()=>[]},skipWaiting:()=>{self.activated=true;},addEventListener:(type:string,fn:(e:any)=>void)=>events.set(type,fn)};
 const cache={addAll:async(paths:string[])=>{files.set('killer-assets-test',new Map(paths.map(p=>[new URL(p,self.location.href).pathname,p])));},match:async(request:any)=>{const pathname=typeof request==='string'?request:new URL(request.url).pathname;return files.get('killer-assets-test')?.get(pathname);}};
 const caches={open:async()=>cache,keys:async()=>['killer-assets-old','other-app-cache','killer-assets-test'],delete:async(key:string)=>{files.delete(key);deleted.push(key);}};
 const deleted:string[]=[];
 runInNewContext(source,{self,caches,URL,Response,fetch:()=>{throw new Error('Network unavailable');}});
 return {events,files,self,deleted};
}
async function lifecycle(h:ReturnType<typeof harness>,name:string){let result:Promise<unknown>|undefined;h.events.get(name)!({waitUntil:(p:Promise<unknown>)=>{result=p;}});await result;}
test('installation caches local app and worker; activation only cleans this app caches',async()=>{const h=harness();await lifecycle(h,'install');assert.ok(h.files.get('killer-assets-test')?.has('/sudoku/assets/puzzle.worker.js'));await lifecycle(h,'activate');assert.deepEqual(h.deleted,['killer-assets-old']);});
test('offline navigation returns cached app and never requires a live network',async()=>{
 const h=harness();await lifecycle(h,'install');let result:Promise<unknown>|undefined;
 h.events.get('fetch')!({request:{url:'https://example.test/sudoku/?installed',method:'GET',mode:'navigate'},respondWith:(p:Promise<unknown>)=>result=p});
 assert.equal(await result,'./index.html');
});
test('app updates wait for an explicit activation message',()=>{const h=harness();assert.equal(h.self.activated,undefined);h.events.get('message')!({data:'activate-update'});assert.equal(h.self.activated,true);});
test('production build includes every referenced offline asset',()=>{
 if(!existsSync('dist/sw.js'))return;
 const source=readFileSync('dist/sw.js','utf8'),match=source.match(/const ASSETS = (\[.*\]);/);assert.ok(match);
 const assets=JSON.parse(match[1]) as string[];assert.ok(assets.includes('./index.html'));assert.ok(assets.some(a=>a.includes('puzzle.worker')));
 assert.ok(!assets.includes('./_headers'),'Netlify configuration must not break offline installation');
 assert.ok(!assets.includes('./_redirects'));
 for(const asset of assets)assert.equal(existsSync('dist/'+asset.slice(2)),true,asset);
});

test('Netlify deploy includes the script policy and preserves bundled script loading',()=>{
 if(!existsSync('dist/_headers'))throw new Error('Run npm run build before deployment checks');
 const headers=readFileSync('dist/_headers','utf8');
 assert.match(headers,/Content-Security-Policy:\s*script-src 'self'/);
 assert.ok(!headers.includes("'unsafe-inline'"));
 const html=readFileSync('dist/index.html','utf8');
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
 assert.ok(scripts.length>0);
 for(const script of scripts){
   assert.match(script[1],/src="\/assets\/[^" ]+\.js"/);
   assert.equal(script[2].trim(),'');
 }
});
