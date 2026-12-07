// V3.0 fase 2 · Revisión automática WCAG 2.2 A/AA (axe-core) de la portada, claro/oscuro, 390 y 1440 px.
// Requiere: npm i playwright-core axe-core y el sitio servido en 127.0.0.1:8765.
const { chromium } = require('playwright-core');
const axe = require('fs').readFileSync(require.resolve('axe-core/axe.min.js'),'utf8');
(async()=>{const b=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox']});
for(const theme of ['light','dark'])for(const w of [390,1440]){const ctx=await b.newContext({viewport:{width:w,height:900}});
await ctx.route('**/*',r=>r.request().url().startsWith('http://127.0.0.1:8765')?r.continue():r.abort());
const p=await ctx.newPage();await p.goto('http://127.0.0.1:8765/index.html');await p.evaluate(t=>{localStorage.setItem('solucar-theme',t)},theme);await p.reload();await p.waitForTimeout(500);
await p.evaluate(()=>{document.querySelectorAll('.sm3-reveal').forEach(e=>e.classList.add('is-visible'))});await p.waitForTimeout(700);
await p.addScriptTag({content:axe});
const r=await p.evaluate(async()=>(await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>v.id+' ('+v.nodes.length+'): '+v.nodes.slice(0,3).map(n=>n.target.join(' ')).join(' | ')));
console.log(theme,w,r.length?r:'sin violaciones');await ctx.close();}
await b.close();})();
