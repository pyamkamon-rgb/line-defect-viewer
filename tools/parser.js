/* อ่านไฟล์ Excel ของ GI / PK-CR ในเบราว์เซอร์ (กติกาเดียวกับ scripts/excel_import.py และ pkcr_excel_import.py) */
const Parser = (() => {
  /* ชื่อชีท (GI) / โซน (PK-CR) -> Section บน Line Diagram */
  const GI_SHEETS = { 'Entry': 'por', 'Welder': 'welder', 'Cleaning section': 'cleaning', 'Annealing': 'furnace', 'Zinc pot': 'zinc',
    'Cooling tower': 'cooling', 'Tension': 'tl', 'Passivation': 'passivation', 'Coiler': 'reel' };
  const PK_SHEETS = ['Pickling (PK)', 'Cold Rolling (CRL)', 'Grinding (GD)'];
  const PK_EXTRA = { 'Cold Rolling (CRL)': 'เกณฑ์ความหนา CRL' };   /* แสดงต่อท้ายตารางต้นฉบับของ CRL */
  const PK_ZONES = { 'Uncoiler': 'por', 'Welding': 'welder', 'HCL': 'hcl', 'F1-F4': 'rolling', 'Control Room': 'rolling', 'Recoiler': 'reel', 'Grinding Machine': 'grinding' };
  const IGNORED = ['Status', 'สรุปภาพรวม', 'บันทึกการเพิ่มข้อมูล', 'เกณฑ์ความหนา CRL'];

  const CJK = /[\u3400-\u9fff\u3000-\u303f\uff01-\uff5e]/, THAI = /[\u0e00-\u0e7f]/, NUM = /^\s*(\d+)\s*\.(?!\d)\s*/;
  /* คำที่พิมพ์ผิดชัดเจนในต้นฉบับ */
  const FIXES = [['Stip', 'Strip'], ['Sensoir', 'Sensor'], ['จาก crain กระแทก', 'จาก Crane กระแทก'], ['Neucleation', 'Nucleation'],
    ['comosition', 'composition'], ['แจ้งซ้อม', 'แจ้งซ่อม'], ['สภาวะถายใน', 'สภาวะภายใน'], ['ความเข้มข้ม', 'ความเข้มข้น'],
    ['Bruch roll', 'Brush roll'], ['สัณนิษฐาน', 'สันนิษฐาน'], ['ที่ล่ะ', 'ทีละ'], ['คอยด์', 'คอยล์'], ['เนื่องเหล็ก', 'เนื่องจากเหล็ก'],
    ['纸条', '带钢'], ['40 oC', '40 °C'], ['-- >', '-->']];
  const GI_PEOPLE = [['knew', 'คุณนิว (K.NEW)', 'N'], ['knino', 'คุณนีโน่ (K.NINO)', 'NI'], ['kkrang', 'คุณแครง (K.KRANG)', 'K'], ['kkriang', 'คุณเกรียง (K.KRIANG)', 'K'],
    ['kprawin', 'คุณประวิน (K.PRAWIN)', 'P'], ['kpaisan', 'คุณไพศาล (K.PAISAN)', 'P'], ['kmay', 'คุณเมย์ เล็ก (K.MAY)', 'M'],
    ['mrlichenfeng', 'Mr. Li Chenfeng', 'L'], ['mrsunliyong', 'Mr. Sun Li Yong', 'S'], ['mrwaiyan', 'Mr. Waiyan', 'W']];
  const PK_PEOPLE = { zhujiaxin: ['Zhu Jiaxin', 'Z'], mrleibinbin: ['Mr. Lei Binbin', 'L'], mrlizhanzhan: ['Mr. Li Zhanzhan', 'Z'],
    'คุณณพล': ['คุณณพล', 'P'], 'นาย': ['คุณนาย', 'N'], mrjeamrjinprimesteel: ['Mr. Jea / Mr. Jin (Prime Steel)', 'J'], mrjiamrjinprimesteel: ['Mr. Jia / Mr. Jin (Prime Steel)', 'J'] };
  const NAME_ZH = { 'คุณณพล': 'คุณณพล (K.NAPHON)', 'คุณนาย': 'คุณนาย (K.NAI)' };
  const zhName = n => NAME_ZH[n] || n;

  const fix = s => {
    for (const [a, b] of FIXES) s = s.replaceAll(a, b);
    if (THAI.test(s)) s = s.replace(/([\u0e01-\u0e4e])(?=[A-Za-z0-9])/g, '$1 ').replace(/([A-Za-z0-9%])(?=[\u0e01-\u0e2e\u0e40-\u0e44])/g, '$1 ');
    return s.replace(/\s+,/g, ',').replace(/,(?=[A-Za-z])/g, ', ');
  };
  const join = (a, b) => !a ? b : CJK.test(a.slice(-1)) || CJK.test(b.slice(0, 1)) ? a + b : a + ' ' + b;
  const linesOf = v => String(v ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  /* ข้อความในช่อง -> [รายการไทย, รายการจีน] */
  function splitLang(text) {
    const th = [], zh = []; let last = null;
    for (const ln of linesOf(text)) {
      let parts = [ln]; const k = ln.indexOf(' / ');
      if (k >= 0) { const a = ln.slice(0, k), b = ln.slice(k + 3); if (CJK.test(b) && !CJK.test(a)) parts = [a, b]; }
      for (const p of parts) {
        const tgt = CJK.test(p) ? zh : THAI.test(p) ? th : last || th;
        const m = NUM.exec(p), body = m ? p.slice(m[0].length) : p;
        if ((m || !tgt.length) && body) tgt.push(body); else if (body) tgt[tgt.length - 1] = join(tgt[tgt.length - 1], body);
        last = tgt;
      }
    }
    const clean = xs => xs.filter(x => x.trim()).map(x => fix(x).replace(/\s+/g, ' ').trim());
    return [clean(th), clean(zh)];
  }

  /* ---------- ไฟล์ xlsx ---------- */
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (n, name) => [...n.getElementsByTagNameNS('*', name)];
  const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  function openBook(bytes) {
    const wb = XLSX.read(bytes, { type: 'array', bookFiles: true });
    const raw = p => { const f = wb.files[p]; return f && (f.content || f); };
    const text = p => { const c = raw(p); return c ? new TextDecoder().decode(new Uint8Array(c)) : ''; };
    const resolve = (base, target) => {
      if (target[0] === '/') return target.slice(1);
      const out = base.split('/').slice(0, -1);
      for (const x of target.split('/')) x === '..' ? out.pop() : x !== '.' && out.push(x);
      return out.join('/');
    };
    const rels = p => {
      const i = p.lastIndexOf('/'), t = text(p.slice(0, i) + '/_rels' + p.slice(i) + '.rels');
      return t ? Object.fromEntries(tags(xml(t), 'Relationship').map(r => [r.getAttribute('Id'), { type: r.getAttribute('Type') || '', path: resolve(p, r.getAttribute('Target') || '') }])) : {};
    };
    const wr = rels('xl/workbook.xml'), sheetPath = {};
    for (const s of tags(xml(text('xl/workbook.xml')), 'sheet')) sheetPath[s.getAttribute('name')] = (wr[s.getAttributeNS(REL, 'id')] || {}).path;
    /* รูปในชีท -> [{row, col, bytes}] (แถวเริ่มที่ 1) */
    function pics(name) {
      const out = [];
      for (const r of Object.values(rels(sheetPath[name] || 'xl/x'))) {
        if (!r.type.endsWith('/drawing')) continue;
        const dr = rels(r.path);
        for (const a of [...tags(xml(text(r.path)), 'twoCellAnchor'), ...tags(xml(text(r.path)), 'oneCellAnchor')]) {
          const from = tags(a, 'from')[0], blip = tags(a, 'blip')[0]; if (!from || !blip) continue;
          const hit = dr[blip.getAttributeNS(REL, 'embed')], c = hit && raw(hit.path);
          if (c) out.push({ row: +tags(from, 'row')[0].textContent + 1, col: +tags(from, 'col')[0].textContent + 1, bytes: new Uint8Array(c) });
        }
      }
      return out.sort((a, b) => a.row - b.row || a.col - b.col);
    }
    const cells = name => {
      const ws = wb.Sheets[name], rg = XLSX.utils.decode_range(ws['!ref'] || 'A1');
      return { maxRow: rg.e.r + 1, maxCol: rg.e.c + 1, get: (r, c) => { const x = ws[XLSX.utils.encode_cell({ r: r - 1, c: c - 1 })]; const v = x && (typeof x.v === 'string' ? x.v.replace(/\r\n?/g, '\n') : x.t === 'n' && x.w ? x.w : x.v); return v == null || v === '' ? null : v; } };
    };
    return { names: wb.SheetNames, pics, cells };
  }
  /* ตารางต้นฉบับ (แถวหัวตารางเป็นต้นไป) ตัดคอลัมน์/แถวที่ว่างทั้งหมด */
  function table(s) {
    let rows = [];
    for (let r = 2; r <= s.maxRow; r++) rows.push(Array.from({ length: s.maxCol }, (_, i) => String(s.get(r, i + 1) ?? '')));
    rows = rows.filter(r => r.some(Boolean));
    const keep = (rows[0] || []).map((_, i) => rows.slice(1).some(r => r[i]));
    return rows.map(r => r.filter((_, i) => keep[i]));
  }
  async function photo(bytes) {
    const bmp = await createImageBitmap(new Blob([bytes]));
    const k = Math.min(1, 900 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .85);
  }

  /* ---------- GI ---------- */
  function giOwners(v, col) {
    if (v == null) return [[], []];
    let raw = String(v).replace(/\s+/g, ' ').trim();
    const night = raw.includes('กลางคืน') || raw.includes('夜班');
    raw = raw.replace(/\((?:กลางคืน|เล็ก)[^)]*\)/g, '');
    let key = raw.toLowerCase().replace(/[^a-z]/g, ''); const found = [], warn = [];
    while (key) {
      const p = GI_PEOPLE.find(x => key.startsWith(x[0]));
      if (!p) { warn.push(raw.trim()); break; }
      found.push({ n: p[1], i: p[2], r: (night ? 'กะกลางคืน · ' : '') + 'ผู้รับผิดชอบ ' + col, r_zh: (night ? '夜班 · ' : '') + '负责人' + col }); key = key.slice(p[0].length);
    }
    if (!key && !found.length && raw.trim()) warn.push(raw.trim());
    /* ชื่อที่ยังไม่รู้จัก: แสดงตามที่เขียนในไฟล์ ไม่ตัดทิ้ง */
    if (warn.length) found.push({ n: warn[0], i: warn[0].slice(0, 1).toUpperCase(), r: (night ? 'กะกลางคืน · ' : '') + 'ผู้รับผิดชอบ ' + col, r_zh: (night ? '夜班 · ' : '') + '负责人' + col });
    return [found, warn];
  }
  async function gi(book, C, file, warnings) {
    C.tables = {};
    for (const [name, sid] of Object.entries(GI_SHEETS)) {
      const sec = C.S.find(s => s.id === sid);
      if (!book.names.includes(name)) { warnings.push(`ไม่พบชีท "${name}" ในไฟล์ จึงแสดง Section "${sec.name}" เป็นยังไม่มีข้อมูล`); delete sec.owners; delete sec.defects; delete sec.source; continue; }
      const s = book.cells(name), owners = [], defects = [], rowDef = {};
      for (let r = 3; r <= s.maxRow; r++) {
        for (const [col, c] of [[1, 3], [2, 4]]) {
          const [o, w] = giOwners(s.get(r, c), col);
          for (const x of o) if (!owners.some(y => y.n === x.n)) owners.push(x);
          for (const x of w) warnings.push(`ชีท "${name}": ไม่รู้จักชื่อผู้รับผิดชอบ "${x}" จึงแสดงตามที่เขียนในไฟล์`);
        }
        if (s.get(r, 5) != null) {
          const [th, zh] = splitLang(s.get(r, 5)), d = { t: th.join(' ') || zh.join(' '), c: [], f: [] };
          if (zh.length) d.t_zh = zh.join(' ');
          defects.push(d);
        }
        if (!defects.length) continue;
        const d = defects[defects.length - 1];
        for (const [k, c] of [['c', 6], ['f', 7]]) if (s.get(r, c) != null) {
          const [th, zh] = splitLang(s.get(r, c));
          const have = [...d[k]]; d[k].push(...th.filter(x => !have.includes(x)));
          if (zh.length) { const z = d[k + '_zh'] ||= [], hz = [...z]; z.push(...zh.filter(x => !hz.includes(x))); }
        }
        for (const [k, c] of [['m', 9], ['st', 10]]) {
          const h = String(s.get(2, c) ?? '').trim(), x = ['เดือนที่พบปัญหา', 'Status'].includes(h) ? String(s.get(r, c) ?? '').trim() : '';
          if (x && !d[k]) d[k] = x;
        }
        rowDef[r] = d;
      }
      for (const p of book.pics(name)) if (rowDef[p.row]) (rowDef[p.row].photos ||= []).push(await photo(p.bytes));
      C.tables[name] = table(s);
      Object.assign(sec, { owners, defects, source: { file: `${file} · ${name}`, tables: [name] } });
    }
    for (const n of book.names) if (!GI_SHEETS[n] && !IGNORED.includes(n)) warnings.push(`ข้ามชีท "${n}" เพราะยังไม่ได้จับคู่กับ Section บน Line Diagram`);
  }

  /* ---------- PK-CR ---------- */
  function pkPeople(v) {
    const merged = [];
    for (const l of linesOf(v)) l[0] === '(' && merged.length ? merged[merged.length - 1] += ' ' + l : merged.push(l);
    const warn = [];
    return [merged.map(n => { const p = PK_PEOPLE[n.toLowerCase().replace(/[^a-z\u0e00-\u0e7f]/g, '')]; if (!p) warn.push(n); return p || [n, n.slice(0, 1).toUpperCase()]; }), warn];
  }
  function pkZone(v) {
    const l = linesOf(v), k = (l[0] || '').indexOf(' / ');
    return [k < 0 ? l[0] || '' : l[0].slice(0, k).trim(), k < 0 ? '' : l[0].slice(k + 3).trim(), (l[1] || '').replace(/^[()]+|[()]+$/g, '')];
  }
  async function pkcr(book, C, file, warnings) {
    const miss = PK_SHEETS.filter(n => !book.names.includes(n));
    if (miss.length) throw new Error(`ไม่พบชีท ${miss.map(x => `"${x}"`).join(', ')} ในไฟล์ PK-CR`);
    const got = {}, bad = new Set(); C.tables = {};
    for (const name of PK_SHEETS) {
      const s = book.cells(name), pics = book.pics(name); let z = ['', '', ''];
      for (let r = 3; r <= s.maxRow; r++) {
        const v = i => s.get(r, i + 1);
        if (v(3)) z = pkZone(v(3));
        if (!v(6)) continue;
        const sid = PK_ZONES[z[0]]; if (!sid) { bad.add(z[0] || '(ว่าง)'); continue; }
        const [o1, w1] = pkPeople(v(4)), [o2, w2] = pkPeople(v(5));
        for (const x of [...w1, ...w2]) warnings.push(`ชีท "${name}": ไม่รู้จักชื่อผู้รับผิดชอบ "${x}" จึงแสดงตามที่เขียนในไฟล์`);
        const [tt, tz] = splitLang(v(6)), [c, c_zh] = splitLang(v(7)), [f, f_zh] = splitLang(v(8));
        const notes = linesOf(v(9)), all = [...o1, ...o2].map(x => x[0]);
        const d = { t: tt.join(' ') || tz.join(' '), t_zh: tz.join(' '), c, c_zh, f, f_zh,
          d: [`พื้นที่ ${z[0]}` + (z[2] ? ` (${z[2]})` : ''), `ผู้รับผิดชอบ: ${all.join(', ')}`, ...notes.filter(l => !CJK.test(l))].join(' · '),
          d_zh: [`${z[1] || z[0]} 区域`, '负责人:' + all.map(zhName).join(', '), ...notes.filter(l => CJK.test(l))].join(' · ') };
        if (notes.some(l => THAI.test(l)) && !notes.some(l => CJK.test(l))) d.n = notes; /* หมายเหตุที่มีแต่ภาษาไทย รอคำแปล */
        for (const [k, i] of [['m', 10], ['st', 11]]) if (v(i) != null) d[k] = String(v(i)).trim();
        for (const p of pics) if (p.row === r) (d.photos ||= []).push(await photo(p.bytes));
        (got[sid] ||= []).push({ d, o: [o1, o2], z: z[0], name });
      }
      C.tables[name] = table(s);
      if (PK_EXTRA[name] && book.names.includes(PK_EXTRA[name])) C.tables[PK_EXTRA[name]] = table(book.cells(PK_EXTRA[name]));
    }
    if (bad.size) throw new Error(`โซน ${[...bad].map(x => `"${x}"`).join(', ')} ยังไม่ได้จับคู่กับ Section บน Line Diagram จึงรันไม่ได้`);
    for (const sec of C.S) {
      const ds = got[sec.id];
      if (!ds) { delete sec.owners; delete sec.defects; delete sec.source; continue; }
      const P = new Map();
      ds.forEach((x, i) => x.o.forEach((grp, g) => grp.forEach(([n, ini]) => {
        if (!P.has(n)) P.set(n, { n, i: ini, ranks: new Set(), zones: new Set(), nos: new Set() });
        const p = P.get(n); p.ranks.add(g + 1); p.zones.add(x.z); p.nos.add(i + 1);
      })));
      sec.owners = [...P.values()].sort((a, b) => Math.min(...a.ranks) - Math.min(...b.ranks)).map(p => {
        const rk = [...p.ranks].sort().join(' / '), zs = [...p.zones].join(' / '), nos = [...p.nos].join(', '), part = p.nos.size < ds.length;
        return { n: p.n, i: p.i, ...(zhName(p.n) !== p.n ? { n_zh: zhName(p.n) } : {}), r: `ผู้รับผิดชอบ ${rk} · ${zs}${part ? ` · ปัญหาที่ ${nos}` : ''}`, r_zh: `负责人${rk} · ${zs}${part ? ` · 问题 ${nos}` : ''}` };
      });
      sec.defects = ds.map(x => x.d);
      const names = [...new Set(ds.map(x => x.name))];
      sec.source = { file: `${file} · ${names.join(', ')}`, tables: names.flatMap(n => [n, PK_EXTRA[n]].filter(t => t && C.tables[t])) };
    }
    for (const n of book.names) if (!PK_SHEETS.includes(n) && !IGNORED.includes(n)) warnings.push(`ข้ามชีท "${n}" เพราะไม่อยู่ในรูปแบบไฟล์ PK-CR`);
  }

  /* อ่านไฟล์หนึ่งไฟล์: ตรวจว่าเป็นสายไหนจากชื่อชีท แล้วคืนข้อมูลสายนั้นชุดใหม่ (ไม่แตะของเดิม) */
  async function run(bytes, file, L) {
    let book; try { book = openBook(bytes); } catch (e) { throw new Error('เปิดไฟล์ Excel ไม่ได้ ไฟล์อาจเสียหรือไม่ใช่ .xlsx'); }
    const nPk = PK_SHEETS.filter(n => book.names.includes(n)).length, nGi = Object.keys(GI_SHEETS).filter(n => book.names.includes(n)).length;
    if (!nPk && !nGi) throw new Error('ชื่อชีทไม่ตรงกับไฟล์ Defect ของ GI หรือ PK-CR');
    const line = nPk > 0 ? 'pkcr' : 'gi', C = structuredClone(L[line]), warnings = [];
    await (line === 'gi' ? gi : pkcr)(book, C, file, warnings);
    if (!C.S.some(s => (s.defects || []).length)) throw new Error('อ่านไฟล์ได้แต่ไม่พบ Defect เลย กรุณาตรวจคอลัมน์ Top Defect');
    return { line, C, warnings: [...new Set(warnings)] };
  }
  /* เติมคำแปลจีนให้ช่องที่ไฟล์มีแต่ภาษาไทย (ไม่แตะภาษาจีนที่มาจาก Excel) dict = { ข้อความไทย: คำแปล }
     d.tr = ช่องที่เป็นคำแปลอัตโนมัติ หน้าภาษาจีนแสดงเป็นสีแดง คืนข้อความที่ยังไม่มีคำแปล */
  function fill(C, dict) {
    const miss = new Set();
    for (const s of C.S) for (const d of s.defects || []) for (const k of ['t', 'c', 'f', 'n']) {
      const v = [].concat(d[k] || []), z = d[k + '_zh'];
      if ((z && z.length) || !v.some(x => THAI.test(x))) continue;
      const need = v.filter(x => THAI.test(x) && !Object.hasOwn(dict, x));
      if (need.length) { need.forEach(x => miss.add(x)); continue; }
      const out = v.map(x => THAI.test(x) ? dict[x] : x);
      d[k + '_zh'] = Array.isArray(d[k]) ? out : out[0]; (d.tr ||= []).push(k);
    }
    return [...miss];
  }
  return { run, fill };
})();
