import { webkit, devices } from 'playwright';
const b = await webkit.launch();
for (const [name, opts] of [['m-sk', { ...devices['iPhone 15 Pro'], locale: 'sk-SK' }], ['m-de', { ...devices['iPhone 15 Pro'], locale: 'de-DE' }], ['pc-sk', { viewport: { width: 1477, height: 724 }, locale: 'sk-SK' }]]) {
const ctx = await b.newContext(opts); const p = await ctx.newPage();
await p.goto('http://127.0.0.1:8097/hall', { waitUntil: 'load', timeout: 90000 });
await p.waitForTimeout(6000);
await p.getByText(/Len nevyhnutné|Nur notwendige|Only necessary/).first().click({ timeout: 3000 }).catch(()=>{});
await p.waitForTimeout(3000);
const m = await p.evaluate(() => [...document.querySelectorAll('.ph-lbl')].map(e => { const r = e.getBoundingClientRect(); const pr = e.closest('.ph-mark')?.getBoundingClientRect(); return [e.textContent, Math.round(r.width), pr && Math.round(pr.width), e.querySelectorAll('.ph-lbl-l').length]; }));
console.log(name, JSON.stringify(m));
await p.screenshot({ path: '/private/tmp/claude-501/-Users-stachoman-AI-DOGYPT/89cbf36b-645f-4717-84ae-9b1d6637bf3e/scratchpad/hall-'+name+'.png' });
await ctx.close();
}
await b.close();
