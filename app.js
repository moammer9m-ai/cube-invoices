/* فواتير مكعب — a small home-screen app for Cube's invoices.
   Everything is stored on the phone (localStorage); a backup file moves it anywhere. */
(function () {
  "use strict";
  const D = window.CubeDoc;
  const KEY = "cube-invoices-v1", ZKEY = "cube-invoices-zain", VERSION = "1.0";
  const MONTHS = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const DEF_COMPANY = {
    nameAr: "شركة بُعد للتجارة والأعمال", nameEn: "BOAD Trade & Business SPC", cr: "1590517",
    cityAr: "مسقط · سلطنة عُمان", cityEn: "Muscat · Sultanate of Oman",
    phone: "+968 7747 7431", email: "cubecre1@gmail.com", insta: "cube.cre",
    bank: "", accName: "", accNo: "", signAr: "معمر موسى البطاشي", signEn: "Maamar Moosa Albattashi",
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
      "</div></div>" +
      (docs ? '<div class="group"><div class="gh">الفاتورة</div><div class="thumb-wrap"><div class="thumb" id="d-thumb" data-act="view"></div><small>اضغط للتكبير</small>' +
        '<div class="warn" id="d-warn" hidden>الكلام أطول من صفحة وحدة. اختصر التفاصيل شوي عشان ما ينقص شي من الملف.</div></div></div>' : "") +
      '<div class="group btns two"><button class="btn plain" data-act="dup">نسخة جديدة</button><button class="btn danger" data-act="del">حذف</button></div>' +
      '<div class="foot-space"></div>';
    if (docs) {
      const box = $("#d-thumb");
      const r = scaleInto(box, D.render(i, c, S.company, "invoice", cur.lang, { zain: zainOK }));
      overflowCheck(r.doc, $("#d-warn"));
      requestAnimationFrame(r.fit);
    }
  }
  const ICON_SHARE = '<svg viewBox="0 0 24 24"><path d="M12 3v12M8 7l4-4 4 4M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/></svg>';

  /* ---------- PDF (print sheet → share) ---------- */
  function sharePDF(i, kind, lang) {
    const c = client(i.clientId);
    const area = $("#print");
    area.innerHTML = D.render(i, c, S.company, kind, lang, { zain: zainOK });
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
    requestAnimationFrame(() => { const r = scaleInto(body.firstElementChild, D.render(i, c, S.company, kind, cur.lang, { zain: zainOK })); requestAnimationFrame(r.fit); });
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
    return '<label class="field">' + (opts.area ? "<textarea" + attrs + ">" + esc(val) + "</textarea>" : '<input type="' + (opts.type || "text") + '"' + attrs + ' value="' + esc(val) + '">') +
      (opts.lab ? '<span class="lab">' + esc(opts.lab) + "</span>" : "") + "</label>";
  }
  function renderForm() {
    const d = draft;
    const opts = S.clients.slice().sort((a, b) => clientName(a).localeCompare(clientName(b), "ar"))
      .map((c) => '<option value="' + esc(c.id) + '"' + (c.id === d.clientId ? " selected" : "") + ">" + esc(clientName(c)) + "</option>").join("");
    const keepNo = previewNo();
    $("#f-body").innerHTML =
      '<div class="fgroup"><div class="gh">العميل</div><div class="card"><label class="field"><select data-k="clientId">' +
      (d.clientId === "" ? '<option value="" selected disabled>اختر العميل</option>' : "") + opts +
      '<option value="__new"' + (d.clientId === "__new" ? " selected" : "") + ">＋ عميل جديد</option></select></label>" +
      (d.clientId === "__new"
        ? fieldHTML("nc.ar", d.newClient.ar, "اسم العميل بالعربي") + fieldHTML("nc.en", d.newClient.en, "Client name in English", { ltr: true, auto: "words" }) +
          fieldHTML("nc.vatin", d.newClient.vatin, "الرقم الضريبي للعميل (إذا عنده)", { ltr: true, auto: "characters" })
        : "") +
      "</div>" + (d.clientId === "__new" ? '<div class="gf">الاسم الإنجليزي يدخل في اسم ملف الـPDF.</div>' : "") + "</div>" +

      '<div class="fgroup"><div class="gh">العمل</div><div class="card">' +
      fieldHTML("titleAr", d.titleAr, "وصف قصير للعمل") +
      '<label class="field"><input type="date" data-k="workDate" value="' + esc(d.workDate) + '"><span class="lab">تاريخ التنفيذ</span></label>' +
      '</div><div class="gf" id="f-no" dir="ltr" style="text-align:right">' + esc(keepNo) + "</div></div>" +

      '<div class="fgroup"><div class="gh"><span>البنود</span><span>بدون أسعار، الإجمالي بس</span></div>' +
      d.items.map((it, n) =>
        '<div class="item-card"><div class="ih"><span>بند ' + (n + 1) + "</span>" + (d.items.length > 1 ? '<button data-rm="' + n + '">حذف</button>' : "") + "</div>" +
        fieldHTML("it." + n + ".tAr", it.tAr, "عنوان البند") + fieldHTML("it." + n + ".dAr", it.dAr, "التفاصيل (اختياري)", { area: true }) +
        (d.english ? '<div class="en">' + fieldHTML("it." + n + ".tEn", it.tEn, "Item title", { ltr: true }) +
          fieldHTML("it." + n + ".dEn", it.dEn, "Details (optional)", { ltr: true, area: true }) + "</div>" : "") +
        "</div>").join("") +
      '<button class="add" data-act="add-item"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>بند</button></div>' +

      '<div class="fgroup"><div class="gh">المبلغ</div><div class="card"><label class="field money-in"><input data-k="amount" inputmode="decimal" placeholder="0" value="' + esc(d.amount) +
      '"><svg class="omr" viewBox="0 0 741.36 415.06"><use href="#omr"/></svg></label>' +
      fieldHTML("discount", d.discount, "خصم (اختياري)", { mode: "decimal", ltr: true }) + "</div>" +
      '<div class="gf" id="f-total"></div></div>' +

      '<div class="fgroup"><div class="gh">الدفع في عرض السعر</div><div class="seg" id="f-plan" style="margin:0;grid-template-columns:1fr 1fr"><button data-plan="once" class="' + (d.payPlan !== "half" ? "on" : "") +
      '">دفعة وحدة</button><button data-plan="half" class="' + (d.payPlan === "half" ? "on" : "") + '">نص مقدّم ونص بعدين</button></div></div>' +

      '<div class="fgroup"><div class="gh">ملاحظة (اختياري)</div><div class="card">' + fieldHTML("noteAr", d.noteAr, "تطلع تحت المبلغ في الملف", { area: true }) +
      (d.english ? fieldHTML("noteEn", d.noteEn, "Note in English", { ltr: true, area: true }) : "") + "</div></div>" +

      '<div class="fgroup"><div class="toggle-row"><span>نسخة إنجليزية</span><label class="switch"><input type="checkbox" data-k="english"' + (d.english ? " checked" : "") +
      "><i></i></label></div>" +
      (d.english ? '<div class="card" style="margin-top:10px">' + fieldHTML("titleEn", d.titleEn, "Short description of the work", { ltr: true }) + "</div>" +
        '<div class="gf">اكتب عنوان كل بند بالإنجليزي في بطاقته فوق.</div>' : '<div class="gf">فعّلها إذا العميل يبغى الفاتورة بالإنجليزي.</div>') + "</div>";
    updateTotal();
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
    });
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
    const f = (k, ph, o) => fieldHTML("co." + k, co[k] || "", ph, o);
    const used = new Set(S.invoices.map((i) => i.clientId));
    $("#st-body").innerHTML =
      '<div class="fgroup"><div class="gh">الحساب البنكي — يطلع في الفاتورة</div><div class="card">' +
      f("accName", "اسم الحساب", { ltr: true, auto: "characters" }) + f("bank", "البنك", { ltr: true, auto: "characters" }) + f("accNo", "رقم الحساب", { ltr: true, mode: "numeric" }) +
      "</div>" + (co.accNo ? "" : '<div class="gf">فاضي؟ استورد ملف بيانات مكعب تحت، أو اكتبه بنفسك.</div>') + "</div>" +
      '<div class="fgroup"><div class="gh">العملاء</div><div class="card">' +
      (S.clients.length ? S.clients.slice().sort((a, b) => clientName(a).localeCompare(clientName(b), "ar")).map((c) =>
        editClientId === c.id
          ? '<div class="client-new">' + fieldHTML("cl.ar", c.ar || "", "الاسم بالعربي") + fieldHTML("cl.en", c.en || "", "Name in English", { ltr: true }) +
            fieldHTML("cl.vatin", c.vatin || "", "الرقم الضريبي (اختياري)", { ltr: true }) +
            '<div class="btns two" style="padding:8px 16px 12px"><button class="btn soft" data-act="client-done">تم</button>' +
            (used.has(c.id) ? '<button class="btn danger" disabled>عليه فواتير</button>' : '<button class="btn danger" data-act="client-del">حذف</button>') + "</div></div>"
          : '<button class="st-client" data-client="' + esc(c.id) + '"><span>' + esc(clientName(c)) + '</span><span class="chev">‹</span><small dir="ltr" style="text-align:right">' +
            esc(c.en || "— بدون اسم إنجليزي") + (c.vatin ? " · " + esc(c.vatin) : "") + "</small></button>").join("")
        : '<div class="cell"><span class="k" style="color:var(--fg2)">العملاء ينضافون من «فاتورة جديدة».</span></div>') +
      "</div></div>" +
      '<div class="fgroup"><div class="gh">بيانات الشركة في الملف</div><div class="card">' +
      f("nameAr", "اسم الشركة بالعربي") + f("nameEn", "Company name", { ltr: true }) + f("cr", "السجل التجاري", { ltr: true, mode: "numeric" }) +
      f("cityAr", "المدينة بالعربي") + f("cityEn", "City", { ltr: true }) + f("phone", "الهاتف", { ltr: true, mode: "tel" }) +
      f("email", "الإيميل", { ltr: true, type: "email" }) + f("insta", "إنستقرام", { ltr: true }) +
      f("signAr", "اسم المفوّض بالعربي") + f("signEn", "Authorised name", { ltr: true }) +
      '</div><div class="gf">الاسم يطلع مطبوع في عرض السعر بس، بدون توقيع.</div></div>' +
      '<div class="fgroup"><div class="gh">البيانات</div><div class="btns"><button class="btn plain" data-act="import">استورد ملف</button>' +
      '<button class="btn plain" data-act="export">نسخة احتياطية</button></div>' +
      '<div class="gf">كل الفواتير محفوظة في هالجوال بس. النسخة الاحتياطية ملف واحد تحفظه في «الملفات» أو ترسله للماك، وترجّعه من «استورد ملف».</div></div>' +
      '<div class="about">فواتير مكعب · الإصدار ' + VERSION + "<br>" + countInv(S.invoices.length) + " · " + S.clients.length + " عميل" + (zainOK ? " · خط زين" : "") + "</div>";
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
    const a = t.closest("[data-act]"); if (!a) { if (t.id === "scrim" && $("#sh-settings").classList.contains("on")) closeSheet("#sh-settings"); return; }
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
      case "import": return $("#importFile").click();
      case "export": return doExport();
      case "client-done": editClientId = null; save(); return renderSettings();
      case "client-del":
        S.clients = S.clients.filter((c) => c.id !== editClientId); editClientId = null; save(); return renderSettings();
    }
  });

  document.addEventListener("input", (e) => {
    const k = e.target.dataset && e.target.dataset.k; if (!k) return;
    if (k.startsWith("co.")) { S.company[k.slice(3)] = e.target.value; save(); return; }
    if (k.startsWith("cl.")) { const c = client(editClientId); if (c) { c[k.slice(3)] = e.target.value; save(); } return; }
    if (!draft) return;
    if (e.target.type === "checkbox") return;
    setDraft(k, e.target.value);
    if (k === "workDate") { const el = $("#f-no"); if (el) el.textContent = previewNo(); }
    if (k === "discount" || k === "amount") updateTotal();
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

  $("#v-home .scroll").addEventListener("scroll", (e) => { $("#v-home .nav").classList.toggle("solid", e.target.scrollTop > 38); }, { passive: true });
  $("#d-body").addEventListener("scroll", (e) => { $("#v-detail .nav").classList.toggle("solid", e.target.scrollTop > 4); }, { passive: true });
  window.addEventListener("resize", () => { if (cur.view === "detail") renderDetail(); });

  /* ---------- start ---------- */
  $("#v-detail").hidden = true;
  ["#sh-form", "#sh-settings", "#viewer"].forEach((s) => { $(s).inert = true; });
  const standalone = window.navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) $("#install").hidden = false;
  ["img/brand-ar.png", "img/brand-en.png"].forEach((src) => { const im = new Image(); im.src = src; });
  fontLoads();
  renderHome();
  loadZain().then(() => { if (cur.view === "detail") renderDetail(); });
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
