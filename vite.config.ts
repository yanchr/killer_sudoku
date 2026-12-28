import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
export default defineConfig({
  plugins: [react(), {
    name: 'offline-assets',
    closeBundle() {
      const root=resolve('dist');
      const list=(dir:string):string[]=>readdirSync(dir,{withFileTypes:true}).flatMap(f=>f.isDirectory()?list(resolve(dir,f.name)):[resolve(dir,f.name)]);
      const assets=list(root).filter(f=>!f.endsWith('/sw.js')).map(f=>'./'+f.slice(root.length+1));
      const source=readFileSync('scripts/service-worker.js','utf8').replace('__CACHE__',`killer-assets-${Date.now()}`).replace('__ASSETS__',JSON.stringify(assets));
      writeFileSync(resolve(root,'sw.js'),source);
    },
    apply:'build',
  }],
  build: { target: 'es2020' },
});
