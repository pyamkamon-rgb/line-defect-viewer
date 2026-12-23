/* Line Defect Map: หน้า Admin (หน้าเดียวกับ Viewer + แถบสั่งงาน)
   ทุกคำสั่งไปที่ Apps Script ของเจ้าของ (apps-script/Code.gs) ซึ่งตรวจรหัส Admin เอง ในไฟล์นี้และใน repo ไม่มีรหัสใด ๆ */
const API_URL = ''; // ใส่ URL ของ Apps Script (ลงท้าย /exec) ได้ ถ้าว่างไว้ Admin กรอกเองครั้งแรกของแต่ละเครื่อง
const DRIVE = { staging: '19VyHCU4jM4rVZZcdmKpygH2oFgvWN1bs', gi: '1n7kUTc4pJVqRZWa9Iy7dM4P5ScCF7BBo', pkcr: '127YsegZWEeDGcz7xqaICGUrmzTd9gLW8' };
const FOLDER = { staging: 'AMC/Defect_GI/Staging', gi: 'AMC/Defect_GI/GI', pkcr: 'AMC/Defect_GI/PK-CR' };
const NAME = { gi: 'GI Line', pkcr: 'PK-CR Line' };
const viewerUrl = () => location.href.split('#')[0] + '#gi';
const folderLink = k => `<a href="https://drive.google.com/drive/folders/${DRIVE[k]}" target="_blank" rel="noopener">${FOLDER[k]}</a>`;
const msg = (k, s) => `<div class="msg ${k}"${k === 'e' ? ' role="alert"' : ''}>${s}</div>`;

let staged = {}, runMsgs = [], busy = '', note = null, sha = null; // sha = เวอร์ชันของ data.json ที่หน้านี้ใช้อยู่ (null = ยังไม่ได้เชื่อมต่อ)

/* ---------- การเชื่อมต่อ Apps Script ---------- */
const STORE = 'defmap-admin';
let conn = null; try { conn = JSON.parse(localStorage.getItem(STORE)); } catch (e) {}
const goodUrl = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);
async function api(action, args = {}, c = conn) {
  let r;
  // text/plain keeps this a simple request: Apps Script can't answer a CORS preflight.
  try { r = await (await fetch(c.url, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...args, action, key: c.key }) })).json(); }
  catch (e) { throw { code: 'offline' }; }
  if (!r.ok) throw { code: r.code, message: r.message };
  return r.result;
}
const apiError = (e, what) => ({
  offline: `${what}ไม่สำเร็จ: ติดต่อ Apps Script ไม่ได้ กรุณาตรวจอินเทอร์เน็ต และตรวจว่า Deploy แบบ Who has access: Anyone แล้ว`,
  bad_key: 'รหัส Admin ไม่ถูกต้อง กรุณากด "ออกจาก Admin" แล้วใส่รหัสใหม่',
  locked: 'ใส่รหัสผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่',
  gone: 'ไฟล์ใน Staging เปลี่ยนไปหลังจากรัน กรุณากด Cancel แล้วรันใหม่',
  conflict: 'มีการอัปเดตข้อมูลจากที่อื่นก่อนหน้านี้ กรุณากด Cancel แล้วรันใหม่'
})[e && e.code] || `${what}ไม่สำเร็จ: ${esc((e && e.message) || e)}`;
async function loadCurrent(c) {
  const r = await api('current', {}, c); DATA = JSON.parse(r.data); sha = r.sha;
  for (const C of Object.values(DATA.L)) Object.assign(memo, dictOf(C));
}

/* ---------- หน้าจอ ---------- */
const connectHtml = () => `<h2>เชื่อมต่อ Admin</h2>
  <p class="facts">ใส่ครั้งเดียวต่อเครื่อง รหัสเก็บในเบราว์เซอร์นี้เท่านั้น อย่าใส่ในเครื่องที่ใช้ร่วมกับคนอื่น</p>
  <form id="conn">${API_URL ? '' : `<label>URL ของ Apps Script<input name="url" type="url" required autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="${esc((conn && conn.url) || '')}"></label>`}
    <label>รหัส Admin<input name="key" type="password" required autocomplete="current-password"></label>
    <div class="row"><button class="btn p" id="go">เชื่อมต่อ</button><span class="facts" id="busy" role="status"></span></div></form>
  <div id="note"></div>
  <details><summary>ยังไม่เคยตั้งค่า</summary><ol class="steps">
    <li>สร้าง <a href="https://github.com/settings/personal-access-tokens/new?name=line-defect-map-admin&description=Line+Defect+Map+Admin&expires_in=366&contents=write" target="_blank" rel="noopener">GitHub token</a> เลือก Only select repositories แล้วเลือก <b>line-defect-viewer</b> เพียงตัวเดียว กด Generate แล้วคัดลอกเก็บไว้</li>
    <li>เปิด <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">Apps Script โปรเจกต์ใหม่</a> ด้วยบัญชี Google ที่เป็นเจ้าของโฟลเดอร์ Drive ลบโค้ดเดิม แล้ววางโค้ดนี้ <button class="btn" type="button" id="code">คัดลอกโค้ด</button> แล้วกดบันทึก</li>
    <li>ไปที่ Project Settings › Script Properties เพิ่ม Property ชื่อ <b>GITHUB_TOKEN</b> แล้ววาง token เป็นค่า</li>
    <li>กลับไปที่ Editor เลือกฟังก์ชัน <b>setup</b> กด Run แล้วอนุญาตสิทธิ์ (ถ้าขึ้นว่าแอปยังไม่ผ่านการตรวจสอบ ให้กด Advanced เพราะเป็นสคริปต์ของคุณเอง) รหัส Admin จะอยู่ใน Execution log ถ้าอยากตั้งรหัสเอง ให้แก้ค่า <b>ADMIN_KEY</b> ใน Script Properties เป็นรหัสที่เดายาก อย่างน้อย 12 ตัว</li>
    <li>กด Deploy › New deployment › Web app เลือก Execute as: <b>Me</b> และ Who has access: <b>Anyone</b> แล้วคัดลอก Web app URL มาใส่ด้านบน</li></ol></details>`;
const controlHtml = () => `<div class="row"><button class="btn p" type="button" id="run">รันข้อมูลใหม่</button><button class="btn" type="button" id="prev">Preview</button><span class="facts" id="busy" role="status"></span></div>
  <p class="facts">อัปโหลดไฟล์ Excel ลง ${folderLink('staging')} ก่อน แล้วกดรัน ระบบใช้ไฟล์ล่าสุดของแต่ละสาย ด้านล่างคือข้อมูลปัจจุบัน</p>
  <div id="note"></div><div id="result"></div>
  <details><summary>ลิงก์สำหรับส่งให้ผู้ชม และการเชื่อมต่อ</summary><p class="facts"><a href="${esc(viewerUrl())}">${esc(viewerUrl())}</a></p><div class="row"><button class="btn" type="button" id="copy">คัดลอกลิงก์</button><button class="btn" type="button" id="out">ออกจาก Admin</button></div></details>`;
async function copyText(btn, get) { try { await navigator.clipboard.writeText(await get()); btn.textContent = 'คัดลอกแล้ว'; } catch (e) { btn.textContent = 'คัดลอกไม่ได้'; } }
function adminScreen(k, id) {
  admin = true; const saved = conn && conn.key && goodUrl(API_URL || conn.url);
  openMap(DATA.L, topBar('Admin') + `<section class="box ctl">${saved ? controlHtml() : connectHtml()}</section>`, k || line, id);
  if (saved) {
    $('#copy').addEventListener('click', e => copyText(e.target, viewerUrl)); $('#out').addEventListener('click', signOut);
    $('#run').addEventListener('click', run); $('#prev').addEventListener('click', preview);
    if (!sha && !busy) firstLoad();
  } else {
    $('#conn').addEventListener('submit', connect);
    $('#code').addEventListener('click', e => copyText(e.target, async () => { const r = await fetch('apps-script/Code.gs', { cache: 'no-cache' }); if (!r.ok) throw r.status; return r.text(); }));
  }
  draw(); scrollTo(0, 0);
}
async function connect(e) {
  e.preventDefault(); if (busy) return;
  const f = new FormData(e.target), c = { url: (API_URL || f.get('url')).trim(), key: f.get('key').trim() };
  if (!goodUrl(c.url)) { note = ['e', 'URL ต้องขึ้นต้นด้วย https://script.google.com/macros/s/ และลงท้ายด้วย /exec']; draw(); return; }
  busy = 'กำลังเชื่อมต่อ…'; note = null; draw();
  try { await loadCurrent(c); conn = c; try { localStorage.setItem(STORE, JSON.stringify(c)); } catch (x) {} note = ['ok', 'เชื่อมต่อแล้ว พร้อมรันข้อมูลใหม่']; busy = ''; if (location.hash === '#admin') adminScreen(); else route(); }
  catch (x) { busy = ''; note = ['e', x && x.code === 'bad_key' ? 'รหัส Admin ไม่ถูกต้อง' : apiError(x, 'เชื่อมต่อ')]; draw(); }
}
function signOut() { if (busy) return; try { localStorage.removeItem(STORE); } catch (e) {} conn = conn && { url: conn.url }; sha = null; staged = {}; runMsgs = []; note = ['ok', 'ออกจาก Admin แล้ว เครื่องนี้ไม่เก็บรหัสไว้']; adminScreen(); }
/* เปิดหน้า Admin ครั้งแรก: ใช้ข้อมูลจาก GitHub โดยตรง เพราะเว็บอาจช้ากว่า 1-2 นาทีหลัง Approve */
async function firstLoad() {
  busy = 'กำลังโหลดข้อมูลปัจจุบัน…'; const at = cur && cur.id;
  try { await loadCurrent(); busy = ''; if (location.hash === '#admin') adminScreen(line, at); else route(); }
  catch (e) { busy = ''; if (location.hash !== '#admin') { route(); return; } note = ['e', apiError(e, 'โหลดข้อมูลปัจจุบัน')]; draw(); }
}
function draw() {
  if ($('#note')) $('#note').innerHTML = note ? msg(note[0], note[1]) : '';
  if ($('#busy')) $('#busy').textContent = busy;
  if ($('#go')) $('#go').disabled = !!busy;
  if (!$('#run')) return;
  const ready = !busy && Object.keys(staged).length > 0;
  $('#run').disabled = !!busy; $('#prev').disabled = !ready;
  $('#prev').classList.toggle('p', ready); $('#run').classList.toggle('p', !ready);
  $('#result').innerHTML = runMsgs.map(m => msg(m[0], m[1])).join('') + Object.keys(staged).map(diffHtml).join('');
}

/* ---------- เทียบกับข้อมูลปัจจุบัน ---------- */
/* ข้อมูลตามไฟล์ Excel ล้วน ๆ ไม่นับคำแปลอัตโนมัติ */
const plain = ({ tr = [], ...d }) => { for (const k of ['t', 'c', 'f', 'n']) { const z = k + '_zh'; if (tr.includes(k) || (d[z] && !d[z].length) || d[z] === '') delete d[z]; } return d; };
const trOf = d => JSON.stringify((d.tr || []).map(k => [k, d[k + '_zh']]));
function changes(k, C) {
  const core = x => { const d = plain(x); return JSON.stringify([d.t, d.c, d.f, d.m, d.st, d.d, d.t_zh, d.c_zh, d.f_zh, d.d_zh]); };
  return C.S.map((s, i) => {
    const p = DATA.L[k].S[i], o = p.defects || [], n = s.defects || [], ot = o.map(d => d.t), nt = n.map(d => d.t);
    const add = nt.filter(x => !ot.includes(x)).length, del = ot.filter(x => !nt.includes(x)).length, mod = n.filter(d => { const q = o.find(x => x.t === d.t); return q && core(q) !== core(d); }).length;
    const tr = n.filter(d => (d.tr || []).length && !o.some(x => x.t === d.t && trOf(x) === trOf(d))).length;
    const own = JSON.stringify(p.owners || []) !== JSON.stringify(s.owners || []);
    const pic = JSON.stringify(o.map(d => d.photos || [])) !== JSON.stringify(n.map(d => d.photos || [])) && !add && !del;
    return { s, o: o.length, n: n.length, what: [add && `เพิ่ม ${add}`, del && `ตัดออก ${del}`, mod && `แก้ไข ${mod}`, tr && `แปลเป็นจีน ${tr}`, pic && 'รูปเปลี่ยน', own && 'ผู้รับผิดชอบเปลี่ยน'].filter(Boolean).join(', ') };
  });
}
function diffHtml(k) {
  const rows = changes(k, staged[k].C).filter(r => r.what), u = safeUrl(staged[k].url);
  return `<h3 style="margin-top:18px">${NAME[k]}: ${u ? `<a href="${esc(u)}">${esc(staged[k].file)}</a>` : esc(staged[k].file)}</h3>
  ${rows.length ? `<div class="scroll"><table><thead><tr><th>Section</th><th class="n">ปัจจุบัน</th><th class="n">ข้อมูลใหม่</th><th>สิ่งที่เปลี่ยน</th></tr></thead><tbody>${rows.map(r => `<tr class="chg"><td>${r.s.no}. ${esc(r.s.name)}</td><td class="n">${r.o}</td><td class="n">${r.n}</td><td>${r.what}</td></tr>`).join('')}</tbody></table></div>` : '<p class="facts">ตารางต้นฉบับเปลี่ยน แต่รายการ Defect เหมือนเดิม</p>'}`;
}
/* ---------- แปลไทย → จีน เฉพาะข้อความที่ไฟล์ไม่มีภาษาจีน ---------- */
const memo = {}; // คำแปลที่ใช้อยู่แล้วบนหน้าเว็บ + ที่แปลในรอบนี้ ข้อความเดิมจึงได้คำแปลเดิม
const dictOf = C => { const o = {}; for (const s of C.S) for (const d of s.defects || []) for (const k of d.tr || []) { const z = [].concat(d[k + '_zh']); [].concat(d[k]).forEach((x, i) => { if (/[\u0e00-\u0e7f]/.test(x)) o[x] = z[i]; }); } return o; };
const nums = s => (s.match(/\d+/g) || []).sort().join('|');
const goodZh = (th, z) => typeof z === 'string' && /[\u3400-\u9fff]/.test(z) && !/[\u0e00-\u0e7f]/.test(z) && nums(th) === nums(z);
async function translate(texts) {
  for (let i = 0; i < texts.length; i += 50) {
    const part = texts.slice(i, i + 50), out = await api('translate', { texts: part });
    part.forEach((x, n) => { const z = typeof out[n] === 'string' ? out[n].trim() : ''; if (goodZh(x, z)) memo[x] = z; });
  }
}

/* ---------- รันข้อมูลใหม่ ---------- */
const libs = {};
const lib = src => libs[src] ||= new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete libs[src]; s.remove(); no(new Error('โหลดตัวอ่าน Excel ไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่')); }; document.head.append(s); });
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const touched = f => Math.max(Date.parse(f.createdTime) || 0, Date.parse(f.modifiedTime) || 0);
const guess = title => /PK|CRL/i.test(title) ? 'pkcr' : /GI/i.test(title) ? 'gi' : null;
async function run() {
  if (busy) return;
  staged = {}; runMsgs = []; note = null; busy = 'กำลังหาไฟล์ใน Google Drive…'; draw();
  try {
    const [found] = await Promise.all([api('list'), loadCurrent(), lib('tools/xlsx.full.min.js'), lib('tools/parser.js')]), done = {};
    const files = found.sort((a, b) => touched(b) - touched(a));
    if (!files.length) runMsgs.push(['w', `ไม่พบไฟล์ .xlsx ใน ${folderLink('staging')} กรุณาอัปโหลดไฟล์ก่อนแล้วกดรันอีกครั้ง`]);
    // Newest file of each line. A newest file that fails is reported, never silently replaced by an older one.
    for (const f of files.slice(0, 20)) {
      if (done.gi && done.pkcr) break;
      const g = guess(f.title); if (g && done[g]) continue;
      const src = f.id + '|' + f.modifiedTime;
      busy = `กำลังอ่าน ${f.title}…`; draw();
      try {
        const r = await Parser.run(fromB64(await api('read', { id: f.id })), f.title, DATA.L), k = r.line, u = DATA.updated[k];
        if (done[k]) continue;
        done[k] = true;
        const raw = C => JSON.stringify(C.S.map(s => [s.defects && s.defects.map(plain), s.owners])), same = u.src === src || raw(r.C) === raw(DATA.L[k]);
        let miss = Parser.fill(r.C, memo), why = null;
        if (miss.length) {
          busy = `กำลังแปล ${miss.length} ข้อความของ ${NAME[k]} เป็นภาษาจีน… อาจใช้เวลาถึง 2 นาที`; draw();
          try { await translate(miss); } catch (e) { why = e; }
          miss = Parser.fill(r.C, memo);
        }
        if (miss.length) runMsgs.push(['w', `${NAME[k]}: มี ${miss.length} ข้อความที่ยังแปลเป็นภาษาจีนไม่ได้ หน้าภาษาจีนจะแสดงภาษาไทยแทน ${why ? apiError(why, 'แปล') : 'กรุณาใส่ภาษาจีนใน Excel หรือกดรันใหม่'}`]);
        if (same && !changes(k, r.C).some(x => x.what.includes('แปล'))) { runMsgs.push(['w', `${NAME[k]}: ไฟล์ล่าสุด ${esc(f.title)} มีข้อมูลตรงกับข้อมูลปัจจุบันแล้ว ไม่มีอะไรต้องอัปเดต`]); continue; }
        staged[k] = { C: r.C, file: f.title, id: f.id, modifiedTime: f.modifiedTime, src, url: f.viewUrl };
        const tr = Object.keys(dictOf(r.C)).length; if (tr) runMsgs.push(['w', `${NAME[k]}: ใช้คำแปลจีนอัตโนมัติ ${tr} ข้อความ กด Preview แล้วเลือก 中文 เพื่อตรวจ คำแปลแสดงเป็นสีแดง`]);
        for (const w of r.warnings) runMsgs.push(['w', esc(`${NAME[k]}: ${w}`)]);
      } catch (e) {
        if (g) done[g] = true;
        runMsgs.push(['e', apiError(e, `อ่านไฟล์ ${esc(f.title)} `)]);
        if (e && ['offline', 'bad_key'].includes(e.code)) break;
      }
    }
    if (Object.keys(staged).length) runMsgs.unshift(['ok', `รันข้อมูลใหม่ของ ${Object.keys(staged).map(k => NAME[k]).join(' และ ')} เสร็จแล้ว กด Preview เพื่อตรวจก่อน Approve`]);
  } catch (e) { runMsgs.push(['e', apiError(e, 'อ่าน Google Drive ')]); }
  busy = ''; draw();
}

/* ---------- Preview + Cancel / Approve ---------- */
function preview() {
  const ks = Object.keys(staged); if (busy || !ks.length) return;
  const next = { ...DATA.L }; for (const k of ks) next[k] = staged[k].C;
  const k0 = ks.includes(line) ? line : ks[0], first = changes(k0, staged[k0].C).find(r => r.what);
  openMap(next, `<div class="pv"><span><b>Preview: ยังไม่เผยแพร่</b> · ข้อมูลใหม่ของ ${ks.map(k => NAME[k]).join(' และ ')}</span><span class="nav"><button class="btn" type="button" id="cancel">Cancel</button><button class="btn p" type="button" id="fin">Approve</button></span></div><div id="pvmsg"></div>`, k0, first && first.s.id);
  $('#cancel').addEventListener('click', () => { staged = {}; runMsgs = []; note = ['w', 'ยกเลิกแล้ว ข้อมูลปัจจุบันไม่เปลี่ยน ไฟล์ยังอยู่ใน Google Drive']; adminScreen(); scrollTo(0, 0); });
  $('#fin').addEventListener('click', approve); scrollTo(0, 0);
}
async function approve() {
  if (busy) return; const ks = Object.keys(staged), at = new Date().toISOString();
  const say = (k, s) => { $('#pvmsg').innerHTML = msg(k, s); };
  busy = 'approve'; $('#fin').disabled = $('#cancel').disabled = true; say('w', 'กำลังเผยแพร่ข้อมูลใหม่และย้ายไฟล์ใน Google Drive…');
  const next = { ...DATA, L: { ...DATA.L }, updated: { ...DATA.updated } };
  for (const k of ks) { next.L[k] = staged[k].C; next.updated[k] = { at, file: staged[k].file, final: staged[k].file, src: staged[k].src }; }
  try {
    const r = await api('publish', { sha, data: JSON.stringify(next), files: ks.map(k => ({ line: k, id: staged[k].id, modifiedTime: staged[k].modifiedTime })) });
    DATA = next; sha = r.sha; staged = {}; runMsgs = []; busy = '';
    note = r.notMoved.length ? ['w', `Approve เรียบร้อยแล้ว แต่ย้ายไฟล์ ${esc(r.notMoved.join(', '))} ออกจาก ${folderLink('staging')} ไม่ได้ กรุณาย้ายเองใน Google Drive`]
      : ['ok', `Approve เรียบร้อยแล้ว ${ks.map(k => NAME[k]).join(' และ ')} เป็นข้อมูลปัจจุบัน และย้ายไฟล์ไป ${ks.map(folderLink).join(' และ ')} แล้ว ผู้ชมจะเห็นข้อมูลใหม่ภายใน 1–2 นาที`];
    adminScreen();
  } catch (e) {
    // No answer doesn't mean nothing happened: the data may already be published.
    say('e', apiError(e, 'Approve ') + (e && e.code === 'offline' ? ' อาจเผยแพร่ไปแล้ว กรุณารีเฟรชหน้าเพื่อตรวจก่อนลองใหม่' : ' ข้อมูลปัจจุบันยังไม่ถูกเปลี่ยน'));
  } finally { busy = ''; if ($('#fin')) $('#fin').disabled = $('#cancel').disabled = false; }
}
