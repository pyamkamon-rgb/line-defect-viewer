/* Line Defect Map: ตัวเชื่อมระหว่างหน้า Admin กับ Google Drive และ GitHub รันในบัญชี Google ของเจ้าของ
   ใส่ค่าใน Script Properties (การตั้งค่าโปรเจ็กต์ > พร็อพเพอร์ตี้ของสคริปต์) ห้ามเขียนลงในไฟล์นี้
     GITHUB_TOKEN    token ของ GitHub เฉพาะ repo นี้ สิทธิ์ Contents: Read and write
     USER_<User ID>  Password ของ user นั้น อย่างน้อย 10 ตัว หนึ่งบรรทัดต่อหนึ่งคน เช่นชื่อ USER_somchai คือ User ID somchai
     ADMIN_USER, ADMIN_PASSWORD  user เดิม (ยังใช้ได้) */
const REPO = 'pyamkamon-rgb/line-defect-viewer', BRANCH = 'main', DATA_FILE = 'data.json';
const FOLDERS = { staging: '19VyHCU4jM4rVZZcdmKpygH2oFgvWN1bs', gi: '1n7kUTc4pJVqRZWa9Iy7dM4P5ScCF7BBo', pkcr: '127YsegZWEeDGcz7xqaICGUrmzTd9gLW8' };

const ACTIONS = { login: q => ({ user: q.user, device: newDevice(q.user) }), current: current, list: list, read: read, translate: translate, publish: publish };
const prop = k => (PropertiesService.getScriptProperties().getProperty(k) || '').trim();
/* เปิด Web app URL ในเบราว์เซอร์เพื่อตรวจการตั้งค่า URL เป็นสาธารณะ จึงบอกแค่ว่าครบหรือไม่ */
const VERSION = 3;
function doGet() {
  const ok = prop('GITHUB_TOKEN') && Array.from(users().values()).some(p => p.length >= MIN_PASSWORD);
  return ContentService.createTextOutput('Line Defect Map: สคริปต์ทำงานแล้ว (รุ่น ' + VERSION + ')\n' + (ok ? 'ตั้งค่าครบแล้ว' : 'ยังตั้งค่าไม่ครบ: ต้องมี GITHUB_TOKEN และ user อย่างน้อย 1 คนที่ Password ยาว ' + MIN_PASSWORD + ' ตัวขึ้นไป'));
}
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    q.user = checkLogin(q.user, q.password, q.device);
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, q.action)) throw fail('bad_request', 'ไม่รู้จักคำสั่ง');
    return reply({ ok: true, result: ACTIONS[q.action](q) });
  } catch (x) { return reply({ ok: false, v: VERSION, code: x.code || 'error', message: String(x.message || x) }); }
}
/* ผู้ใช้ทั้งหมด { User ID: Password } จากพร็อพเพอร์ตี้ USER_<User ID> และ ADMIN_USER / ADMIN_PASSWORD */
const MIN_PASSWORD = 10;
function users() {
  const all = PropertiesService.getScriptProperties().getProperties(), out = new Map();
  Object.keys(all).forEach(k => { const id = k.trim().slice(5).trim(), p = all[k].trim(); if (/^\s*USER_/.test(k) && id && p) out.set(id, p); });
  if (prop('ADMIN_USER') && prop('ADMIN_PASSWORD')) out.set(prop('ADMIN_USER'), prop('ADMIN_PASSWORD'));
  return out;
}
/* เครื่องที่เคยเข้าสู่ระบบสำเร็จได้ใบรับรองของตัวเอง คนอื่นที่เดารหัสผิดซ้ำ ๆ จึงล็อก user ออกจากเครื่องนั้นไม่ได้
   ใบรับรองใช้แทน Password ไม่ได้ */
function sign(nonce, id) {
  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty('DEVICE_SECRET')) props.setProperty('DEVICE_SECRET', Utilities.getUuid() + Utilities.getUuid());
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(nonce + '|' + id, props.getProperty('DEVICE_SECRET'), Utilities.Charset.UTF_8));
}
function newDevice(id) { const nonce = Utilities.getUuid(); return nonce + '.' + sign(nonce, id); }
function knownDevice(device, id) { const m = /^([\w-]{36})\.(.+)$/.exec(String(device)); return m && hash(m[2]) === hash(sign(m[1], id)) ? m[1] : ''; }
/* ตรวจทุกคำสั่งและคืน User ID ใส่ผิดครบ 10 ครั้งใน 10 นาที: หยุดรับ User ID นั้นชั่วคราว กันการเดารหัส */
function checkLogin(user, password, device) {
  const all = users(), id = String(user);
  if (!all.size) throw fail('not_ready', 'ยังไม่ได้เพิ่ม user ในพร็อพเพอร์ตี้ของสคริปต์');
  const cache = CacheService.getScriptCache(), slot = 'bad:' + hash(id) + knownDevice(device, id), n = Number(cache.get(slot) || 0);
  if (n >= 10) throw fail('locked', 'ใส่รหัสผิดหลายครั้ง');
  if (!all.has(id) || hash(String(password)) !== hash(all.get(id))) {
    cache.put(slot, String(n + 1), 600);
    throw fail('bad_login', 'User ID หรือ Password ไม่ถูกต้อง');
  }
  if (all.get(id).length < MIN_PASSWORD) throw fail('not_ready', 'Password ของ user นี้ต้องยาวอย่างน้อย ' + MIN_PASSWORD + ' ตัว กรุณาแก้ในพร็อพเพอร์ตี้ของสคริปต์');
  return id;
}
const hash = s => Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
function fail(code, message) { const e = new Error(message); e.code = code; return e; }

/* ---------- GitHub ---------- */
function github(method, path, body, accept) {
  const token = prop('GITHUB_TOKEN');
  if (!token) throw fail('github', 'ยังไม่ได้ใส่ GITHUB_TOKEN ใน Script Properties');
  const opt = { method: method, muteHttpExceptions: true, headers: { Authorization: 'Bearer ' + token, Accept: accept || 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } };
  if (body) { opt.contentType = 'application/json'; opt.payload = JSON.stringify(body); }
  const r = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + path, opt), c = r.getResponseCode();
  if (c === 409) throw fail('conflict', 'ข้อมูลบน GitHub เปลี่ยนไปก่อนหน้านี้');
  if (c === 401) throw fail('github', 'GITHUB_TOKEN หมดอายุหรือไม่ถูกต้อง');
  if (c === 403 || c === 404) throw fail('github', 'GITHUB_TOKEN เข้าถึง ' + REPO + ' ไม่ได้ ต้องเลือก repo นี้และให้สิทธิ์ Contents: Read and write');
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
      message: 'Update defect data: ' + moves.map(m => m.title).join(', ') + '\n\nApproved by: ' + q.user, content: Utilities.base64Encode(q.data, Utilities.Charset.UTF_8) }).getContentText());
    /* เผยแพร่แล้ว: ถ้าย้ายไฟล์ไม่ได้ให้แจ้งเตือน ไม่ถือว่า Approve ล้มเหลว */
    const notMoved = moves.filter(m => { try { m.file.moveTo(DriveApp.getFolderById(FOLDERS[m.line])); return false; } catch (x) { return true; } }).map(m => m.title);
    return { sha: r.content.sha, notMoved: notMoved };
  } finally { lock.releaseLock(); }
}
