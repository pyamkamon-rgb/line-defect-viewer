#!/usr/bin/env node
/* อัปเดต data.json จากไฟล์ Excel ที่ Finalize แล้ว ด้วยตัวอ่านเดียวกับหน้า Admin
   node tools/update.cjs <gi|pkcr> <file.xlsx> --file "<ชื่อไฟล์ต้นฉบับ>" --final "<ชื่อไฟล์ LATEST ใน Drive>" --at <ISO time>
   --zh <file>: คำแปลจีน { ข้อความไทย: คำแปล } ที่ Approve แล้ว (ไฟล์ *_zh.json ใน Drive)
   ออก 0 = อัปเดตแล้วหรือเป็นข้อมูลล่าสุดอยู่แล้ว, 1 = ไม่ได้แตะ data.json */
const fs = require('fs'), path = require('path');
const load = () => { for (const p of ['playwright', 'playwright-core', '/opt/node22/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright', '/opt/node-tools/node_modules/playwright-core']) try { return require(p); } catch (e) {} throw new Error('playwright not found'); };
(async () => {
  const [line, xlsx, ...rest] = process.argv.slice(2), opt = {};
  for (let i = 0; i < rest.length; i += 2) opt[rest[i].replace(/^--/, '')] = rest[i + 1];
  if (!['gi', 'pkcr'].includes(line) || !xlsx || !opt.final || isNaN(Date.parse(opt.at))) throw new Error('usage: update.cjs <gi|pkcr> <file.xlsx> --file <name> --final <name> --at <ISO>');
  const out = path.join(__dirname, '../data.json'), data = JSON.parse(fs.readFileSync(out, 'utf8')), cur = data.updated[line];
  if (cur && cur.final === opt.final) { console.log('already current:', opt.final); return; }
  if (cur && Date.parse(cur.at) > Date.parse(opt.at)) throw new Error(`site already has newer data (${cur.at})`);
  const dict = opt.zh ? JSON.parse(fs.readFileSync(opt.zh, 'utf8')) : {};
  if (!dict || Array.isArray(dict) || Object.values(dict).some(x => typeof x !== 'string')) throw new Error('--zh: expected an object of strings');
  const browser = await load().chromium.launch(fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {});
  try {
    const p = await browser.newPage(); await p.goto('about:blank');
    await p.addScriptTag({ path: path.join(__dirname, 'xlsx.full.min.js') });
    await p.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'parser.js'), 'utf8') + ';window.Parser=Parser' });
    const r = await p.evaluate(async ([b, f, L, zh]) => { const r = await Parser.run(Uint8Array.from(atob(b), c => c.charCodeAt(0)), f, L); r.miss = Parser.fill(r.C, zh).length; return r; }, [fs.readFileSync(xlsx).toString('base64'), opt.file || opt.final, data.L, dict]);
    if (r.line !== line) throw new Error(`file is for ${r.line}, not ${line}`);
    data.L[line] = r.C; data.updated[line] = { at: new Date(opt.at).toISOString(), file: opt.file || opt.final, final: opt.final };
    fs.writeFileSync(out + '.tmp', JSON.stringify(data)); fs.renameSync(out + '.tmp', out);
    console.log(`updated ${line}: ${r.C.S.reduce((n, s) => n + (s.defects || []).length, 0)} defects`); if (r.miss) console.log(`note: ${r.miss} Thai texts have no Chinese translation`); r.warnings.forEach(w => console.log('warning:', w));
  } finally { await browser.close(); }
})().catch(e => { console.error('ERROR:', e.message); process.exit(1); });
