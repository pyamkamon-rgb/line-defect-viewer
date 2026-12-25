/* Line Defect Map: หน้า Admin (หน้าเดียวกับ Viewer + แถบสั่งงาน)
   ทุกคำสั่งไปที่ Apps Script ของเจ้าของ (apps-script/Code.gs) ซึ่งตรวจ User ID และ Password เองทุกคำสั่ง
   ในไฟล์นี้และใน repo ไม่มีรหัสใด ๆ เบราว์เซอร์จำ URL ไว้ในเครื่อง และจำการเข้าสู่ระบบจนกว่าจะปิดแท็บ */
const DRIVE = { staging: '19VyHCU4jM4rVZZcdmKpygH2oFgvWN1bs', gi: '1n7kUTc4pJVqRZWa9Iy7dM4P5ScCF7BBo', pkcr: '127YsegZWEeDGcz7xqaICGUrmzTd9gLW8' };
const FOLDER = { staging: 'AMC/Defect_GI/Staging', gi: 'AMC/Defect_GI/GI', pkcr: 'AMC/Defect_GI/PK-CR' };
const NAME = { gi: 'GI Line', pkcr: 'PK-CR Line' };
const viewerUrl = () => location.href.split('#')[0] + '#gi';
const folderLink = k => `<a href="https://drive.google.com/drive/folders/${DRIVE[k]}" target="_blank" rel="noopener">${FOLDER[k]}</a>`;
const msg = (k, s) => `<div class="msg ${k}"${k === 'e' ? ' role="alert"' : ''}>${s}</div>`;

let staged = {}, runMsgs = [], busy = '', note = null, sha = null; // sha = เวอร์ชันของ data.json ที่หน้านี้ใช้อยู่ (null = ยังไม่ได้เชื่อมต่อ)

/* ---------- การเชื่อมต่อ Apps Script ---------- */
/* URL ของ Apps Script (ลงท้าย /exec) เป็นสาธารณะได้ เพราะสคริปต์ตรวจ User ID และ Password เอง ถ้าว่าง หน้าเข้าสู่ระบบจะมีช่องให้กรอก */
const API_URL = 'https://script.google.com/macros/s/AKfycbxlFXhLWyCfqWJCumnY0SUhgpmvF7EJ5r4tbU20LYeUXAV0qhvqff0H8l_W54-TX5Xs/exec';
const STORE = 'defmap-admin';
let url = '', conn = null; // conn = { url, user, password } หลังเข้าสู่ระบบ
try { url = (JSON.parse(localStorage.getItem(STORE)) || {}).url || ''; conn = JSON.parse(sessionStorage.getItem(STORE)); } catch (e) {}
const DEVICE = 'defmap-device'; // ใบรับรองเครื่องจากสคริปต์ ใช้แทน Password ไม่ได้
const device = () => { try { return localStorage.getItem(DEVICE) || ''; } catch (e) { return ''; } };
const goodUrl = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u);
async function api(action, args = {}, c = conn) {
  let r;
  // text/plain keeps this a simple request: Apps Script can't answer a CORS preflight.
  try { r = await (await fetch(API_URL || c.url, { method: 'POST', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ ...args, action, user: c.user, password: c.password, device: device() }) })).json(); }
  catch (e) { throw { code: 'offline' }; }
  if (!r.ok) throw { code: r.code === 'bad_login' && !r.v ? 'bad_login_v1' : r.code, message: r.message };
  return r.result;
}
const OLD_SCRIPT = 'สคริปต์ใน Google ยังเป็นโค้ดรุ่นเก่า กรุณาคัดลอกโค้ดใหม่ไปวางทับ บันทึก แล้ว Deploy เป็นเวอร์ชันใหม่ ตามข้อ 2–4 ด้านล่าง';
const apiError = (e, what) => ({
  offline: `${what}ไม่สำเร็จ: ติดต่อ Apps Script ไม่ได้ กรุณาเปิด URL ของสคริปต์ในแท็บใหม่ ต้องขึ้นว่า "สคริปต์ทำงานแล้ว" ถ้าขึ้นว่าไม่พบฟังก์ชัน doGet แปลว่ายังไม่ได้บันทึกโค้ดหรือยังไม่ได้ Deploy เวอร์ชันใหม่ ถ้าขึ้นหน้าให้ลงชื่อเข้าใช้ แปลว่ายังไม่ได้เลือกผู้มีสิทธิ์เข้าถึงเป็น "ทุกคน"`,
  bad_key: OLD_SCRIPT,
  bad_login: 'User ID หรือ Password ไม่ถูกต้อง',
  bad_login_v1: 'User ID หรือ Password ไม่ถูกต้อง ถ้าเป็น user ที่เพิ่มใหม่ ให้คัดลอกโค้ดใหม่ไปวางทับ แล้ว Deploy เป็นเวอร์ชันใหม่ก่อน ตามข้อ 2 และ 4 ด้านล่าง',
  locked: 'User ID นี้ใส่ Password ผิดหลายครั้ง กรุณารอ 10 นาทีแล้วลองใหม่',
  gone: 'ไฟล์ใน Staging เปลี่ยนไปหลังจากรัน กรุณากด Cancel แล้วรันใหม่',
  conflict: 'มีการอัปเดตข้อมูลจากที่อื่นก่อนหน้านี้ กรุณากด Cancel แล้วรันใหม่'
})[e && e.code] || `${what}ไม่สำเร็จ: ${esc((e && e.message) || e)}`;
async function loadCurrent(c) {
  const r = await api('current', {}, c); DATA = JSON.parse(r.data); sha = r.sha;
  for (const C of Object.values(DATA.L)) Object.assign(memo, dictOf(C));
}

/* ---------- หน้าจอ ---------- */
const loginHtml = () => `<h2>เข้าสู่ระบบ Admin</h2>
  <form id="conn">
    <label>User ID<input name="user" required autocomplete="username" autocapitalize="none" spellcheck="false"></label>
    <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
${API_URL ? '' : `    <label>URL ของ Apps Script (ใส่ครั้งเดียวต่อเครื่อง)<input name="url" type="url" required autocomplete="off" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(url)}"></label>\n`}    <div class="row"><button class="btn p" id="go">เข้าสู่ระบบ</button><span class="facts" id="busy" role="status"></span></div></form>
  <div id="note"></div>
  <details><summary>ยังไม่เคยตั้งค่า หรือต้องการเพิ่ม user / เปลี่ยน Password</summary><ol class="steps">
    <li>สร้าง <a href="https://github.com/settings/personal-access-tokens/new?name=line-defect-map-admin&description=Line+Defect+Map+Admin&expires_in=366&contents=write" target="_blank" rel="noopener">GitHub token</a> เลือก Only select repositories แล้วเลือก <b>line-defect-viewer</b> เพียงตัวเดียว กด Generate แล้วคัดลอกเก็บไว้ (ถ้ามี token เดิมแล้ว ข้ามได้)</li>
    <li>เปิด <a href="https://script.google.com/home" target="_blank" rel="noopener">Apps Script</a> ด้วยบัญชี Google ที่เป็นเจ้าของโฟลเดอร์ Drive เปิดโปรเจ็กต์เดิมหรือสร้างใหม่ ลบโค้ดเดิมทั้งหมด วางโค้ดนี้ <button class="btn" type="button" id="code">คัดลอกโค้ด</button> แล้วกดบันทึก (Ctrl+S)</li>
    <li>ไปที่ <b>การตั้งค่าโปรเจ็กต์</b> (รูปเฟือง) › <b>พร็อพเพอร์ตี้ของสคริปต์</b> เพิ่มรายการ แล้วกดบันทึก<br><b>GITHUB_TOKEN</b> = token จากข้อ 1<br><b>USER_</b>ตามด้วย User ID = Password ของคนนั้น อย่างน้อย 10 ตัว หนึ่งรายการต่อหนึ่งคน เช่นชื่อ <b>USER_somchai</b> คือ User ID <b>somchai</b> (ADMIN_USER และ ADMIN_PASSWORD ที่ตั้งไว้เดิมยังใช้ได้)<br>เพิ่ม ลบ หรือเปลี่ยน Password ภายหลังได้ที่นี่ มีผลทันที ไม่ต้อง Deploy ใหม่</li>
    <li>กด <b>ทำให้ใช้งานได้</b> (Deploy) มุมขวาบน<br>ครั้งแรก: <b>การทำให้ใช้งานได้ใหม่</b> › <b>เว็บแอป</b> › ดำเนินการในฐานะ (Execute as) <b>ฉัน</b> › ผู้มีสิทธิ์เข้าถึง (Who has access) <b>ทุกคน</b> แล้วอนุญาตสิทธิ์เมื่อระบบถาม (ถ้าขึ้นว่าแอปยังไม่ผ่านการตรวจสอบ ให้กดขั้นสูง เพราะเป็นสคริปต์ของคุณเอง)<br>เคย Deploy แล้ว: <b>จัดการการทำให้ใช้งานได้</b> › รูปดินสอ › เวอร์ชัน: <b>เวอร์ชันใหม่</b> › ทำให้ใช้งานได้ โดย URL จะเป็นอันเดิม</li>
    <li>เปิด URL ที่ลงท้ายด้วย /exec ในแท็บใหม่ ต้องขึ้นว่า <b>สคริปต์ทำงานแล้ว</b> และ <b>ตั้งค่าครบแล้ว</b>${API_URL ? '' : ' จากนั้นนำ URL มาใส่ด้านบน'}</li></ol></details>`;
const controlHtml = () => `<div class="row"><button class="btn p" type="button" id="run">รันข้อมูลใหม่</button><button class="btn" type="button" id="prev">Preview</button><button class="btn" type="button" id="out">ออกจากระบบ (${esc(conn.user)})</button><span class="facts" id="busy" role="status"></span></div>
  <p class="facts">อัปโหลดไฟล์ Excel ลง ${folderLink('staging')} ก่อน แล้วกดรัน ระบบใช้ไฟล์ล่าสุดของแต่ละสาย ด้านล่างคือข้อมูลปัจจุบัน</p>
  <div id="note"></div><div id="result"></div>
  <details><summary>ลิงก์สำหรับส่งให้ผู้ชม</summary><p class="facts"><a href="${esc(viewerUrl())}">${esc(viewerUrl())}</a></p><div class="row"><button class="btn" type="button" id="copy">คัดลอกลิงก์</button></div></details>`;
async function copyText(btn, get) { try { await navigator.clipboard.writeText(await get()); btn.textContent = 'คัดลอกแล้ว'; } catch (e) { btn.textContent = 'คัดลอกไม่ได้'; } }
function adminScreen(k, id) {
  admin = true;
  if (!conn) {
    $('main').className = ''; $('main').innerHTML = topBar('Admin') + `<section class="box ctl">${loginHtml()}</section>`;
    $('#conn').addEventListener('submit', login);
    $('#code').addEventListener('click', e => copyText(e.target, async () => { const r = await fetch('apps-script/Code.gs', { cache: 'no-cache' }); if (!r.ok) throw r.status; return r.text(); }));
  } else {
    openMap(DATA.L, topBar('Admin') + `<section class="box ctl">${controlHtml()}</section>`, k || line, id);
    $('#copy').addEventListener('click', e => copyText(e.target, viewerUrl)); $('#out').addEventListener('click', () => signOut(['ok', 'ออกจากระบบแล้ว']));
    $('#run').addEventListener('click', run); $('#prev').addEventListener('click', preview);
    if (!sha && !busy) firstLoad();
  }
  draw(); scrollTo(0, 0);
}
async function login(e) {
  e.preventDefault(); if (busy) return;
  const f = new FormData(e.target), c = { url: API_URL || f.get('url').trim(), user: f.get('user').trim(), password: f.get('password').trim() };
  if (!goodUrl(c.url)) { note = ['e', 'URL ต้องขึ้นต้นด้วย https://script.google.com/macros/s/ และลงท้ายด้วย /exec']; draw(); return; }
  busy = 'กำลังเข้าสู่ระบบ…'; note = null; draw();
  try {
    const who = await api('login', {}, c); // a script without a password check doesn't know this command, so it is refused
    await Promise.all([loadCurrent(c), api('list', {}, c)]); conn = c; url = c.url;
    try { if (who.device) localStorage.setItem(DEVICE, who.device); localStorage.setItem(STORE, JSON.stringify({ url })); sessionStorage.setItem(STORE, JSON.stringify(c)); } catch (x) {}
    note = ['ok', 'เข้าสู่ระบบแล้ว พร้อมรันข้อมูลใหม่']; busy = ''; if (location.hash === '#admin') adminScreen(); else route();
  } catch (x) { busy = ''; note = ['e', x && x.code === 'bad_request' ? OLD_SCRIPT : apiError(x, 'เข้าสู่ระบบ')]; draw(); }
}
function signOut(why) { if (busy) return; try { sessionStorage.removeItem(STORE); } catch (e) {} conn = null; sha = null; staged = {}; runMsgs = []; note = why; adminScreen(); }
/* เปิดหน้า Admin ครั้งแรก: ใช้ข้อมูลจาก GitHub โดยตรง เพราะเว็บอาจช้ากว่า 1-2 นาทีหลัง Approve */
async function firstLoad() {
  busy = 'กำลังโหลดข้อมูลปัจจุบัน…'; const at = cur && cur.id;
  try { await loadCurrent(); busy = ''; if (location.hash === '#admin') adminScreen(line, at); else route(); }
  catch (e) { busy = ''; if (location.hash !== '#admin') { route(); return; } note = ['e', apiError(e, 'โหลดข้อมูลปัจจุบัน')]; if (e && ['bad_login', 'bad_login_v1', 'bad_request', 'bad_key'].includes(e.code)) signOut(note); else draw(); }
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
        if (e && ['offline', 'bad_login', 'bad_login_v1', 'locked'].includes(e.code)) break;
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
