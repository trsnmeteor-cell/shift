import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const core=[read('./shift-core.mjs'),read('./sheets-core.mjs')].join('\n').replace(/^export /gm,'');
writeFileSync(new URL('./index.html',import.meta.url),read('./page.html').replace('/*__CORE__*/',()=>core).replace('/*__APP__*/',()=>[read('./app.js'),read('./sync.js')].join('\n')));
