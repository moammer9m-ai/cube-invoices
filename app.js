/* فواتير مكعب — a small home-screen app for Cube's invoices.
   Everything is stored on the phone (localStorage); a backup file moves it anywhere. */
(function () {
  "use strict";
  const D = window.CubeDoc;
  const KEY = "cube-invoices-v1", ZKEY = "cube-invoices-zain", VERSION = "1.2";
  const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const DEF_COMPANY = {
    nameAr: "شركة بُعد للتجارة والأعمال", nameEn: "BOAD Trade & Business SPC", cr: "1590517",
    cityAr: "مسقط · سلطنة عُمان", cityEn: "Muscat · Sultanate of Oman",
    phone: "+968 7747 7431", email: "cubecre1@gmail.com", insta: "cube.cre",
    bank: "", accName: "", accNo: "", meBank: "", meAccName: "", meAccNo: "",
    signAr: "معمر موسى البطاشي", signEn: "Maamar Moosa Albattashi",
  };
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = D.esc;
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const todayISO = () => D.toISO(new Date());
  const nowISO = () => new Date().toISOString();

  /* ---------- storage ---------- */
  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && Array.isArray(s.invoices)) {
        s.company = Object.assign({}, DEF_COMPANY, s.company || {});
        s.clients = s.clients || [];
        return s;
      }
    } catch (e) { /* fall through */ }
    return { v: 1, company: Object.assign({}, DEF_COMPANY), clients: [], invoices: [] };
  }
  let S = load();
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
    catch (e) { toast("ما قدرت أحفظ في الجوال"); return false; }
  }
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}

  let zainOK = false;
  async function loadZain() {
    let b64 = null;
    try { b64 = localStorage.getItem(ZKEY); } catch (e) {}
    if (!b64 || zainOK) return;
    try {
      const bin = atob(b64), buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      const ff = new FontFace("Zain-VF", buf.buffer);
      await ff.load(); document.fonts.add(ff); zainOK = true;
    } catch (e) { zainOK = false; }
  }

  /* ---------- helpers ---------- */
  const client = (id) => S.clients.find((c) => c.id === id) || null;
  const inv = (id) => S.invoices.find((i) => i.id === id) || null;
  const total = (i) => D.total(i);
  const hasDocs = (i) => (i.items || []).some((x) => (x.tAr || "").trim());
  const clientName = (c) => (c ? c.ar || c.en || "" : "");
  /* which bank account an invoice is paid into: the company's ("co"), his own ("me") or one typed for it ("x") */
  const ACC_KEYS = { co: ["bank", "accName", "accNo"], me: ["meBank", "meAccName", "meAccNo"] };
  const ACC_LABEL = { co: "حساب الشركة", me: "حسابي الشخصي", x: "حساب آخر" };
  function accOf(rec) {
    const id = (rec && rec.acc) || "co";
    if (id === "x" && rec.accX) return { id, bank: rec.accX.bank || "", accName: rec.accX.accName || "", accNo: rec.accX.accNo || "" };
    const k = ACC_KEYS[id === "me" ? "me" : "co"], co = S.company;
    return { id: id === "me" ? "me" : "co", bank: co[k[0]] || "", accName: co[k[1]] || "", accNo: co[k[2]] || "" };
  }
  const accReady = (a) => !!(a.bank && a.accName && a.accNo);
  const accSub = (a) => (accReady(a) ? a.bank + " · " + a.accNo : "");
  const coFor = (rec) => { const a = accOf(rec); return Object.assign({}, S.company, { bank: a.bank, accName: a.accName, accNo: a.accNo }); };
  function toNum(s) {
    s = String(s == null ? "" : s).replace(/[٠-٩]/g, (d) => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[۰-۹]/g, (d) => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/[٫,]/g, ".").replace(/[^\d.]/g, "");
    const n = parseFloat(s); return isFinite(n) ? n : 0;
  }
  function moneyUI(b) {
    const s = b % 1000 === 0 ? (b / 1000).toLocaleString("en-US") : D.fmt3(b);
    return '<svg class="omr" viewBox="0 0 741.36 415.06" aria-hidden="true"><use href="#omr"/></svg>' + s;
  }
  function countInv(n) {
    if (n === 0) return "ولا فاتورة";
    if (n === 1) return "فاتورة وحدة";
    if (n === 2) return "فاتورتين";
    return n + (n <= 10 ? " فواتير" : " فاتورة");
  }
  function since(iso) {
    if (!iso) return "";
    const t = new Date(); t.setHours(0, 0, 0, 0);
    const days = Math.round((t - D.parseISO(iso)) / 864e5);
    if (days <= 0) return "اليوم";
    if (days === 1) return "أمس";
    if (days === 2) return "من يومين";
    return "من " + days + (days <= 10 ? " أيام" : " يوم");
  }
  const shortDate = (iso) => { const d = D.parseISO(iso); return d.getDate() + " " + MONTHS[d.getMonth()]; };
  function nextNo(workISO, exceptId) {
    const d = D.parseISO(workISO);
    const base = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
    const taken = new Set(S.invoices.filter((i) => i.id !== exceptId).map((i) => i.no));
    if (!taken.has(base)) return base;
    for (let k = 2; ; k++) if (!taken.has(base + "-" + k)) return base + "-" + k;
  }

  /* ---------- toast & confirm ---------- */
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 2200);
  }
  function confirmSheet(msg, okLabel) {
    return new Promise((res) => {
      const el = document.createElement("div");
      el.className = "confirm";
      el.innerHTML = '<div class="box"><div class="grp"><div class="msg">' + esc(msg) + '</div><button class="red" data-ok>' + esc(okLabel) +
        '</button></div><button class="cancel">إلغاء</button></div>';
      document.body.appendChild(el);
      el.addEventListener("click", (e) => {
        if (e.target === el || e.target.closest(".cancel")) { el.remove(); res(false); }
        else if (e.target.closest("[data-ok]")) { el.remove(); res(true); }
      });
    });
  }

  /* ---------- navigation ---------- */
  let cur = { view: "home", id: null, lang: "ar" };
  function showDetail(id) {
    cur.id = id; cur.lang = "ar";
    renderDetail();
    const h = $("#v-home"), d = $("#v-detail");
    d.hidden = false; d.classList.add("off"); d.scrollTop = 0; $("#d-body").scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { d.classList.remove("off"); h.classList.add("under"); }));
    cur.view = "detail";
  }
  function back() {
    const h = $("#v-home"), d = $("#v-detail");
    d.classList.add("off"); h.classList.remove("under");
    setTimeout(() => { if (cur.view === "home") d.hidden = true; }, 450);
    cur.view = "home"; cur.id = null;
    renderHome();
  }
  function openSheet(id) {
    $(id).inert = false;
    $("#scrim").classList.add("on"); $(id).classList.add("on");
    const b = $(id + " .sheet-body"); if (b) b.scrollTop = 0;
  }
  function closeSheet(id) {
    if (pk && id !== "#sh-pick") endPick(null);
    $(id).classList.remove("on"); $(id).inert = true;
    if (!$$(".sheet.on").length) $("#scrim").classList.remove("on");
    if (document.activeElement) document.activeElement.blur();
  }

  /* ---------- home ---------- */
  let filter = "open";
  function renderHome() {
    const open = S.invoices.filter((i) => i.status !== "paid");
    const ym = todayISO().slice(0, 7);
    const got = S.invoices.filter((i) => i.status === "paid" && (i.paidAt || "").slice(0, 7) === ym);
    const sum = (a) => a.reduce((s, i) => s + total(i), 0);
    $("#s-owe").innerHTML = moneyUI(sum(open));
    $("#s-owe-n").textContent = countInv(open.length);
    $("#s-got-l").textContent = "وصلك في " + MONTHS[new Date().getMonth()];
    $("#s-got").innerHTML = moneyUI(sum(got));
    $("#s-got-n").textContent = countInv(got.length);
    $$("#filter button").forEach((b) => b.classList.toggle("on", b.dataset.f === filter));

    let rows = S.invoices.slice();
    if (filter === "open") rows = rows.filter((i) => i.status !== "paid").sort((a, b) => (a.issueDate || "").localeCompare(b.issueDate || ""));
    else if (filter === "paid") rows = rows.filter((i) => i.status === "paid").sort((a, b) => (b.paidAt || "").localeCompare(a.paidAt || ""));
    else rows.sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || ""));

    const list = $("#list"), empty = $("#empty");
    empty.innerHTML = rows.length ? "" : S.invoices.length === 0
      ? '<div class="empty"><b>ما فيه فواتير لسا</b><span>سوّ أول فاتورة، أو استورد ملف بيانات مكعب.</span>' +
        '<div class="btns" style="width:100%;max-width:340px"><button class="btn" data-act="new">فاتورة جديدة</button><button class="btn plain" data-act="import">استورد ملف</button></div></div>'
      : '<div class="empty"><span>' + (filter === "open" ? "كل الفواتير مدفوعة." : "ما فيه فواتير هنا.") + "</span></div>";
    list.innerHTML = rows.map((i) => {
      const c = client(i.clientId), paid = i.status === "paid";
      return '<button class="row" data-open="' + esc(i.id) + '"><span class="who">' + esc(clientName(c) || "—") + '</span><span class="amt">' + moneyUI(total(i)) +
        '</span><span class="what">' + esc(i.titleAr || "") + '</span><span class="st' + (paid ? " paid" : "") + '">' +
        (paid ? "مدفوعة" + (i.paidAt ? " · " + shortDate(i.paidAt) : "") : "ما دفع " + since(i.issueDate)) +
        '</span><span class="meta" dir="ltr">CUBE-INV-' + esc(i.no) + "</span></button>";
    }).join("");
  }

  /* ---------- detail ---------- */
  function scaleInto(box, html) {
    box.innerHTML = html;
    const doc = box.firstElementChild;
    const fit = () => {
      const w = box.clientWidth || 320, s = w / doc.offsetWidth;
      doc.style.transform = "scale(" + s + ")";
      box.style.height = doc.offsetHeight * s + "px";
    };
    fit();
    return { doc, fit };
  }
  function overflowCheck(doc, slot) {
    const check = () => { if (slot) slot.hidden = !(doc.scrollHeight > doc.clientHeight + 2); };
    check();
    document.fonts.ready.then(check);
    const img = doc.querySelector("img"); if (img && !img.complete) img.addEventListener("load", check, { once: true });
  }
  function renderDetail() {
    const i = inv(cur.id); if (!i) return back();
    const c = client(i.clientId), paid = i.status === "paid", docs = hasDocs(i), en = D.hasEnglish(i) && c && c.en;
    if (!en) cur.lang = "ar";
    $("#d-navtitle").textContent = clientName(c);
    const b = $("#d-body");
    b.innerHTML =
      '<div class="hero"><span class="client">' + esc(clientName(c)) + "</span><h2>" + esc(i.titleAr || "") + '</h2><div class="big">' + moneyUI(total(i)) +
      '</div><span class="pill' + (paid ? " paid" : "") + '">' + (paid ? "مدفوعة" + (i.paidAt ? " · " + D.fmtDate(i.paidAt, "ar") : "") : "ما دفع · " + since(i.issueDate)) + "</span></div>" +
      (docs
        ? '<div class="seg small" id="d-lang"><button data-l="ar" class="' + (cur.lang === "ar" ? "on" : "") + '">عربي</button><button data-l="en" class="' + (cur.lang === "en" ? "on" : "") + '"' + (en ? "" : " disabled") + ">English</button></div>" +
          '<div class="btns"><button class="btn" data-act="share-inv">' + ICON_SHARE + "شارك الفاتورة</button>" +
          '<button class="btn soft" data-act="share-qt">' + ICON_SHARE + "شارك عرض السعر</button></div>" +
          (en ? "" : '<div class="note">للنسخة الإنجليزية: «تعديل» وفعّل «نسخة إنجليزية»' + (c && !c.en ? "، واكتب اسم العميل بالإنجليزي" : "") + ".</div>")
        : '<div class="note">هذي الفاتورة جات من الماك وملفها هناك. تقدر تغيّر حالتها من هنا، أو «تعديل» وتضيف البنود عشان تطلع ملفها من الجوال.</div>') +
      '<div class="group"><div class="gh">الدفع</div><div class="card"><div class="cell"><span class="k">تم الدفع</span><label class="switch"><input type="checkbox" id="d-paid"' +
      (paid ? " checked" : "") + "><i></i></label></div>" +
      (paid ? '<label class="cell"><span class="k">تاريخ الدفع</span><span class="field" style="background:none"><input type="date" id="d-paidAt" value="' + esc(i.paidAt || todayISO()) + '" style="padding:6px 0;min-height:36px;text-align:left"></span></label>' : "") +
      "</div></div>" +
      '<div class="group"><div class="gh">التفاصيل</div><div class="card">' +
      '<div class="cell"><span class="k">رقم الفاتورة</span><span class="v" dir="ltr">CUBE-INV-' + esc(i.no) + "</span></div>" +
      '<div class="cell"><span class="k">تاريخ التنفيذ</span><span class="v">' + esc(D.fmtDate(i.workDate, "ar")) + "</span></div>" +
      '<div class="cell"><span class="k">تاريخ الإصدار</span><span class="v">' + esc(D.fmtDate(i.issueDate, "ar")) + "</span></div>" +
      (D.baisa(i.discount) > 0 ? '<div class="cell"><span class="k">قبل الخصم</span><span class="v" dir="ltr">' + moneyUI(D.baisa(i.amount)) + "</span></div>" +
        '<div class="cell"><span class="k">الخصم</span><span class="v" dir="ltr">−' + moneyUI(D.baisa(i.discount)) + "</span></div>" : "") +
      (docs ? '<div class="cell"><span class="k">الحساب البنكي</span><span class="v">' + esc(ACC_LABEL[accOf(i).id] || "") + "</span></div>" : "") +
      "</div></div>" +
      (docs ? '<div class="group"><div class="gh">الفاتورة</div><div class="thumb-wrap"><div class="thumb" id="d-thumb" data-act="view"></div><small>اضغط للتكبير</small>' +
        '<div class="warn" id="d-warn" hidden>الكلام أطول من صفحة وحدة. اختصر التفاصيل شوي عشان ما ينقص شي من الملف.</div></div></div>' : "") +
      '<div class="group btns two"><button class="btn plain" data-act="dup">نسخة جديدة</button><button class="btn danger" data-act="del">حذف</button></div>' +
      '<div class="foot-space"></div>';
    if (docs) {
      const box = $("#d-thumb");
      const r = scaleInto(box, D.render(i, c, coFor(i), "invoice", cur.lang, { zain: zainOK }));
      overflowCheck(r.doc, $("#d-warn"));
      requestAnimationFrame(r.fit);
    }
  }
  const ICON_SHARE = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';

  /* ---------- PDF (print sheet → share) ---------- */
  function sharePDF(i, kind, lang) {
    const c = client(i.clientId);
    const area = $("#print");
    area.innerHTML = D.render(i, c, coFor(i), kind, lang, { zain: zainOK });
    document.title = D.fileName(i, c, kind, lang);
    const doc = area.firstElementChild;
    const go = () => { try { window.print(); } catch (e) { toast("ما انفتحت الطباعة"); } };
    const img = doc.querySelector("img");
    Promise.all(fontLoads().concat(img && !img.complete ? [new Promise((r) => { img.onload = img.onerror = r; })] : [])).then(go, go);
  }
  // WebKit prints blank text if a web font is still loading, so every weight is loaded up front
  function fontLoads() {
    if (!document.fonts || !document.fonts.load) return [];
    const l = ["400", "600", "700"].map((w) => document.fonts.load(w + ' 12px "Plex"', "مكعب CUBE 0123"));
    if (zainOK) l.push(document.fonts.load('12px "Zain-VF"', "مكعب"));
    return l;
  }

  let viewerDoc = null;
  function openViewer(kind) {
    const i = inv(cur.id); if (!i) return;
    const c = client(i.clientId);
    viewerDoc = { kind, lang: cur.lang };
    $("#vw-title").textContent = D.fileName(i, c, kind, cur.lang);
    const body = $("#vw-body");
    body.innerHTML = '<div class="thumb" style="max-width:820px"></div>';
    $("#viewer").inert = false; $("#viewer").classList.add("on");
    requestAnimationFrame(() => { const r = scaleInto(body.firstElementChild, D.render(i, c, coFor(i), kind, cur.lang, { zain: zainOK })); requestAnimationFrame(r.fit); });
  }

  /* ---------- form ---------- */
  let draft = null, editingId = null;
  function newDraft(from) {
    const base = from ? JSON.parse(JSON.stringify(from)) : null;
    return {
      clientId: base ? base.clientId : (S.clients[0] ? "" : "__new"),
      newClient: { ar: "", en: "", vatin: "" },
      titleAr: base ? base.titleAr || "" : "", titleEn: base ? base.titleEn || "" : "",
      workDate: base && !from.__dup ? base.workDate : todayISO(),
      items: base && base.items && base.items.length ? base.items : [{ tAr: "", dAr: "", tEn: "", dEn: "" }],
      amount: base ? base.amount : "", discount: base && base.discount ? base.discount : "",
      payPlan: base ? base.payPlan || "once" : "once",
      acc: base ? accOf(base).id : "co", accX: base && base.accX ? Object.assign({}, base.accX) : null,
      noteAr: base ? base.noteAr || "" : "", noteEn: base ? base.noteEn || "" : "",
      english: base ? !!(base.titleEn || (base.items || []).some((x) => x.tEn)) : false,
    };
  }
  function openForm(id, dupFrom) {
    editingId = id || null;
    const src = id ? inv(id) : dupFrom ? Object.assign({}, dupFrom, { __dup: true }) : null;
    draft = newDraft(src);
    $("#f-title").textContent = id ? "تعديل الفاتورة" : dupFrom ? "نسخة جديدة" : "فاتورة جديدة";
    renderForm();
    openSheet("#sh-form");
  }
  function fieldHTML(k, val, ph, opts) {
    opts = opts || {};
    const attrs = ' data-k="' + k + '" placeholder="' + esc(ph) + '"' + (opts.ltr ? ' dir="ltr"' : "") + (opts.mode ? ' inputmode="' + opts.mode + '"' : "") +
      (opts.auto ? ' autocapitalize="' + opts.auto + '"' : "");
    return '<label class="field">' + (opts.top ? '<span class="tl">' + esc(opts.top) + "</span>" : "") + (opts.area ? "<textarea" + attrs + ">" + esc(val) + "</textarea>" : '<input type="' + (opts.type || "text") + '"' + attrs + ' value="' + esc(val) + '">') +
      (opts.lab ? '<span class="lab">' + esc(opts.lab) + "</span>" : "") + "</label>";
  }
  /* every field is a row: its name on top, the value under it; a tap opens the choices */
  function prow(key, label, valHTML, sub, empty, opts) {
    opts = opts || {};
    return '<button class="prow" data-pick="' + esc(key) + '"><span class="pl">' + esc(label) + "</span>" +
      (valHTML ? '<span class="pv">' + valHTML + "</span>" : '<span class="pv blank' + (opts.soft ? " soft" : "") + '">' + esc(empty || "اختر") + "</span>") +
      (sub ? '<span class="ps' + (opts.miss ? " miss" : "") + '" dir="auto">' + esc(sub) + "</span>" : "") + '<span class="chev" aria-hidden="true">‹</span></button>';
  }
  function amountChips(cur) {
    const seen = new Set(), list = [];
    recent().forEach((i) => { const a = +i.amount; if (a > 0 && !seen.has(a) && list.length < 5) { seen.add(a); list.push(a); } });
    [100, 150, 200, 250, 300, 500].forEach((a) => { if (!seen.has(a) && list.length < 7) { seen.add(a); list.push(a); } });
    list.sort((a, b) => a - b);
    const c = toNum(cur);
    return '<div class="chips">' + list.map((a) => '<button data-amt="' + a + '"' + (a === c ? ' class="on"' : "") + ">" + moneyUI(D.baisa(a)) + "</button>").join("") + "</div>";
  }
  function renderForm() {
    const d = draft;
    const c = d.clientId && d.clientId !== "__new" ? client(d.clientId) : null;
    const newName = d.clientId === "__new" ? (d.newClient.ar || d.newClient.en || "").trim() : "";
    const cName = c ? clientName(c) : newName;
    const cSub = c ? (c.en && c.en !== c.ar ? c.en : "") : newName ? "عميل جديد" + (d.newClient.en && d.newClient.en !== newName ? " · " + d.newClient.en : "") : "";
    const enSub = (v) => (d.english ? v || "ناقص بالإنجليزي" : "");
    const disc = toNum(d.discount);
    $("#f-body").innerHTML =
      '<div class="fgroup"><div class="card">' + prow("client", "العميل", esc(cName), cSub, "اختر العميل") + "</div></div>" +

      '<div class="fgroup"><div class="card">' +
      prow("title", "وصف العمل", esc(d.titleAr), enSub(d.titleEn), "اختر", { miss: d.english && !d.titleEn }) +
      '<label class="field"><span class="tl">تاريخ التنفيذ</span><input type="date" data-k="workDate" value="' + esc(d.workDate) + '"></label>' +
      '</div><div class="gf" id="f-no" dir="ltr" style="text-align:right">' + esc(previewNo()) + "</div></div>" +

      '<div class="fgroup"><div class="gh"><span>البنود</span><span>بدون أسعار، الإجمالي بس</span></div>' +
      d.items.map((it, n) =>
        '<div class="item-card"><div class="ih"><span>بند ' + (n + 1) + "</span>" + (d.items.length > 1 ? '<button data-rm="' + n + '">حذف</button>' : "") + "</div>" +
        prow("it." + n + ".t", "البند", esc(it.tAr), it.tAr ? enSub(it.tEn) : "", n === 0 ? "نفس وصف العمل" : "اختر", { soft: n === 0, miss: d.english && it.tAr && !it.tEn }) +
        prow("it." + n + ".d", "التفاصيل", esc(it.dAr), it.dAr && d.english ? it.dEn || "ناقص بالإنجليزي" : "", "بدون تفاصيل", { soft: true, miss: d.english && it.dAr && !it.dEn }) +
        "</div>").join("") +
      '<button class="add" data-act="add-item"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>بند</button></div>' +

      '<div class="fgroup"><div class="card"><label class="field"><span class="tl">المبلغ</span><span class="money-in"><input data-k="amount" inputmode="decimal" placeholder="اكتب أو اختر" value="' +
      esc(d.amount) + '"><svg class="omr" viewBox="0 0 741.36 415.06"><use href="#omr"/></svg></span></label>' + amountChips(d.amount) +
      prow("discount", "الخصم", disc > 0 ? moneyUI(D.baisa(disc)) : "", "", "بدون خصم", { soft: true }) + "</div>" +
      '<div class="gf" id="f-total"></div></div>' +

      '<div class="fgroup"><div class="card">' + accRow() + "</div></div>" +

      '<div class="fgroup"><div class="gh">الدفع في عرض السعر</div><div class="seg" id="f-plan" style="margin:0;grid-template-columns:1fr 1fr"><button data-plan="once" class="' + (d.payPlan !== "half" ? "on" : "") +
      '">دفعة وحدة</button><button data-plan="half" class="' + (d.payPlan === "half" ? "on" : "") + '">نص مقدّم ونص بعدين</button></div></div>' +

      '<div class="fgroup"><div class="card">' + prow("note", "ملاحظة تحت المبلغ", esc(d.noteAr), d.noteAr && d.english ? d.noteEn || "ناقص بالإنجليزي" : "", "بدون ملاحظة", { soft: true, miss: d.english && d.noteAr && !d.noteEn }) + "</div></div>" +

      '<div class="fgroup"><div class="toggle-row"><span>نسخة إنجليزية</span><label class="switch"><input type="checkbox" data-k="english"' + (d.english ? " checked" : "") +
      "><i></i></label></div>" +
      '<div class="gf">' + (d.english ? "الخيارات الجاهزة فيها الإنجليزي. اللي تكتبه بنفسك من «أخرى» اكتب له الإنجليزي بعد." : "فعّلها إذا العميل يبغى الفاتورة بالإنجليزي.") + "</div></div>";
    updateTotal();
  }
  function accRow() {
    const a = accOf(draft);
    return prow("acc", "الحساب البنكي في الفاتورة", esc(ACC_LABEL[a.id]), accReady(a) ? accSub(a) : "ناقص — اضغط وكمّله", "", { miss: !accReady(a) });
  }
  function previewNo() {
    const e = editingId && inv(editingId);
    return "CUBE-INV-" + (e && e.workDate === draft.workDate ? e.no : nextNo(draft.workDate || todayISO(), editingId));
  }
  function updateTotal() {
    const el = $("#f-total"); if (!el) return;
    const disc = D.baisa(toNum(draft.discount)), sum = D.baisa(toNum(draft.amount)) - disc;
    el.innerHTML = disc > 0 ? 'الإجمالي بعد الخصم: <span class="num-l">' + D.fmt3(sum) + "</span>" : "";
  }
  function setDraft(k, v) {
    if (k.startsWith("nc.")) draft.newClient[k.slice(3)] = v;
    else if (k.startsWith("it.")) { const [, n, f] = k.split("."); draft.items[+n][f] = v; }
    else draft[k] = v;
  }
  function saveForm() {
    const d = draft;
    // client
    let cid = d.clientId;
    if (!cid) { toast("اختر العميل"); return; }
    if (cid === "__new") {
      const ar = d.newClient.ar.trim(), en = d.newClient.en.trim();
      if (!ar && !en) { toast("اكتب اسم العميل"); return; }
      if (!en || /[؀-ۿ]/.test(en)) { toast("اكتب اسم العميل بالإنجليزي"); return; }
      cid = uid();
      S.clients.push({ id: cid, ar: ar, en: en, vatin: d.newClient.vatin.trim() });
    }
    const c = client(cid);
    if (!c.en) { toast("العميل ما له اسم إنجليزي — عدّله من الإعدادات"); }
    const title = d.titleAr.trim();
    if (!title) { toast("اكتب وصف العمل"); return; }
    const amount = toNum(d.amount), discount = toNum(d.discount);
    if (!(amount > 0)) { toast("اكتب المبلغ"); return; }
    if (discount >= amount) { toast("الخصم أكبر من المبلغ"); return; }
    if (!accReady(accOf(d))) { toast("الحساب البنكي ناقص — اضغط عليه وكمّله"); return; }
    let items = d.items.map((x) => ({ tAr: (x.tAr || "").trim(), dAr: (x.dAr || "").trim(), tEn: d.english ? (x.tEn || "").trim() : "", dEn: d.english ? (x.dEn || "").trim() : "" }))
      .filter((x) => x.tAr || x.dAr || x.tEn);
    items.forEach((x) => { if (!x.tAr) x.tAr = title; });
    if (!items.length) items = [{ tAr: title, dAr: "", tEn: d.english ? d.titleEn.trim() : "", dEn: "" }];
    const workDate = d.workDate || todayISO();
    const rec = editingId ? inv(editingId) : { id: uid(), status: "open", issueDate: todayISO(), createdAt: nowISO() };
    const dateChanged = !editingId || rec.workDate !== workDate;
    Object.assign(rec, {
      clientId: cid, titleAr: title, titleEn: d.english ? d.titleEn.trim() : "", workDate, items,
      amount, discount: discount > 0 ? discount : 0, payPlan: d.payPlan === "half" ? "half" : "once",
      noteAr: d.noteAr.trim(), noteEn: d.english ? d.noteEn.trim() : "", updatedAt: nowISO(),
      acc: accOf(d).id,
    });
    if (rec.acc === "x") rec.accX = Object.assign({}, d.accX); else delete rec.accX;
    if (rec.imported && hasDocs(rec)) delete rec.imported;
    if (dateChanged) rec.no = nextNo(workDate, rec.id);
    if (!editingId) S.invoices.push(rec);
    if (!save()) return;
    closeSheet("#sh-form");
    if (d.english && !D.hasEnglish(rec)) toast("انحفظت — ناقص عناوين إنجليزية لبعض البنود");
    else toast("انحفظت");
    if (editingId && cur.view === "detail") renderDetail(); else showDetail(rec.id);
    renderHome();
  }

  /* ---------- settings ---------- */
  let editClientId = null;
  function renderSettings() {
    const co = S.company;
    const used = new Set(S.invoices.map((i) => i.clientId));
    const city = (co.cityAr || "").replace(/\s*·\s*سلطنة عُمان$/, "");
    const accGroup = (id, head, foot) => {
      const [kb, kn, kno] = ACC_KEYS[id], bank = BANKS.find(([, en]) => en === co[kb]);
      return '<div class="fgroup"><div class="gh">' + head + '</div><div class="card">' +
        prow("co." + kb, "البنك", esc(bank ? bank[0] : co[kb]), bank ? bank[1] : "", "اختر البنك") +
        prow("co." + kn, "اسم الحساب", co[kn] ? '<span dir="ltr">' + esc(co[kn]) + "</span>" : "", "", "اختر") +
        prow("co." + kno, "رقم الحساب", co[kno] ? '<span dir="ltr">' + esc(co[kno]) + "</span>" : "", "", "اكتب الرقم") +
        "</div>" + (foot ? '<div class="gf">' + foot + "</div>" : "") + "</div>";
    };
    $("#st-body").innerHTML =
      accGroup("co", "حساب الشركة", co.accNo ? "" : "أسهل شي: استورد «ملف بيانات مكعب» من تحت ويتعبّى بروحه.") +
      accGroup("me", "حسابي الشخصي", "في كل فاتورة تختار أي حساب يطلع فيها: الشركة أو الشخصي. الشركة هي الأساس.") +
      '<div class="fgroup"><div class="gh">العملاء</div><div class="card">' +
      (S.clients.length ? S.clients.slice().sort((a, b) => clientName(a).localeCompare(clientName(b), "ar")).map((c) =>
        editClientId === c.id
          ? '<div class="client-new">' + fieldHTML("cl.ar", c.ar || "", "", { top: "الاسم بالعربي" }) + fieldHTML("cl.en", c.en || "", "", { top: "الاسم بالإنجليزي", ltr: true }) +
            fieldHTML("cl.vatin", c.vatin || "", "", { top: "الرقم الضريبي (اختياري)", ltr: true }) +
            '<div class="btns two" style="padding:8px 16px 12px"><button class="btn soft" data-act="client-done">تم</button>' +
            (used.has(c.id) ? '<button class="btn danger" disabled>عليه فواتير</button>' : '<button class="btn danger" data-act="client-del">حذف</button>') + "</div></div>"
          : '<button class="st-client" data-client="' + esc(c.id) + '"><span>' + esc(clientName(c)) + '</span><span class="chev">‹</span><small dir="ltr" style="text-align:right">' +
            esc(c.en || "— بدون اسم إنجليزي") + (c.vatin ? " · " + esc(c.vatin) : "") + "</small></button>").join("")
        : '<div class="cell"><span class="k" style="color:var(--fg2)">العملاء ينضافون من «فاتورة جديدة».</span></div>') +
      "</div></div>" +
      '<div class="fgroup"><div class="gh">بيانات الشركة في الملف</div><div class="card">' +
      prow("co.name", "اسم الشركة", esc(co.nameAr), co.nameEn, "اختر") +
      prow("co.cr", "السجل التجاري", co.cr ? '<span dir="ltr">' + esc(co.cr) + "</span>" : "", "", "اختر") +
      prow("co.city", "المدينة", esc(city), (co.cityEn || "").replace(/\s*·\s*Sultanate of Oman$/, ""), "اختر") +
      prow("co.phone", "الهاتف", co.phone ? '<span dir="ltr">' + esc(co.phone) + "</span>" : "", "", "اختر") +
      prow("co.email", "الإيميل", co.email ? '<span dir="ltr">' + esc(co.email) + "</span>" : "", "", "اختر") +
      prow("co.insta", "إنستقرام", co.insta ? '<span dir="ltr">' + esc(co.insta) + "</span>" : "", "", "اختر") +
      prow("co.sign", "الاسم المطبوع في عرض السعر", esc(co.signAr), co.signEn, "اختر") +
      '</div><div class="gf">الاسم يطلع مطبوع في عرض السعر بس، بدون توقيع.</div></div>' +
      '<div class="fgroup"><div class="gh">البيانات</div><div class="btns"><button class="btn plain" data-act="import">استورد ملف</button>' +
      '<button class="btn plain" data-act="export">نسخة احتياطية</button></div>' +
      '<div class="gf">كل الفواتير محفوظة في هالجوال بس. النسخة الاحتياطية ملف واحد تحفظه في «الملفات» أو ترسله للماك، وترجّعه من «استورد ملف».</div></div>' +
      '<div class="about">فواتير مكعب · الإصدار ' + VERSION + "<br>" + countInv(S.invoices.length) + " · " + S.clients.length + " عميل" + (zainOK ? " · خط زين" : "") + "</div>";
  }

  /* ---------- the choices sheet: choices first, «أخرى…» to type ---------- */
  const BANKS = [["بنك مسقط", "BANK MUSCAT"], ["بنك ظفار", "BANK DHOFAR"], ["البنك الوطني العُماني", "NATIONAL BANK OF OMAN"], ["صحار الدولي", "SOHAR INTERNATIONAL"],
    ["بنك عُمان العربي", "OMAN ARAB BANK"], ["البنك الأهلي", "AHLI BANK"], ["بنك نزوى", "BANK NIZWA"], ["بنك العز الإسلامي", "ALIZZ ISLAMIC BANK"], ["HSBC عُمان", "HSBC OMAN"]];
  const ACC_NAMES = [["BOAD FOR TRADE AND BUSINESS SPC", "باسم الشركة"], ["MAAMAR MOOSA ALBATTASHI", "باسمك الشخصي"]];
  const CITIES = [["مسقط", "Muscat"], ["السيب", "Seeb"], ["بوشر", "Bausher"], ["مطرح", "Muttrah"], ["بركاء", "Barka"], ["صحار", "Sohar"], ["صلالة", "Salalah"],
    ["نزوى", "Nizwa"], ["صور", "Sur"], ["البريمي", "Al Buraimi"], ["عبري", "Ibri"], ["الرستاق", "Rustaq"], ["الدقم", "Duqm"], ["خصب", "Khasab"]];
  const SERVICES = [["فيديو تسويقي", "Marketing video"], ["فيديو تسويقي عمودي", "Vertical marketing video"], ["ريلز إنستقرام", "Instagram reel"],
    ["تغطية فعالية", "Event coverage"], ["تصوير فوتوغرافي", "Photography"], ["تصوير جوي بالدرون", "Drone aerial filming"], ["فيلم تعريفي", "Corporate film"],
    ["حلقة بودكاست", "Podcast episode"], ["موشن جرافيك", "Motion graphics"], ["مونتاج فيديو", "Video editing"], ["إدارة حسابات التواصل", "Social media management"],
    ["إعادة تصوير", "Re-shoot"]];
  const CHECK = '<svg class="ck" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  const recent = () => S.invoices.slice().sort((a, b) => (b.workDate || "").localeCompare(a.workDate || ""));
  function uniq(list) {
    const seen = new Set();
    return list.filter((o) => { const k = String(o.a || "").trim(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  }
  function titleOptions(cur) {
    const hist = [];
    recent().forEach((i) => { (i.items || []).forEach((x) => hist.push({ a: x.tAr, b: x.tEn, dA: x.dAr, dB: x.dEn })); hist.push({ a: i.titleAr, b: i.titleEn }); });
    const h = uniq(hist).slice(0, 12), have = new Set(h.map((o) => o.a.trim()));
    const out = (h.length ? [{ h: "استخدمتها قبل" }].concat(h) : []).concat([{ h: "خدمات مكعب" }], SERVICES.map(([a, b]) => ({ a, b })).filter((o) => !have.has(o.a)));
    out.forEach((o) => { if (!o.h) o.sel = o.a.trim() === String(cur || "").trim(); });
    return out;
  }
  function textOptions(noneLabel, cur, hist) {
    const out = [{ a: noneLabel, none: true, sel: !String(cur || "").trim() }].concat(uniq(hist).slice(0, 10));
    out.forEach((o) => { if (!o.none) o.sel = o.a.trim() === String(cur || "").trim(); });
    return out;
  }

  let pk = null;
  function pick(spec) {
    return new Promise((resolve) => {
      if (pk) endPick(null);
      const parent = $$(".sheet.on").filter((x) => x.id !== "sh-pick").pop() || null;
      pk = { spec, resolve, parent, q: "", writing: false };
      if (parent) { parent.classList.add("behind"); parent.inert = true; }
      $("#pk-title").textContent = spec.title;
      const hasOpts = spec.options.some((o) => !o.h);
      renderPick(!hasOpts);
      $("#sh-pick").inert = false; $("#scrim").classList.add("on"); $("#sh-pick").classList.add("on");
      $("#pk-body").scrollTop = 0;
      if (!hasOpts) setTimeout(() => { const f = $("#pk-body [data-pkf]"); if (f) f.focus(); }, 350);
    });
  }
  function endPick(result) {
    if (!pk) return;
    const p = pk; pk = null;
    $("#sh-pick").classList.remove("on"); $("#sh-pick").inert = true;
    if (p.parent) { p.parent.classList.remove("behind"); p.parent.inert = false; }
    if (!$$(".sheet.on").length) $("#scrim").classList.remove("on");
    if (document.activeElement) document.activeElement.blur();
    p.resolve(result);
  }
  function renderPick(writing) {
    const s = pk.spec; pk.writing = writing;
    $("#pk-done").style.visibility = writing ? "visible" : "hidden";
    const nOpts = s.options.filter((o) => !o.h).length;
    if (writing) {
      const v = s.otherVals || {};
      $("#pk-body").innerHTML = '<div class="fgroup"><div class="card">' + s.fields.map((f) =>
        '<label class="field"><span class="tl">' + esc(f.label) + "</span>" +
        (f.area ? '<textarea data-pkf="' + f.n + '"' + (f.ltr ? ' dir="ltr"' : "") + ">" + esc(v[f.n] || "") + "</textarea>"
          : '<input data-pkf="' + f.n + '"' + (f.ltr ? ' dir="ltr"' : "") + (f.mode ? ' inputmode="' + f.mode + '"' : "") + (f.auto ? ' autocapitalize="' + f.auto + '"' : "") +
            (f.type ? ' type="' + f.type + '"' : "") + ' enterkeyhint="done" value="' + esc(v[f.n] || "") + '">') + "</label>").join("") +
        "</div>" + (s.hint ? '<div class="gf">' + esc(s.hint) + "</div>" : "") + "</div>" +
        '<div class="btns" style="margin-top:18px"><button class="btn" data-act="pk-done">تم</button>' +
        (nOpts ? '<button class="btn plain" data-act="pk-list">رجوع للخيارات</button>' : "") + "</div>";
      return;
    }
    $("#pk-body").innerHTML = (nOpts > 7 ? '<div class="pk-search"><input type="search" data-pks placeholder="ابحث" enterkeyhint="search" value="' + esc(pk.q) + '"></div>' : "") +
      '<div id="pk-list"></div>';
    renderPickList();
  }
  function renderPickList() {
    const s = pk.spec, q = pk.q.trim().toLowerCase();
    const groups = [{ h: "", items: [] }];
    s.options.forEach((o, i) => {
      if (o.h) groups.push({ h: o.h, items: [] });
      else if (!q || (String(o.a || "") + " " + String(o.b || "")).toLowerCase().includes(q)) groups[groups.length - 1].items.push([o, i]);
    });
    let html = "";
    groups.forEach((g) => {
      if (!g.items.length) return;
      html += (g.h ? '<div class="pk-h">' + esc(g.h) + "</div>" : '<div class="pk-gap"></div>') + '<div class="card">' +
        g.items.map(([o, i]) => '<button class="pk-opt' + (o.sel ? " sel" : "") + (o.none ? " none" : "") + '" data-pk="' + i + '"><span class="t">' + (o.html || esc(o.a)) + "</span>" +
          (o.b ? '<small dir="auto">' + esc(o.b) + "</small>" : "") + (o.sel ? CHECK : "") + "</button>").join("") + "</div>";
    });
    if (!html && q) html = '<div class="gf" style="margin-top:18px">ما لقيت «' + esc(pk.q.trim()) + '» — اضغط تحت واكتبها.</div>';
    html += '<div class="pk-gap"></div><div class="card"><button class="pk-opt other" data-pk="other"><span class="t">' + esc(s.otherLabel || "أخرى… اكتب بنفسك") + "</span></button></div>";
    $("#pk-list").innerHTML = html;
  }
  function pickDone() {
    if (!pk || !pk.writing) return;
    const s = pk.spec, vals = {};
    $$("#pk-body [data-pkf]").forEach((el) => { vals[el.dataset.pkf] = el.value.trim(); });
    const err = s.check ? s.check(vals) : !s.allowEmpty && !vals[s.fields[0].n] ? "اكتبها أول" : "";
    if (err) { toast(err); return; }
    endPick({ other: vals });
  }

  /* what each row offers */
  const AR = /[؀-ۿ]/;
  async function openPick(key) {
    const d = draft, co = S.company;
    if (key.startsWith("co.")) return pickCompany(key.slice(3));
    if (!d) return;
    let r;
    if (key === "client") {
      const cs = S.clients.slice().sort((a, b) => clientName(a).localeCompare(clientName(b), "ar"));
      r = await pick({
        title: "العميل", otherLabel: "＋ عميل جديد",
        options: cs.map((c) => ({ a: clientName(c), b: c.en && c.en !== c.ar ? c.en : "", id: c.id, sel: c.id === d.clientId })),
        fields: [{ n: "ar", label: "اسم العميل بالعربي" }, { n: "en", label: "الاسم بالإنجليزي — يدخل في اسم الملف", ltr: true, auto: "words" },
          { n: "vatin", label: "الرقم الضريبي (إذا عنده)", ltr: true, auto: "characters" }],
        otherVals: d.clientId === "__new" ? d.newClient : {},
        check: (v) => (!v.ar && !v.en ? "اكتب اسم العميل" : !v.en || AR.test(v.en) ? "اكتب الاسم بالإنجليزي بعد" : ""),
      });
      if (!r) return;
      if (r.opt) d.clientId = r.opt.id;
      else {
        const same = S.clients.find((c) => (r.other.ar && c.ar === r.other.ar) || (c.en || "").toLowerCase() === r.other.en.toLowerCase());
        if (same) { d.clientId = same.id; toast("هذا العميل موجود — اخترته لك"); }
        else { d.clientId = "__new"; d.newClient = { ar: r.other.ar, en: r.other.en, vatin: r.other.vatin }; }
      }
    } else if (key === "title") {
      r = await pick({ title: "وصف العمل", options: titleOptions(d.titleAr),
        fields: [{ n: "a", label: "وصف قصير للعمل" }, { n: "b", label: "بالإنجليزي (اختياري)", ltr: true }], otherVals: { a: d.titleAr, b: d.titleEn } });
      if (!r) return;
      const v = r.opt || r.other; d.titleAr = v.a || ""; d.titleEn = v.b || "";
    } else if (/^it\.\d+\.t$/.test(key)) {
      const it = d.items[+key.split(".")[1]];
      r = await pick({ title: "البند", options: titleOptions(it.tAr),
        fields: [{ n: "a", label: "عنوان البند" }, { n: "b", label: "بالإنجليزي (اختياري)", ltr: true }], otherVals: { a: it.tAr, b: it.tEn } });
      if (!r) return;
      const v = r.opt || r.other; it.tAr = v.a || ""; it.tEn = v.b || "";
      if (r.opt && r.opt.dA && !it.dAr) { it.dAr = r.opt.dA; it.dEn = r.opt.dB || ""; }
    } else if (/^it\.\d+\.d$/.test(key)) {
      const it = d.items[+key.split(".")[1]];
      const hist = [];
      recent().forEach((i) => (i.items || []).forEach((x) => { if (x.dAr) (x.tAr === it.tAr ? hist.unshift : hist.push).call(hist, { a: x.dAr, b: x.dEn }); }));
      r = await pick({ title: "تفاصيل البند", options: textOptions("بدون تفاصيل", it.dAr, hist), allowEmpty: true,
        fields: [{ n: "a", label: "التفاصيل", area: true }].concat(d.english ? [{ n: "b", label: "Details in English", ltr: true, area: true }] : []),
        otherVals: { a: it.dAr, b: it.dEn } });
      if (!r) return;
      if (r.opt && r.opt.none) { it.dAr = ""; it.dEn = ""; } else { const v = r.opt || r.other; it.dAr = v.a || ""; it.dEn = v.b || ""; }
    } else if (key === "acc") {
      const cur = accOf(d), opt = (id) => { const a = accOf({ acc: id }); return { a: ACC_LABEL[id], b: accReady(a) ? accSub(a) : "ما تعبّى بعد — اختره وتكمّله الحين", id, sel: cur.id === id }; };
      r = await pick({
        title: "الحساب البنكي", options: [opt("co"), opt("me")], otherLabel: "حساب ثاني… اكتبه لهالفاتورة",
        fields: [{ n: "bank", label: "البنك", ltr: true, auto: "characters" }, { n: "accName", label: "اسم الحساب", ltr: true, auto: "characters" },
          { n: "accNo", label: "رقم الحساب", ltr: true, mode: "numeric" }],
        otherVals: cur.id === "x" ? d.accX : {},
        check: (v) => (!v.bank ? "اكتب اسم البنك" : !v.accName ? "اكتب اسم الحساب" : !v.accNo ? "اكتب رقم الحساب" : ""),
      });
      if (!r) return;
      if (r.opt) {
        if (!accReady(accOf({ acc: r.opt.id })) && !(await fillAcc(r.opt.id))) return renderForm();
        d.acc = r.opt.id;
      } else { d.acc = "x"; d.accX = r.other; }
    } else if (key === "discount") {
      const cur = toNum(d.discount);
      r = await pick({ title: "الخصم", options: [{ a: "بدون خصم", v: 0, sel: !cur }].concat([5, 10, 20, 25, 50].map((x) => ({ a: String(x), html: moneyUI(D.baisa(x)), v: x, sel: cur === x }))),
        fields: [{ n: "a", label: "قيمة الخصم بالريال", ltr: true, mode: "decimal" }], otherVals: { a: cur ? String(cur) : "" },
        check: (v) => (toNum(v.a) > 0 ? "" : "اكتب قيمة الخصم") });
      if (!r) return;
      const x = r.opt ? r.opt.v : toNum(r.other.a); d.discount = x > 0 ? String(x) : "";
    } else if (key === "note") {
      const hist = recent().map((i) => ({ a: i.noteAr, b: i.noteEn }));
      r = await pick({ title: "ملاحظة تحت المبلغ", options: textOptions("بدون ملاحظة", d.noteAr, hist), allowEmpty: true,
        fields: [{ n: "a", label: "الملاحظة", area: true }].concat(d.english ? [{ n: "b", label: "Note in English", ltr: true, area: true }] : []),
        otherVals: { a: d.noteAr, b: d.noteEn } });
      if (!r) return;
      if (r.opt && r.opt.none) { d.noteAr = ""; d.noteEn = ""; } else { const v = r.opt || r.other; d.noteAr = v.a || ""; d.noteEn = v.b || ""; }
    } else return;
    renderForm();
  }
  async function pickCompany(k) {
    const co = S.company, one = (field, label, o) => Object.assign({ keys: [field], fields: [Object.assign({ n: field, label: label, ltr: true }, o || {})] });
    const bankP = (f, title) => Object.assign(one(f, "اسم البنك كما يطلع في الفاتورة", { auto: "characters" }), { title, list: BANKS.map(([a, b]) => ({ a, b, v: { [f]: b } })) });
    const nameP = (f, title, names) => Object.assign(one(f, "اسم الحساب في البنك", { auto: "characters" }), { title, list: names.map(([a, b]) => ({ a, b, v: { [f]: a } })) });
    const P = {
      bank: bankP("bank", "بنك الشركة"),
      accName: nameP("accName", "اسم حساب الشركة", ACC_NAMES),
      accNo: Object.assign(one("accNo", "رقم حساب الشركة", { mode: "numeric" }), { title: "رقم حساب الشركة", list: [] }),
      meBank: bankP("meBank", "بنكك الشخصي"),
      meAccName: nameP("meAccName", "اسم حسابك الشخصي", ACC_NAMES.slice().reverse()),
      meAccNo: Object.assign(one("meAccNo", "رقم حسابك الشخصي", { mode: "numeric" }), { title: "رقم حسابك الشخصي", list: [] }),
      cr: Object.assign(one("cr", "رقم السجل التجاري", { mode: "numeric" }), { title: "السجل التجاري", list: [{ a: DEF_COMPANY.cr, v: { cr: DEF_COMPANY.cr } }] }),
      phone: Object.assign(one("phone", "رقم الهاتف", { mode: "tel" }), { title: "الهاتف", list: [{ a: DEF_COMPANY.phone, v: { phone: DEF_COMPANY.phone } }] }),
      email: Object.assign(one("email", "الإيميل", { type: "email" }), { title: "الإيميل", list: [{ a: DEF_COMPANY.email, v: { email: DEF_COMPANY.email } }] }),
      insta: Object.assign(one("insta", "حساب إنستقرام"), { title: "إنستقرام", list: [{ a: DEF_COMPANY.insta, v: { insta: DEF_COMPANY.insta } }] }),
      name: { title: "اسم الشركة", keys: ["nameAr", "nameEn"], list: [{ a: DEF_COMPANY.nameAr, b: DEF_COMPANY.nameEn, v: { nameAr: DEF_COMPANY.nameAr, nameEn: DEF_COMPANY.nameEn } }],
        fields: [{ n: "nameAr", label: "الاسم بالعربي" }, { n: "nameEn", label: "الاسم بالإنجليزي", ltr: true }] },
      sign: { title: "الاسم المطبوع", keys: ["signAr", "signEn"], list: [{ a: DEF_COMPANY.signAr, b: DEF_COMPANY.signEn, v: { signAr: DEF_COMPANY.signAr, signEn: DEF_COMPANY.signEn } }],
        fields: [{ n: "signAr", label: "الاسم بالعربي" }, { n: "signEn", label: "الاسم بالإنجليزي", ltr: true }], hint: "يطلع مطبوع تحت خانة التوقيع في عرض السعر. ما فيه صورة توقيع." },
      city: { title: "المدينة", keys: ["cityAr", "cityEn"], list: CITIES.map(([a, b]) => ({ a, b, v: { cityAr: a + " · سلطنة عُمان", cityEn: b + " · Sultanate of Oman" } })),
        fields: [{ n: "cityAr", label: "بالعربي" }, { n: "cityEn", label: "بالإنجليزي", ltr: true }] },
    }[k];
    if (!P) return false;
    const same = (v) => P.keys.every((x) => (v[x] || "") === (co[x] || ""));
    const list = P.list.slice();
    const curV = {}; P.keys.forEach((x) => { curV[x] = co[x] || ""; });
    if (curV[P.keys[0]] && !list.some((o) => same(o.v))) list.unshift({ a: curV[P.keys[0]], b: P.keys[1] ? curV[P.keys[1]] : "", v: curV });
    list.forEach((o) => { o.sel = same(o.v); });
    const r = await pick({ title: P.title, options: list, fields: P.fields, otherVals: curV, hint: P.hint });
    if (!r) return false;
    Object.assign(co, r.opt ? r.opt.v : r.other); save(); renderSettings();
    return true;
  }
  /* an account picked on an invoice but not filled in yet: ask for each missing piece, one list at a time */
  async function fillAcc(id) {
    for (const k of ACC_KEYS[id]) if (!S.company[k] && !(await pickCompany(k))) return false;
    return true;
  }
  /* ---------- import / export ---------- */
  async function doImport(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { toast("الملف مو مقروء"); return; }
    if (!data || data.type !== "cube-invoices") { toast("هذا مو ملف فواتير مكعب"); return; }
    if (data.company) S.company = Object.assign({}, S.company, data.company);
    let nc = 0, ni = 0;
    (data.clients || []).forEach((c) => { const k = S.clients.findIndex((x) => x.id === c.id); if (k < 0) { S.clients.push(c); nc++; } else S.clients[k] = Object.assign({}, S.clients[k], c); });
    (data.invoices || []).forEach((i) => {
      const k = S.invoices.findIndex((x) => x.id === i.id);
      if (k < 0) { S.invoices.push(i); ni++; }
      else if ((i.updatedAt || "") > (S.invoices[k].updatedAt || "")) S.invoices[k] = i;
    });
    if (data.fonts && data.fonts.zain) { try { localStorage.setItem(ZKEY, data.fonts.zain); } catch (e) {} await loadZain(); }
    save(); renderHome(); if ($("#sh-settings").classList.contains("on")) renderSettings();
    toast("انضافت " + countInv(ni) + (nc ? " و" + nc + " عميل" : ""));
  }
  async function doExport() {
    const data = { type: "cube-invoices", version: 1, exportedAt: nowISO(), company: S.company, clients: S.clients, invoices: S.invoices };
    try { const z = localStorage.getItem(ZKEY); if (z) data.fonts = { zain: z }; } catch (e) {}
    const name = "Cube Invoices Backup " + todayISO() + ".json";
    const file = new File([JSON.stringify(data)], name, { type: "application/json" });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; }
    } catch (e) { if (e && e.name === "AbortError") return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- events ---------- */
  document.addEventListener("click", async (e) => {
    const t = e.target;
    const open = t.closest("[data-open]"); if (open) return showDetail(open.dataset.open);
    const fb = t.closest("#filter button"); if (fb) { filter = fb.dataset.f; return renderHome(); }
    const lb = t.closest("#d-lang button"); if (lb && !lb.disabled) { cur.lang = lb.dataset.l; return renderDetail(); }
    const pb = t.closest("#f-plan button"); if (pb) { draft.payPlan = pb.dataset.plan; $$("#f-plan button").forEach((b) => b.classList.toggle("on", b === pb)); return; }
    const rm = t.closest("[data-rm]"); if (rm) { draft.items.splice(+rm.dataset.rm, 1); return renderForm(); }
    const cl = t.closest("[data-client]"); if (cl) { editClientId = cl.dataset.client; return renderSettings(); }
    const pr = t.closest("[data-pick]"); if (pr) return openPick(pr.dataset.pick);
    const po = t.closest("[data-pk]");
    if (po && pk) {
      if (po.dataset.pk !== "other") return endPick({ opt: pk.spec.options[+po.dataset.pk] });
      if (pk.q.trim()) pk.spec.otherVals = Object.assign({}, pk.spec.otherVals, { [pk.spec.fields[0].n]: pk.q.trim() });
      renderPick(true); const f = $("#pk-body [data-pkf]"); if (f) f.focus(); return;
    }
    const am = t.closest("[data-amt]");
    if (am && draft) {
      draft.amount = am.dataset.amt; const inp = $('#f-body [data-k="amount"]'); if (inp) inp.value = draft.amount;
      $$("#f-body [data-amt]").forEach((b) => b.classList.toggle("on", b === am)); updateTotal(); return;
    }
    const a = t.closest("[data-act]");
    if (!a) {
      if (t.id === "scrim") { if (pk) endPick(null); else if ($("#sh-settings").classList.contains("on")) closeSheet("#sh-settings"); }
      return;
    }
    const i = inv(cur.id);
    switch (a.dataset.act) {
      case "new": return openForm(null);
      case "settings": editClientId = null; renderSettings(); return openSheet("#sh-settings");
      case "close-settings": closeSheet("#sh-settings"); return renderHome();
      case "close-form": return closeSheet("#sh-form");
      case "save-form": return saveForm();
      case "add-item": draft.items.push({ tAr: "", dAr: "", tEn: "", dEn: "" }); renderForm();
        { const cards = $$("#f-body .item-card"); const last = cards[cards.length - 1]; last && last.scrollIntoView({ behavior: "smooth", block: "center" }); last && last.querySelector("input").focus(); } return;
      case "back": return back();
      case "edit": return i && openForm(i.id);
      case "share-inv": return i && sharePDF(i, "invoice", cur.lang);
      case "share-qt": return i && sharePDF(i, "quotation", cur.lang);
      case "view": return openViewer("invoice");
      case "close-viewer": $("#viewer").inert = true; return $("#viewer").classList.remove("on");
      case "viewer-share": return i && viewerDoc && sharePDF(i, viewerDoc.kind, viewerDoc.lang);
      case "dup": return i && openForm(null, i);
      case "del":
        if (i && await confirmSheet("تنحذف الفاتورة " + "CUBE-INV-" + i.no + " من الجوال. ما ترجع إلا من نسخة احتياطية.", "حذف الفاتورة")) {
          S.invoices = S.invoices.filter((x) => x.id !== i.id); save(); back(); toast("انحذفت");
        }
        return;
      case "pk-cancel": return endPick(null);
      case "pk-done": return pickDone();
      case "pk-list": return renderPick(false);
      case "import": return $("#importFile").click();
      case "export": return doExport();
      case "client-done": editClientId = null; save(); return renderSettings();
      case "client-del":
        S.clients = S.clients.filter((c) => c.id !== editClientId); editClientId = null; save(); return renderSettings();
    }
  });

  document.addEventListener("input", (e) => {
    if (e.target.matches && e.target.matches("[data-pks]") && pk) { pk.q = e.target.value; renderPickList(); return; }
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    if (k.startsWith("co.")) { S.company[k.slice(3)] = e.target.value; save(); return; }
    if (k.startsWith("cl.")) { const c = client(editClientId); if (c) { c[k.slice(3)] = e.target.value; save(); } return; }
    if (!draft) return;
    if (e.target.type === "checkbox") return;
    setDraft(k, e.target.value);
    if (k === "workDate") { const el = $("#f-no"); if (el) el.textContent = previewNo(); }
    if (k === "amount") { updateTotal(); const c = toNum(e.target.value); $$("#f-body [data-amt]").forEach((b) => b.classList.toggle("on", +b.dataset.amt === c)); }
  });
  document.addEventListener("change", (e) => {
    const t = e.target;
    if (t.id === "d-paid") {
      const i = inv(cur.id); if (!i) return;
      i.status = t.checked ? "paid" : "open"; i.paidAt = t.checked ? (i.paidAt || todayISO()) : ""; i.updatedAt = nowISO();
      save(); renderDetail(); toast(t.checked ? "تم الدفع — انختمت الفاتورة" : "رجعت: ما دفع");
      return;
    }
    if (t.id === "d-paidAt") { const i = inv(cur.id); if (i && t.value) { i.paidAt = t.value; i.updatedAt = nowISO(); save(); renderDetail(); } return; }
    if (t.id === "importFile") { const f = t.files && t.files[0]; t.value = ""; if (f) doImport(f); return; }
    const k = t.dataset && t.dataset.k;
    if (draft && (k === "clientId" || k === "english")) {
      setDraft(k, k === "english" ? t.checked : t.value);
      renderForm();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && pk && e.target.matches && e.target.matches("input[data-pkf]")) { e.preventDefault(); pickDone(); }
    if (e.key === "Escape" && pk) endPick(null);
  });
  $("#v-home .scroll").addEventListener("scroll", (e) => { $("#v-home .nav").classList.toggle("solid", e.target.scrollTop > 38); }, { passive: true });
  $("#d-body").addEventListener("scroll", (e) => { $("#v-detail .nav").classList.toggle("solid", e.target.scrollTop > 4); }, { passive: true });
  window.addEventListener("resize", () => { if (cur.view === "detail") renderDetail(); });

  /* ---------- start ---------- */
  $("#v-detail").hidden = true;
  ["#sh-form", "#sh-settings", "#sh-pick", "#viewer"].forEach((s) => { $(s).inert = true; });
  const standalone = window.navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $("#install").hidden = false;
  ["img/brand-ar.png", "img/brand-en.png"].forEach((src) => { const im = new Image(); im.src = src; });
  fontLoads();
  renderHome();
  loadZain().then(() => { if (cur.view === "detail") renderDetail(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    const hadOld = !!navigator.serviceWorker.controller; // a newer version took over: show it straight away
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadOld && !pk && !$$(".sheet.on").length) location.reload(); });
    navigator.serviceWorker.register("sw.js").then((r) => r.update()).catch(() => {});
  }
})();
