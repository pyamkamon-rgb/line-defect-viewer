/* Line Defect Map: ตัวเชื่อมระหว่างหน้า Admin กับ Google Drive และ GitHub
   รันในบัญชี Google ของเจ้าของ รหัสทั้งหมดเก็บใน Script Properties ห้ามเขียนรหัสลงในไฟล์นี้
     GITHUB_TOKEN  token ของ GitHub (เฉพาะ repo นี้ สิทธิ์ Contents: Read and write) ใส่เอง
     ADMIN_KEY     รหัส Admin ฟังก์ชัน setup สร้างให้ เปลี่ยนเป็นรหัสที่ตั้งเองได้ อย่างน้อย 12 ตัว */
const REPO = 'pyamkamon-rgb/line-defect-viewer', BRANCH = 'main', DATA_FILE = 'data.json';
const FOLDERS = { staging: '19VyHCU4jM4rVZZcdmKpygH2oFgvWN1bs', gi: '1n7kUTc4pJVqRZWa9Iy7dM4P5ScCF7BBo', pkcr: '127YsegZWEeDGcz7xqaICGUrmzTd9gLW8' };

/* กด Run ฟังก์ชันนี้หนึ่งครั้งหลังใส่ GITHUB_TOKEN แล้วดูรหัส Admin ใน Execution log */
function setup() {
  Object.keys(FOLDERS).forEach(k => console.log('Google Drive: ' + DriveApp.getFolderById(FOLDERS[k]).getName()));
  const repo = JSON.parse(github('get', '').getContentText());
  if (!repo.permissions || !repo.permissions.push) throw new Error('GITHUB_TOKEN ยังไม่มีสิทธิ์เขียน (Contents: Read and write)');
  console.log('GitHub: ' + repo.full_name);
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('ADMIN_KEY')) props.setProperty('ADMIN_KEY', newKey());
  console.log('รหัส Admin (เก็บเป็นความลับ): ' + props.getProperty('ADMIN_KEY'));
}
/* ใช้เมื่อรหัส Admin รั่ว: รหัสเดิมจะใช้ไม่ได้ทันที */
function resetAdminKey() { PropertiesService.getScriptProperties().deleteProperty('ADMIN_KEY'); setup(); }
const newKey = () => (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');

const ACTIONS = { current: current, list: list, read: read, translate: translate, publish: publish };
function doGet() { return reply({ ok: true, app: 'line-defect-map' }); }
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents), key = PropertiesService.getScriptProperties().getProperty('ADMIN_KEY');
    if (!key || key.length < 12) throw fail('not_ready', key ? 'ADMIN_KEY ต้องยาวอย่างน้อย 12 ตัว' : 'ยังไม่ได้รัน setup');
    checkKey(q.key, key);
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, q.action)) throw fail('bad_request', 'ไม่รู้จักคำสั่ง');
    return reply({ ok: true, result: ACTIONS[q.action](q) });
  } catch (x) { return reply({ ok: false, code: x.code || 'error', message: String(x.message || x) }); }
}
/* ใส่ผิดครบ 10 ครั้งใน 10 นาที: หยุดรับรหัสชั่วคราว กันการเดารหัส */
function checkKey(given, key) {
  const cache = CacheService.getScriptCache(), n = Number(cache.get('bad') || 0);
  if (n >= 10) throw fail('locked', 'ใส่รหัสผิดหลายครั้ง');
  if (typeof given === 'string' && hash(given) === hash(key)) return;
  cache.put('bad', String(n + 1), 600);
  throw fail('bad_key', 'รหัส Admin ไม่ถูกต้อง');
}
const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
const hash = s => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s));
function fail(code, message) { const e = new Error(message); e.code = code; return e; }

/* ---------- GitHub ---------- */
function github(method, path, body, accept) {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw fail('github', 'ยังไม่ได้ใส่ GITHUB_TOKEN ใน Script Properties');
  const opt = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token.trim(), Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + path, opt), c = r.getResponseCode();
  if (c === 409) throw fail('conflict', 'ข้อมูลบน GitHub เปลี่ยนไปก่อนหน้านี้');
  if (c === 401) throw fail('github', 'GITHUB_TOKEN หมดอายุหรือไม่ถูกต้อง');
  if (c < 200 || c > 299) throw fail('github', 'GitHub ตอบกลับ HTTP ' + c);
  return r;
}
/* ข้อมูลปัจจุบันจาก repo โดยตรง (เว็บอาจช้ากว่า 1-2 นาทีหลัง Approve) */
function current() {
  const sha = JSON.parse(github('get', '/contents/' + DATA_FILE + '?ref=' + BRANCH, null, 'application/vnd.github.object+json').getContentText()).sha;
  return { sha: sha, data: github('get', '/git/blobs/' + sha, null, 'application/vnd.github.raw+json').getContentText('UTF-8') };
}

/* ---------- Google Drive (อ่านได้เฉพาะไฟล์ .xlsx ใน Staging) ---------- */
const info = f => ({ id: f.getId(), title: f.getName(), createdTime: f.getDateCreated().toISOString(), modifiedTime: f.getLastUpdated().toISOString(), viewUrl: f.getUrl() });
function staged() {
  const it = DriveApp.getFolderById(FOLDERS.staging).getFiles(), out = [];
  while (it.hasNext()) { const f = it.next(); if (/\.xlsx$/i.test(f.getName()) && !f.isTrashed()) out.push(f); }
  return out;
}
function stagedFile(id) { const f = staged().find(x => x.getId() === id); if (!f) throw fail('gone', 'ไม่พบไฟล์นี้ใน Staging แล้ว'); return f; }
function list() { return staged().map(info); }
function read(q) { return Utilities.base64Encode(stagedFile(q.id).getBlob().getBytes()); }

/* ---------- แปลไทย -> จีน ---------- */
function translate(q) {
  if (!Array.isArray(q.texts) || q.texts.length > 100) throw fail('bad_request', 'ข้อความที่ส่งมาแปลไม่ถูกต้อง');
  return q.texts.map(t => LanguageApp.translate(String(t), 'th', 'zh-CN'));
}

/* ---------- Approve: เผยแพร่ data.json แล้วย้ายไฟล์จาก Staging ไป GI / PK-CR ---------- */
function publish(q) {
  const d = JSON.parse(q.data), files = q.files || [];
  if (!d.L || !d.L.gi || !d.L.pkcr || !d.updated || !d.img || !files.length) throw fail('bad_request', 'ข้อมูลไม่ครบ');
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw fail('busy', 'มีการ Approve อื่นกำลังทำงาน');
  try {
    const moves = files.map(x => {
      if (x.line !== 'gi' && x.line !== 'pkcr') throw fail('bad_request', 'ไม่รู้จักสายการผลิต');
      const f = stagedFile(x.id);
      if (f.getLastUpdated().toISOString() !== x.modifiedTime) throw fail('gone', 'ไฟล์ถูกแก้ไขหลังจากรัน');
      return { file: f, line: x.line, title: f.getName() };
    });
    const who = { name: 'Line Defect Map Admin', email: 'noreply@github.com' };
    const r = JSON.parse(github('put', '/contents/' + DATA_FILE, { branch: BRANCH, sha: q.sha, author: who, committer: who,
      message: 'Update defect data: ' + moves.map(m => m.title).join(', '), content: Utilities.base64Encode(q.data, Utilities.Charset.UTF_8) }).getContentText());
    /* เผยแพร่แล้ว: ถ้าย้ายไฟล์ไม่ได้ให้แจ้งเตือน ไม่ถือว่า Approve ล้มเหลว */
    const notMoved = moves.filter(m => { try { m.file.moveTo(DriveApp.getFolderById(FOLDERS[m.line])); return false; } catch (x) { return true; } }).map(m => m.title);
    return { sha: r.content.sha, notMoved: notMoved };
  } finally { lock.releaseLock(); }
}
