// Field catalog + offline rule-based mapping (docx outline and PDF text)
(function (root) {
  // ---------- field catalog ----------
  // sens: never sent to Claude in AI mode; digits: one-char-per-box candidate
  const FIELDS = [
    { g: "基本資料", items: [
      { k: "name", l: "姓名" }, { k: "salutation", l: "稱謂", type: "select", opts: ["先生", "女士"], def: "先生" }, { k: "name_en", l: "英文姓名" },
      { k: "id_no", l: "身分證字號", sens: 1, mono: 1, digits: 1 }, { k: "birth", l: "出生日期", sens: 1, type: "date" },
      { k: "nationality", l: "國籍", def: "中華民國" }, { k: "identity", l: "身分別", def: "校外專家學者" }] },
    { g: "服務單位", items: [{ k: "org", l: "服務單位", ph: "例：國立清華大學科技藝術研究所" }, { k: "title", l: "職稱", ph: "例：助理教授" }] },
    { g: "聯絡方式", items: [
      { k: "mobile", l: "手機", sens: 1, mono: 1 }, { k: "phone", l: "市話", sens: 1, mono: 1, ph: "例：03-5715131" }, { k: "email", l: "Email", ph: "例：name@gapp.nthu.edu.tw" }] },
    { g: "地址", items: [
      { k: "zip", l: "戶籍郵遞區號", sens: 1, mono: 1, digits: 1, ph: "例：300" }, { k: "address", l: "戶籍地址", sens: 1, ph: "請寫到里、鄰，例：新竹市東區○○里○鄰光復路二段101號" },
      { k: "mail_zip", l: "通訊郵遞區號", sens: 1, mono: 1, digits: 1, ph: "空白則同戶籍" }, { k: "mail_address", l: "通訊地址", sens: 1, ph: "空白則同戶籍" }] },
    { g: "匯款帳戶", items: [
      { k: "bank_name", l: "銀行名稱", sens: 1, ph: "例：中華郵政" }, { k: "bank_code", l: "銀行代碼", sens: 1, mono: 1, digits: 1, ph: "3 碼，例：700" },
      { k: "bank_branch", l: "分行名稱", sens: 1, ph: "例：新竹光復路郵局" }, { k: "branch_code", l: "分行代碼", sens: 1, mono: 1, digits: 1, ph: "4 碼" },
      { k: "account", l: "帳號", sens: 1, mono: 1, digits: 1, ph: "含檢查碼，可含 -" }, { k: "account_name", l: "戶名", sens: 1 }] },
  ];
  const ALL = FIELDS.flatMap(g => g.items);
  const LABEL = Object.fromEntries(ALL.map(f => [f.k, f.l]));
  Object.assign(LABEL, { phone_any: "電話", event_title: "講題／活動", event_org: "邀請單位", event_hours: "時數", event_place: "地點", event_time: "時間",
    amount: "金額", amount_fmt: "金額", amount_cn: "國字金額", event_date: "活動日期", today_full: "填表日期", zip_address: "戶籍地址", mail_zip_address: "通訊地址",
    org_title: "現職", birth_roc: "出生日期", birth_ad: "出生日期（西元）", bank_full: "銀行及分行" });

  // ---------- label dictionary (first match wins; tested on the label with spaces, hints and English removed) ----------
  const RULES = [
    ["name_en", /英文姓名|英文名/],
    ["id_no", /身[分份]證(統一)?(字號|號碼|編號)?|國民身[分份]|身[分份]字號|統一編號/],
    ["account_name", /^(存款)?戶名|帳戶名稱/],
    ["branch_code", /分行代[碼號]|分支機構代[碼號]|分局代[碼號]/],
    ["bank_code", /銀行代[碼號]|金融機構代[碼號]|總行代[碼號]/],
    ["code_generic", /^代[碼號]$/],
    ["account", /帳號|帳戶號碼|存簿號碼/],
    ["bank_branch", /^分行(名稱|別)?$|分支機構(名稱)?$/],
    ["bank_name", /銀行(名稱|別)?|金融機構(名稱)?|匯入銀行|受款銀行|^郵局$/],
    ["mail_zip_address", /通訊(地址|處|住址)|聯絡(地址|住址)|郵寄地址|現居(地址|住址)|居住地址|寄送地址/],
    ["zip_address", /戶籍(地址|地|住址)?|^(地址|住址)$/],
    ["mobile", /手機|行動電話/],
    ["phone_any", /電話/],
    ["email", /電子(郵件|信箱)|^信箱$/],
    ["birth", /出生|生日/],
    ["org_title", /專家現職|^現職$/],
    ["org", /服務(單位|機關|機構)|任職(單位|機關)|現職單位|工作單位/],
    ["title", /職稱|職務|職級/],
    ["nationality", /^國籍$/],
    ["event_title", /講題|(講座|演講|活動)(名稱|主題|題目)/],
    ["event_date", /(講座|演講|活動|授課)日期/],
    ["event_time", /(講座|演講|活動|授課)時間/],
    ["event_place", /(講座|演講|活動|授課)地點|^地點$/],
    ["event_hours", /時數/],
    ["amount_cn", /(國字|大寫)(金額)?/],
    ["amount_fmt", /^(請領|領款|應領|支領)(金額)?$|^金額$|^(鐘點費|講座費|演講費|出席費|稿費)$/],
    ["name", /^(受款人|領款人|講者|講師|具領人|申請人|主講人|專家)?姓名$|^受款人$|^領款人$/],
  ];
  const SKIP = /簽|章|蓋|捺|承辦|主管|會計|出納|核[定章銷對]|審[核查]|驗收|用印|傳票|實[領付]|扣繳|補充保費|二代健保|稅|淨額|備註|說明|附件|黏貼|影本|護照英文|統一證號|外籍|外僑|大陸|員工編號|學號|所得格式|代墊|召集人|計畫|課程|經手|經辦|製表|主持人|費用?別|付款方式|用途|身分別|身份別/;
  const DIGIT_KEYS = new Set(["id_no", "account", "bank_code", "branch_code", "zip", "mail_zip"]);

  const strip = s => String(s || "").replace(/[\s　]/g, "");
  const dropHints = s => String(s || "").replace(/[（(][^）)]*[）)]/g, "").replace(/【[^】]*】/g, "").replace(/[※＊*★].*$/, "");
  // "領  款  人 Received By" → 領款人 ; "1. 演講日期" → 演講日期
  const clean = s => strip(dropHints(s)).replace(/[A-Za-z0-9.\/\\\-_&'#,]+/g, "").replace(/^[、．.]+/, "").replace(/[:：]$/, "");
  function keyOf(raw) {
    const plain = strip(dropHints(raw));
    if (/^[^A-Za-z]{0,6}e-?mail/i.test(plain) && plain.length < 24 && !SKIP.test(plain)) return "email";
    const t = clean(raw);
    if (!t || t.length > 14 || SKIP.test(t)) return null;
    for (const [k, re] of RULES) if (re.test(t)) {
      if (k === "birth") return /西元/.test(t) ? "birth_ad" : "birth_roc";
      return k;
    }
    return null;
  }
  // label text before a colon may run back to the previous colon; try it whole, then shorter tails split at wide gaps
  function labelKey(seg) {
    const tries = [seg];
    const gaps = [...seg.matchAll(/[\s　_＿]{2,}|[□■○●]/g)].map(m => m.index + m[0].length);
    gaps.forEach(g => tries.push(seg.slice(g)));
    for (const t of tries) { const k = keyOf(t); if (k) return { k, raw: t }; }
    return null;
  }
  // find "標籤：____" fills in one line of text. Returns [{k, index, find, value}]
  function labelsIn(text) {
    const out = []; let prev = 0;
    const re = /[：:]/g; let m;
    while ((m = re.exec(text))) {
      const seg = text.slice(prev, m.index); prev = m.index + 1;
      const hit = labelKey(seg); if (!hit) continue;
      const after = text.slice(m.index + 1);
      const bm = after.match(/^(NT\$)?((?:[\s　_＿□]|（[\s　]*）|\([\s　]*\))*)/);
      const blanks = bm[2] || ""; const rest = after.slice(bm[0].length);
      const blankLen = strip(blanks.replace(/[_＿□（）()]/g, " ")).length === 0 ? blanks.length : 0;
      if (!(rest.trim() === "" || blankLen >= 2 || /^[（(]/.test(rest))) continue;
      // include the label itself in the text to replace, so identical blank runs elsewhere can't be confused
      const start = m.index - hit.raw.replace(/^(?:[\s　_＿□■○●]|（[^）]*）|\([^)]*\))+/, "").length;
      out.push({ k: hit.k, index: m.index, start, label: text.slice(start, m.index), find: text.slice(start, m.index + 1 + bm[0].length), prefix: "：" + (bm[1] ? "NT$ " : ""), rest });
    }
    return out;
  }
  const BLANKISH = /^[\s　_＿□\.．…\-－]*$/;
  const HINT_ONLY = s => { const t = strip(s); return !!t && BLANKISH.test(dropHints(s)) && /[（(]/.test(t); };
  const ADDR_TEMPLATE = /縣[\s　]*\/[\s　]*市|鄉[\s　]*\/[\s　]*鎮/;

  // template string for a key
  const TPL = { org_title: "{org} {title}" };
  const tplFor = k => TPL[k] || `{${k}}`;

  // ---------- docx ----------
  // analysis: result of DocxFill.analyze; textOf(id) gives text of a cell/paragraph; parasOf(id) its paragraphs
  function mapDocx(analysis, textOf, parasOf, opts) {
    opts = opts || {};
    const ops = []; const used = new Set();
    const add = op => { const ts = op.targets || [op.target]; if (op.op !== "replace" && ts.some(t => used.has(t))) return; if (op.op !== "replace") ts.forEach(t => used.add(t)); ops.push(op); };
    const occ = (paras, pi, find, idx) => { let n = 0; for (let i = 0; i < pi; i++) n += count(paras[i], find); return n + count(paras[pi].slice(0, idx + find.length), find); };
    const count = (t, f) => { let n = 0, i = -1; while ((i = t.indexOf(f, i + 1)) !== -1) n++; return n; };

    function inline(id) {
      const paras = parasOf(id); let found = false;
      paras.forEach((text, pi) => {
        for (const h of labelsIn(text)) {
          add({ op: "replace", target: id, find: h.find, pre: `${h.label}${h.prefix}`, value: tplFor(h.k), post: h.rest && !/^[\s　]/.test(h.rest) ? " " : "", label: LABEL[h.k] || h.k, key: h.k, occurrence: occ(paras, pi, h.find, h.start) });
          found = true;
          if (h.k === "name" && /^[\s　]*先生/.test(h.rest)) {
            const at = text.indexOf("先生", h.index);
            add({ op: "replace", target: id, find: "先生", value: "{salutation}", label: "稱謂", key: "salutation", occurrence: occ(paras, pi, "先生", at) });
          }
        }
      });
      return found;
    }
    function dateFill(id, text) {
      if (opts.dateDone) return false;
      const paras = parasOf(id);
      for (let pi = 0; pi < paras.length; pi++) {
        const p = paras[pi];
        if (/出生|生日/.test(p)) continue;
        const full = p.match(/[_＿]*年[\s　_＿]+月[\s　_＿]+日/);
        if (!full || !(/[\s　_＿]{2,}/.test(full[0]) || /中華民國|民國/.test(p))) continue;
        add({ op: "replace", target: id, find: full[0], pre: " ", value: "{today_y} 年 {today_m} 月 {today_d} 日", label: "填表日期", key: "today_full", occurrence: occ(paras, pi, full[0], full.index) });
        opts.dateDone = true; return true;
      }
      return false;
    }

    function walk(blocks) {
      for (const b of blocks) {
        if (b.type === "p") { const t = textOf(b.id); if (t.trim()) { inline(b.id); dateFill(b.id, t); } continue; }
        const rows = b.rows;
        // grid column where each cell starts, so the cell "below" a header can be found
        const starts = rows.map(r => { let c = 0; return r.map(x => { const s0 = c; c += x.span || 1; return s0; }); });
        const below = (ri, ci) => { const r = rows[ri + 1]; if (!r) return null; const j = starts[ri + 1].indexOf(starts[ri][ci]); return j >= 0 ? r[j] : null; };
        const headerAbove = (ri, ci) => { for (let r = ri - 1; r >= 0; r--) { const j = starts[r].indexOf(starts[ri][ci]); if (j >= 0) { const k = keyOf(textOf(rows[r][j].id)); if (k) return k; } } return null; };
        rows.forEach((row, ri) => {
          row.forEach((c, ci) => {
            if (c.inner && c.inner.length) walk(c.inner);
            if (c.vmCont) return;
            const t = textOf(c.id);
            let k = keyOf(t);
            const next = row[ci + 1];
            if (k === "code_generic") {
              // 代號 under a 分行 column is the branch code, otherwise the bank code; written beside the word
              k = headerAbove(ri, ci) === "bank_branch" ? "branch_code" : "bank_code";
              const raw = t.replace(/[\s　]+$/, ""); const w = raw.trim();
              add({ op: "replace", target: c.id, find: w, pre: `${w}　`, value: tplFor(k), label: LABEL[k], key: k });
              return;
            }
            if (k) {
              const isDigits = DIGIT_KEYS.has(k);
              const rightCells = []; for (let j = ci + 1; j < row.length && BLANKISH.test(textOf(row[j].id)) && !row[j].vmCont; j++) rightCells.push(row[j].id);
              if (isDigits && rightCells.length >= 3) { add({ op: "spread", targets: rightCells, value: tplFor(k), label: LABEL[k], key: k, align: "left" }); return; }
              if (rightCells.length) { add({ op: "set", target: rightCells[0], value: tplFor(k), label: LABEL[k], key: k }); return; }
              if (next && ADDR_TEMPLATE.test(textOf(next.id))) { add({ op: "set", target: next.id, value: tplFor(k), label: LABEL[k], key: k }); return; }
              if (next && HINT_ONLY(textOf(next.id))) {
                const nt = textOf(next.id).replace(/^[\s　]+/, ""); const find = nt.slice(0, Math.min(nt.length, 4));
                add({ op: "replace", target: next.id, find, value: tplFor(k), post: `　${find}`, label: LABEL[k], key: k }); return;
              }
              // header row: value goes in the cell directly below
              const bc = below(ri, ci);
              if (bc && !bc.vmCont && BLANKISH.test(textOf(bc.id)) && !labelsIn(t).length) { add({ op: "set", target: bc.id, value: tplFor(k), label: LABEL[k], key: k }); return; }
              if (!next) {
                const br = rows[ri + 1];
                if (br && br.every(x => BLANKISH.test(textOf(x.id)))) {
                  if (isDigits && br.length >= 3) add({ op: "spread", targets: br.map(x => x.id), value: tplFor(k), label: LABEL[k], key: k, align: "left" });
                  else add({ op: "set", target: br[0].id, value: tplFor(k), label: LABEL[k], key: k });
                  return;
                }
              }
            }
            // inline labels inside this cell (skip a label column whose twin sits to the right)
            if (next && strip(textOf(next.id)) === strip(t)) return;
            const did = inline(c.id); dateFill(c.id, t); void did;
          });
        });
      }
    }
    walk(analysis.blocks);
    if (ops.some(o => o.key === "bank_name") && !ops.some(o => o.key === "bank_branch"))
      ops.forEach(o => { if (o.key === "bank_name") { o.value = "{bank_full}"; o.label = "銀行及分行"; } });
    return { title: "", ops, left_blank: [], missing: [], mode: "rule" };
  }

  // ---------- PDF (text items: {id,page,str,x,y,w,h}) ----------
  function mapPdfText(items, opts) {
    opts = opts || {}; const vlines = opts.vlines || {};
    const places = []; let dateDone = false;
    const norm = t => strip(t);
    const hasTwinRight = it => items.some(o => o !== it && o.page === it.page && o.x > it.x + 20 && Math.abs(o.y - it.y) < 40 && norm(o.str) === norm(it.str));
    const sameRow = (it, o) => o.page === it.page && Math.abs(o.y - it.y) < Math.max(4, it.h * 0.6);
    for (const it of items) {
      const s = it.str;
      if (hasTwinRight(it)) continue;
      // inline "label：" possibly with more after
      let hit = false;
      for (const h of labelsIn(s)) {
        const rest = h.rest; const endIdx = h.index + h.find.length;
        let x = it.x + it.w * ((h.index + 1) / Math.max(s.length, 1)) + 3;
        if (!rest.trim()) x = it.x + it.w + 3;
        else if (/^[\s　]*[（(][\s　]*$/.test(rest)) {
          const close = items.filter(o => sameRow(it, o) && o.x > it.x && /^[\s　]*[）)]/.test(o.str)).sort((a, b) => a.x - b.x)[0];
          x = close ? close.x + close.w + 3 : it.x + it.w + 3;
        } else if (/NT\$/.test(h.prefix)) x = it.x + it.w * ((h.index + 1 + (rest ? s.indexOf("NT$", h.index) - h.index + 2 : 0)) / Math.max(s.length, 1)) + 4;
        else if (h.find.length > 3) x = it.x + it.w * ((h.index + 2) / Math.max(s.length, 1)) + 2;
        void endIdx;
        if (DIGIT_KEYS.has(h.k)) {
          const cells = cellsRight(it);
          if (cells.boxes.length >= 3) { pushPlace(h.k, it, cells.boxes[0] - 4, cells.boxes); hit = true; continue; }
          const bb = boxesBelow(it);
          if (bb) { pushPlace(h.k, { ...it, y: bb.y }, bb.boxes[0] - 4, bb.boxes); hit = true; continue; }
        }
        pushPlace(h.k, it, x);
        hit = true;
      }
      if (hit) continue;
      let k = keyOf(s); if (k === "code_generic") k = "bank_code";
      if (k && /[：:][\s　]*[^\s　_＿□（(]/.test(s)) k = null;   // "講題：○○" is already filled in
      if (k) {
        const cells = cellsRight(it);
        if (DIGIT_KEYS.has(k) && cells.boxes.length >= 3) pushPlace(k, it, cells.boxes[0] - 4, cells.boxes);
        else if (DIGIT_KEYS.has(k) && boxesBelow(it)) { const bb = boxesBelow(it); pushPlace(k, { ...it, y: bb.y }, bb.boxes[0] - 4, bb.boxes); }
        else {
          const gapToLine = cells.first != null ? cells.first - (it.x + it.w) : null;
          // a rule far away is the table's edge, not the next cell: write just after the label instead
          let x = gapToLine != null && gapToLine >= 2 && gapToLine <= 150 ? cells.first + 4 : it.x + it.w + 8;
          // skip over a hint or □□□ already printed at the start of that cell
          const block = items.filter(o => o !== it && sameRow(it, o) && o.x >= x - 6 && o.x < x + 60).sort((a, b) => a.x - b.x)[0];
          if (block && (/^[\s　□＿_]+$/.test(block.str) || /^[（(]/.test(block.str.trim()))) x = block.x + block.w + 6;
          // an English caption / colon / NT$ printed right after the label ("應領 Gross Paid ：NT$"): write after it
          const tailLbl = items.filter(o => o !== it && sameRow(it, o) && o.x >= it.x + it.w - 2 && o.x < it.x + it.w + 90).sort((a, b) => a.x - b.x)[0];
          if (tailLbl && /^[A-Za-z .\/()（）]*[：:]?[\s　]*(NT\$)?[\s　_＿]*$/.test(tailLbl.str) && /[A-Za-z：:$]/.test(tailLbl.str)) x = Math.max(x, tailLbl.x + tailLbl.w + 4);
          pushPlace(k, it, x);
        }
      }
      // date "年 月 日"
      if (!dateDone && /年[\s　]*月[\s　]*日/.test(s) && !/出生|生日/.test(s) && (/[\s　]{2,}/.test(s) || /中華民國/.test(s) || /^[\s　]*年[\s　]+月[\s　]+日[\s　]*$/.test(s))) {
        const L = s.length, cw = it.w / Math.max(L, 1);
        const yi = s.indexOf("年"), mi = s.indexOf("月", yi), di = s.indexOf("日", mi);
        const base = fit(it.h);
        // year sits left of 年; month/day are centred in the gap before 月/日 and shrunk to fit
        const slot = (from, to) => { const gap = (to - from - 1) * cw; const size = Math.max(6, Math.min(base, gap / 1.3)); return { x: r1(it.x + cw * (from + 1) + gap / 2 - size * 0.55), size: r1(size) }; };
        const yr = { x: r1(it.x + cw * yi - base * 1.9), size: base };
        const mo = slot(yi, mi), dy = slot(mi, di);
        [["{today_y}", yr], ["{today_m}", mo], ["{today_d}", dy]].forEach(([v, q]) => places.push({ page: it.page, x: q.x, y: it.y, size: q.size, value: v, label: "填表日期", key: "today_full" }));
        dateDone = true;
      }
    }
    // vertical rules to the right of a label, on the label's row
    function cellsRight(it) {
      const ys = it.y + it.h * 0.35, x0 = it.x + it.w - 1;
      const xs = linesAt(it.page, ys).filter(x => x > x0 && x < x0 + 640);
      return { first: xs.length ? xs[0] : null, boxes: boxRun(xs) };
    }
    function linesAt(page, y) { return [...new Set((vlines[page] || []).filter(l => l.x > 2 && l.y2 - l.y1 < 600 && l.y1 <= y && l.y2 >= y).map(l => Math.round(l.x * 2) / 2))].sort((a, b) => a - b); }
    function boxRun(xs) {
      const boxes = [];
      for (let i = 0; i + 1 < xs.length; i++) { const w = xs[i + 1] - xs[i]; if (w < 6) continue; if (w > 50) { if (boxes.length >= 3) break; boxes.length = 0; continue; } boxes.push(r1((xs[i] + xs[i + 1]) / 2)); }
      return boxes;
    }
    // a row of small boxes just under the label (e.g. 帳號 label row, digit boxes below)
    function boxesBelow(it) {
      for (let d = 6; d <= 44; d += 3) {
        const y = it.y - d; const b = boxRun(linesAt(it.page, y));
        if (b.length >= 3) {
          const ls = (vlines[it.page] || []).filter(l => l.y1 <= y && l.y2 >= y);
          const top = Math.min(...ls.map(l => l.y2)), bot = Math.max(...ls.map(l => l.y1));
          return { boxes: b, y: r1((top + bot) / 2 - it.h * 0.35) };
        }
      }
      return null;
    }
    function pushPlace(k, it, x, xs) {
      // one per key per row: a later (further right) match on the same row replaces the earlier one
      const same = places.findIndex(p => p.key === k && p.page === it.page && Math.abs(p.y - it.y) < 3);
      const pl = { page: it.page, x: r1(x), y: it.y, size: fit(it.h), value: tplFor(k), label: LABEL[k] || k, key: k };
      if (xs) pl.xs = xs;
      if (same >= 0) places[same] = pl; else places.push(pl);
    }
    // printed address template (縣/市 鄉/鎮 … 號 樓之) next to an address label → one value per blank
    for (const key of ["zip_address", "mail_zip_address"]) {
      const i = places.findIndex(p => p.key === key); if (i < 0) continue;
      const lab = items.find(it => it.page === places[i].page && Math.abs(it.y - places[i].y) < 1 && keyOf(it.str.replace(/[：:].*$/, "")) === key) || null;
      const parts = lab && addressTemplate(lab, key === "zip_address" ? "addr_" : "maddr_");
      if (parts) places.splice(i, 1, ...parts);
    }
    if (places.some(p => p.key === "bank_name") && !places.some(p => p.key === "bank_branch"))
      places.forEach(p => { if (p.key === "bank_name") { p.value = "{bank_full}"; p.label = "銀行及分行"; } });
    return { title: "", places, left_blank: [], missing: [], mode: "rule" };

    function addressTemplate(lab, prefix) {
      const runs = (opts.runs || []).filter(r => r.page === lab.page && r.y <= lab.y + 2 && r.y >= lab.y - 42 && r.x > lab.x + lab.w - 2);
      const chars = [];
      for (const r of runs) {
        const t = r.str.replace(/[\s　]/g, ""); if (!t || !/^[縣市鄉鎮區村里鄰路街段巷弄號樓之]+$/.test(t)) continue;
        const cw = r.w / Math.max(Array.from(r.str).length, 1);
        Array.from(r.str).forEach((ch, j) => { if (ch.trim()) chars.push({ ch, x: r1(r.x + cw * j), w: cw, y: r.y, h: r.h }); });
      }
      if (chars.length < 6) return null;
      // columns: chars stacked at (nearly) the same x across the two printed rows
      chars.sort((a, b) => a.x - b.x);
      const cols = [];
      for (const c of chars) { const col = cols.find(k => Math.abs(k.x - c.x) < c.w * 0.6); if (col) col.items.push(c); else cols.push({ x: c.x, items: [c] }); }
      cols.sort((a, b) => a.x - b.x);
      // room to the left of a printed unit on one row: back to the previous printed char on that row (or the label)
      const rowYs = [...new Set(chars.map(c => c.y))];
      const roomOn = (y, x) => { const prev = chars.filter(c => c.y === y && c.x + c.w <= x + 0.5).reduce((m, c) => Math.max(m, c.x + c.w), Math.abs(y - lab.y) < 1 ? lab.x + lab.w : lab.x + lab.w); return r1(x - 1.5 - prev - 1); };
      const out = []; let ci = 0;
      for (const [k, group] of Object.entries(UNIT_GROUP)) {
        let j = ci; while (j < cols.length && !cols[j].items.some(c => group.includes(c.ch))) j++;
        if (j >= cols.length) continue;
        const col = cols[j]; ci = j + 1;
        const unit = col.items.filter(c => group.includes(c.ch)); const x = Math.min(...unit.map(c => c.x));
        const h = col.items[0].h;
        const opts = rowYs.filter(y => col.items.some(c => c.y === y)).map(y => ({ y, maxW: Math.max(6, roomOn(y, x)) }));
        const best = opts.reduce((m, o) => o.maxW > m.maxW ? o : m, opts[0]);
        const pl = { page: lab.page, x: r1(x - 1.5), align: "right", y: best.y, maxW: best.maxW, size: fit(h), rowH: h, value: `{${prefix}${k}}`, label: "地址・" + ADDR_LABEL[k], key: prefix + k };
        // stacked units (市/縣, 路/街): write between the two rows when it fits, else on the roomier row
        if (opts.length > 1) { const mid = { y: r1((opts[0].y + opts[1].y) / 2), maxW: Math.min(...opts.map(o => o.maxW)) }; pl.alt = { y: best.y, maxW: best.maxW }; pl.y = mid.y; pl.maxW = mid.maxW; }
        out.push(pl);
      }
      const zhi = chars.find(c => c.ch === "之");
      if (zhi) out.push({ page: lab.page, x: r1(zhi.x + zhi.w + 1), y: zhi.y, size: fit(zhi.h), value: `{${prefix}tail}`, label: "地址・樓之", key: prefix + "tail" });
      return out.length >= 4 ? out : null;
    }
  }
  const r1 = v => Math.round(v * 10) / 10;
  // ---------- Taiwan address → parts (for forms printed with a 縣/市 鄉/鎮 … 號 樓 template) ----------
  const ADDR_PARTS = [
    ["county", "[縣市]", 4], ["district", "[鄉鎮市區]", 4], ["village", "[村里]", 4], ["lin", "鄰", 4], ["road", "(?:大道|路|街)", 12],
    ["sec", "段", 4], ["lane", "巷", 6], ["alley", "弄", 6], ["no", "號", 8], ["floor", "樓", 4]];
  function parseAddress(addr) {
    let rest = String(addr || "").replace(/[\s　]/g, "").replace(/^\d{3,6}/, "").replace(/^(臺灣省|台灣省)/, "");
    const out = {};
    for (const [k, unit, max] of ADDR_PARTS) {
      const m = rest.match(new RegExp("^(.{1," + max + "}?)(" + unit + ")"));
      if (!m) continue;
      out[k] = { name: m[1], unit: m[2] }; rest = rest.slice(m[0].length);
    }
    if (rest) out.tail = rest.replace(/^之/, "");
    return out;
  }
  // flat values for templates: addr_county … addr_floor, addr_tail ("maddr_" for the mailing address)
  function addressValues(addr, prefix) {
    const p = parseAddress(addr); const v = {};
    for (const [k] of ADDR_PARTS) v[prefix + k] = p[k] ? p[k].name : "";
    v[prefix + "tail"] = p.tail || "";
    return v;
  }
  const ADDR_LABEL = { county: "縣市", district: "鄉鎮市區", village: "村里", lin: "鄰", road: "路街", sec: "段", lane: "巷", alley: "弄", no: "號", floor: "樓", tail: "樓之" };
  const UNIT_GROUP = { county: "縣市", district: "鄉鎮市區", village: "村里", lin: "鄰", road: "路街道", sec: "段", lane: "巷", alley: "弄", no: "號", floor: "樓" };

  // where a right-aligned value really goes: shrink to its blank, use the roomier row if needed,
  // and if it still won't fit at a readable size, write it small just above the blank
  function layoutRight(p, text, measure) {
    const base = p.size || 11; let y = p.y, room = p.maxW || 1e9;
    let sz = Math.min(base, base * room / Math.max(measure(text, base), 0.1));
    if (sz < base * 0.85 && p.alt && p.alt.maxW > room) { y = p.alt.y; room = p.alt.maxW; sz = Math.min(base, base * room / Math.max(measure(text, base), 0.1)); }
    if (sz >= 7) return { x: p.x - measure(text, sz), y, size: sz };
    sz = Math.min(base, 8); const w = measure(text, sz);
    return { x: p.x - room / 2 - w / 2, y: y + (p.rowH || base) * 0.62, size: sz };
  }

  const fit = h => Math.max(8, Math.min(12, Math.round((h || 11) * 0.95)));

  // fillable fields: [{id,name,label}] → fills
  function mapPdfFields(fields) {
    const fills = []; const used = new Set();
    for (const f of fields) {
      const k = keyOf(f.label) || keyOf(cleanName(f.name));
      if (!k || used.has(k + f.label)) continue;
      used.add(k + f.label);
      fills.push({ field: f.id, value: tplFor(k), label: LABEL[k] || k, key: k });
    }
    return { title: "", fills, places: [], left_blank: [], missing: [], mode: "rule" };
  }
  const cleanName = n => String(n || "").replace(/^.*[.\/]/, "").replace(/\[\d+\]$/, "").replace(/[_\d]+$/, "");

  const api = { FIELDS, ALL, LABEL, keyOf, labelsIn, mapDocx, mapPdfText, mapPdfFields, DIGIT_KEYS, parseAddress, addressValues, layoutRight };
  if (typeof module !== "undefined") module.exports = api; else root.Mapper = api;
})(this);
