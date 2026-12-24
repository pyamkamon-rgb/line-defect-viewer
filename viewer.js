/* Line Defect Map: แผนที่ (Viewer), หน้า Landing และเส้นทางหน้าจอ ข้อมูลปัจจุบันอยู่ใน data.json หน้า Admin อยู่ใน admin.js */
let DATA;
const T = {
  th: { lineTabs: 'เลือกสายการผลิต', lgHas: 'มีข้อมูล Defect (ตัวเลข = จำนวน Defect)', lgNo: 'ยังไม่มีข้อมูล', lgMob: 'มือถือ: เลื่อนภาพซ้าย–ขวา หรือเลือกจากแถบด้านล่าง',
    strip: 'เลือก Section ตามลำดับสายการผลิต', stSec: 'Section ที่มีข้อมูล', stDef: 'Defect ทั้งหมด', stNoFix: 'ยังไม่มีมาตรการแก้ไข',
    owners: 'ผู้รับผิดชอบหลัก', cause: 'สาเหตุ', fix: 'มาตรการแก้ไข', photos: 'รูปประกอบ', noCause: 'เอกสารต้นฉบับไม่ระบุสาเหตุ', noFix: 'ยังไม่มีมาตรการแก้ไข (เอกสารไม่ระบุ)',
    src: 'ที่มา', srcBtn: 'ดูตารางต้นฉบับ', emptyT: 'ยังไม่มีข้อมูล Defect', emptyB: 'ไฟล์ข้อมูลล่าสุดยังไม่มีรายการของ Section นี้',
    prev: '← ก่อนหน้า', next: 'ถัดไป →', noData: 'ยังไม่มีข้อมูล', close: 'ปิด', photoOf: 'รูปประกอบ: ',
    found: 'เดือนที่พบ', status: 'สถานะ', notSet: 'ไม่ระบุ', home: 'หน้าแรก', viewer: 'Viewer · ดูอย่างเดียว', updated: 'ข้อมูลล่าสุด', thOnly: '' },
  zh: { lineTabs: '选择生产线', lgHas: '有缺陷数据 (数字 = 缺陷数量)', lgNo: '暂无数据', lgMob: '手机:左右滑动线路图,或从下方栏选择',
    strip: '按生产线顺序选择区段', stSec: '有数据的区段', stDef: '缺陷总数', stNoFix: '尚无对策',
    owners: '主要负责人', cause: '原因', fix: '对策', photos: '照片', noCause: '原始文件未注明原因', noFix: '尚无对策 (原始文件未注明)',
    src: '来源', srcBtn: '查看原始表格', emptyT: '暂无缺陷数据', emptyB: '最新数据文件中没有本区段的记录',
    prev: '← 上一个', next: '下一个 →', noData: '暂无数据', close: '关闭', photoOf: '照片: ',
    found: '发现月份', status: '状态', notSet: '未注明', home: '首页', viewer: 'Viewer · 仅供查看', updated: '最新数据', thOnly: '本区段的原始文件只有泰文,以下内容显示泰文原文。' }
};
let lang = 'th', line = 'gi', S = [], cur = null, L;
let admin = false; // หน้า Admin ใช้แผนที่เดียวกับ Viewer แต่คง #admin ไว้ใน URL
const t = k => T[lang][k], zh = () => lang === 'zh';
const tx = (o, k) => (zh() && o[k + '_zh']) || o[k];
const tl = (o, k) => (zh() && o[k + '_zh'] && o[k + '_zh'].length) ? o[k + '_zh'] : o[k];
/* ช่องที่ระบบแปลไทย→จีนตอนรัน: แสดงสีแดงในหน้าภาษาจีน */
const mt = (d, k) => zh() && (d.tr || []).includes(k) ? ' class="mt" title="自动翻译"' : '';
const $ = s => document.querySelector(s), $$ = s => document.querySelectorAll(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const has = s => (s.defects || []).length > 0;
const count = C => { const w = C.S.filter(has), d = w.flatMap(s => s.defects); return { sec: w.length, all: C.S.length, def: d.length, noFix: d.filter(x => !x.f.length).length }; };
const safeUrl = u => /^https:\/\//.test(u || '') ? u : '';
const pad = n => String(n).padStart(2, '0');
const when = iso => { const d = new Date(iso); return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())} น.`; };
const stamp = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
const setHash = h => { try { if (location.hash !== h) history.replaceState(null, '', h); } catch (e) {} };
const statHtml = c => [[c.sec + '/' + c.all, t('stSec')], [c.def, t('stDef')], [c.noFix, t('stNoFix'), 'w']].map(([b, s, k]) => `<div class="stat ${k || ''}"><b>${b}</b><span>${s}</span></div>`).join('');

/* ================= แผนที่ Defect (ใช้ทั้ง Viewer และ Preview) ================= */
function mapHtml(top) {
  return `${top}
<div class="top">
<div class="lines" role="tablist" id="lineTabs">
  <button type="button" class="lbtn" role="tab" data-line="gi">GI (CGL)</button>
  <button type="button" class="lbtn" role="tab" data-line="pkcr">PK-CR</button>
</div>
<div class="lines lang" role="group" aria-label="ภาษา / 语言">
  <button type="button" class="lbtn" data-lang="th" lang="th">ไทย</button>
  <button type="button" class="lbtn" data-lang="zh" lang="zh-Hans">中文</button>
</div>
</div>
<header><div><h1 id="ttl"></h1><p class="sub" id="lsub"></p></div><div class="stats" id="stats"></div></header>
<div class="dwrap"><div class="diagram" id="diagram"><img id="dimg" alt=""></div></div>
<div class="legend"><span><i></i><span data-t="lgHas"></span></span><span><i class="n"></i><span data-t="lgNo"></span></span><span data-t="lgMob"></span></div>
<nav class="strip" id="strip"></nav>
<section id="panel" aria-live="polite"></section>
<p class="src" id="upd"></p>`;
}
function setLine(k) {
  line = k; const C = L[k]; S = C.S;
  $$('.lbtn[data-line]').forEach(b => b.setAttribute('aria-selected', b.dataset.line === k));
  $('#ttl').textContent = tx(C, 'title'); $('#lsub').textContent = tx(C, 'sub');
  $('#stats').innerHTML = statHtml(count(C));
  const img = $('#dimg'); img.src = DATA.img[C.img]; img.alt = tx(C, 'alt'); img.width = C.W; img.height = C.H;
  $$('.hs').forEach(e => e.remove());
  $('#diagram').insertAdjacentHTML('beforeend', S.map(s => s.box.map((b, i) => {
    const st = `left:${b[0] / C.W * 100}%;top:${(b[1] - C.Y0) / C.H * 100}%;width:${b[2] / C.W * 100}%;height:${b[3] / C.H * 100}%`;
    const badge = has(s) && i === 0 ? `<span class="cnt">${s.defects.length}</span>` : '';
    return `<button type="button" class="hs ${has(s) ? 'has' : 'no'}${s.z ? ' z' : ''}" data-id="${s.id}" style="${st}" aria-label="${esc(s.no + '. ' + s.name)}" ${i ? 'tabindex="-1"' : ''} title="${esc(s.no + '. ' + s.name + ' · ' + tx(s, 'th') + (has(s) ? ' · ' + s.defects.length + ' Defect' : ' · ' + t('noData')))}">${badge}</button>`;
  }).join('')).join(''));
  $('#strip').innerHTML = S.map(s => `<button type="button" class="chip ${has(s) ? 'has' : 'no'}" data-id="${s.id}" ${has(s) ? `data-n="${s.defects.length}"` : ''}>${s.no}. ${esc(s.name)}</button>`).join('');
  const u = L === DATA.L && DATA.updated[k];
  $('#upd').textContent = u ? `${t('updated')}: ${u.file} · ${when(u.at)}` : '';
}
/* เดือนที่พบ (m) และสถานะ (st) */
const STC = { 'in process / on plan': ['ip', '进行中 / 按计划'], 'complete': ['ok', '已完成'], 'hold, postpone': ['hold', '暂停 / 延期'], 'cancel': ['cx', '取消'] };
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const month = m => { const x = /^([a-z]{3})[a-z]*\W*(\d{2,4})$/i.exec(String(m).trim()); const i = x ? MON.indexOf(x[1].toLowerCase()) : -1;
  return zh() && i >= 0 ? `${x[2].length === 2 ? '20' + x[2] : x[2]}年${i + 1}月` : m; };
const meta = d => { const sc = d.st ? STC[d.st.trim().toLowerCase()] : null;
  const st = d.st ? `<span class="pill ${sc ? sc[0] : ''}"><i></i>${t('status')}: <b>${esc(zh() && sc ? sc[1] : d.st)}</b></span>` : `<span class="pill na">${t('status')}: ${t('notSet')}</span>`;
  const mo = d.m ? `<span class="pill mo">${t('found')}: <b>${esc(month(d.m))}</b></span>` : `<span class="pill na">${t('found')}: ${t('notSet')}</span>`;
  return `<div class="meta">${mo}${st}</div>`; };
const list = (items, a = '') => `<ul${a}>${items.map(x => `<li>${esc(x)}</li>`).join('')}</ul>`;

function show(id, scroll) {
  const s = S.find(x => x.id === id); if (!s) return;
  cur = s;
  $$('[data-id]').forEach(e => e.classList.toggle('on', e.dataset.id === id));
  const chip = $(`.chip[data-id="${id}"]`); chip && chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  const si = S.indexOf(s); let body;
  if (has(s)) {
    const thOnly = zh() && !s.defects.some(d => d.t_zh || (d.c_zh || []).length);
    body = `<div class="k">${t('owners')}</div><div class="owners">${(s.owners || []).map(o => `<div class="own"><span class="av">${esc(o.i || o.n.slice(0, 1))}</span><div>${esc(tx(o, 'n'))}<small>${esc(tx(o, 'r') || '')}</small></div></div>`).join('')}</div>
    ${thOnly ? `<p class="note">${t('thOnly')}</p>` : ''}
    <div class="defs"${thOnly ? ' lang="th"' : ''}>${s.defects.map((d, i) => { const c = tl(d, 'c'), f = tl(d, 'f'); return `<article class="d"><h3><em>${i + 1}</em><span${mt(d, 't')}>${esc(tx(d, 't'))}</span></h3>${d.d ? `<p class="det">${esc(tx(d, 'd'))}${zh() && d.n ? ` · <span${mt(d, 'n')}>${esc(tl(d, 'n').join(' · '))}</span>` : ''}</p>` : ''}${meta(d)}
      <div><div class="k">${t('cause')}</div>${c.length ? list(c, mt(d, 'c')) : `<div class="none">${t('noCause')}</div>`}</div>
      <div><div class="k f">${t('fix')}</div>${f.length ? list(f, mt(d, 'f')) : `<div class="none">${t('noFix')}</div>`}</div>
      ${(d.photos || []).length ? `<div><div class="k">${t('photos')}</div><div class="pics">${d.photos.map((p, n) => `<button type="button" class="pic" data-pic="${i}-${n}"><img src="${esc(p)}" alt="${esc(t('photoOf') + tx(d, 't'))}"></button>`).join('')}</div></div>` : ''}</article>`; }).join('')}</div>
    <div class="src"><span>${t('src')}: ${esc(s.source.file)}</span><button class="btn" type="button" id="srcBtn">${t('srcBtn')}</button></div>`;
  } else body = `<div class="empty"><b>${t('emptyT')}</b>${t('emptyB')}</div>`;
  $('#panel').innerHTML = `<div class="ph"><div><span class="tag">Section ${s.no} · ${esc(tx(s, 'zone'))}</span><h2>${esc(s.name)}</h2><p class="sub">${esc(zh() ? (s.zh || s.th) : s.th)}${has(s) ? ` · ${s.defects.length} Defect` : ''}</p></div>
    <div class="nav"><button class="btn" type="button" id="prv" ${si <= 0 ? 'disabled' : ''}>${t('prev')}</button><button class="btn p" type="button" id="nxt" ${si >= S.length - 1 ? 'disabled' : ''}>${t('next')}</button></div></div>${body}`;
  const sb = $('#srcBtn'); sb && sb.addEventListener('click', () => openTables(s));
  $('#prv').addEventListener('click', () => step(-1)); $('#nxt').addEventListener('click', () => step(1));
  if (scroll) $('#panel').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  if (L === DATA.L && !admin) setHash('#' + line + '-' + id);
}
function step(k) { const i = S.indexOf(cur) + k; if (i >= 0 && i < S.length) show(S[i].id, false); }
function openDlg(title, html) { $('#dlgT').textContent = title; $('#dlgB').innerHTML = html; $('#dlgX').textContent = t('close'); if (!$('#dlg').open) $('#dlg').showModal(); }
function openTables(s) {
  openDlg(s.source.file, s.source.tables.map(n => { const r = L[line].tables[n];
    return `<h3>${esc(n)}</h3><table><thead><tr>${r[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.slice(1).map(x => `<tr>${x.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; }).join(''));
}
function setLang(k) {
  lang = T[k] ? k : 'th'; document.documentElement.lang = zh() ? 'zh-Hans' : 'th';
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
  $$('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); });
  $('#lineTabs').setAttribute('aria-label', t('lineTabs')); $('#strip').setAttribute('aria-label', t('strip'));
}
const firstId = () => (S.find(has) || S[0]).id;
function openMap(data, top, k, id) {
  L = data; $('main').innerHTML = mapHtml(top); $('main').className = '';
  setLang(lang); setLine(k); show(S.some(s => s.id === id) ? id : firstId(), false);
}

/* แถบบนสุดของทุกหน้า */
const topBar = mode => `<div class="bar1"><nav class="nv" aria-label="หน้า"><a href="#home" data-t="home">${t('home')}</a>${[['Viewer', '#' + line], ['Admin', '#admin']].map(([n, h]) => `<a href="${h}"${n === mode ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav><span class="mode${mode === 'Admin' ? ' a"' : '" data-t="viewer"'}>${mode === 'Admin' ? 'Admin' : t('viewer')}</span></div>`;

/* ================= หน้าจอ 1: Landing ================= */
function landing() {
  L = DATA.L; lang = 'th'; document.documentElement.lang = 'th';
  const g = count(L.gi), p = count(L.pkcr);
  $('main').className = 'land';
  $('main').innerHTML = `<h1>Line Defect Map</h1>
  <p class="sub">ปัญหา Defect การวิเคราะห์สาเหตุ และแนวทางแก้ไข ของสาย GI และ PK-CR</p>
  <div class="dwrap"><img src="${DATA.img[L.gi.img]}" alt="${esc(L.gi.alt)}"></div>
  <nav class="pick" aria-label="เลือกโหมด">
    <a class="v" href="#gi"><b>Viewer</b><p>ดู Defect สาเหตุ และมาตรการแก้ไขของแต่ละ Section ดูได้อย่างเดียว แก้ไขไม่ได้</p><span class="go">เข้าดูข้อมูล: GI ${g.def} รายการ, PK-CR ${p.def} รายการ →</span></a>
    <a href="#admin"><b>Admin</b><p>รันไฟล์ Excel ใหม่จาก Google Drive ตรวจ Preview แล้ว Approve เป็นข้อมูลปัจจุบัน ต้องเข้าสู่ระบบก่อน</p><span class="go">เข้าโหมด Admin →</span></a>
  </nav>`;
}


/* ================= เส้นทางหน้าจอ ================= */
function route() {
  const h = location.hash.slice(1), m = h.match(/^(gi|pkcr)(?:-(.*))?$/);
  admin = false;
  if (h === 'admin') adminScreen();
  else if (m) { line = m[1]; openMap(DATA.L, topBar('Viewer'), m[1], m[2]); }
  else landing();
}
document.addEventListener('click', e => {
  const p = e.target.closest('.pic');
  if (p) { const [i, n] = p.dataset.pic.split('-').map(Number), d = cur.defects[i]; openDlg(`${i + 1}. ${tx(d, 't')}`, `<img src="${esc(d.photos[n])}" alt="${esc(t('photoOf') + tx(d, 't'))}">`); return; }
  const b = e.target.closest('.hs,.chip'); if (b) { show(b.dataset.id, b.classList.contains('hs')); return; }
  const l = e.target.closest('.lbtn'); if (!l) return;
  if (l.dataset.line && l.dataset.line !== line) { setLine(l.dataset.line); show(firstId(), false); }
  if (l.dataset.lang && l.dataset.lang !== lang) { const id = cur.id; setLang(l.dataset.lang); setLine(line); show(id, false); }
});
document.addEventListener('keydown', e => {
  if (!$('#panel') || $('#dlg').open || /INPUT|TEXTAREA/.test(e.target.tagName)) return;
  if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1);
});
$('#dlgX').addEventListener('click', () => $('#dlg').close());
$('#dlg').addEventListener('click', e => { if (e.target.id === 'dlg') $('#dlg').close(); });
window.addEventListener('hashchange', () => { if (DATA && !busy) { scrollTo(0, 0); route(); } });
document.addEventListener('DOMContentLoaded', () => fetch('data.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
  .then(d => { DATA = d; L = d.L; route(); })
  .catch(() => { $('main').innerHTML = '<div class="msg e" role="alert">โหลดข้อมูลไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วเปิดหน้านี้ใหม่ / 无法加载数据，请刷新页面。</div>'; }));
