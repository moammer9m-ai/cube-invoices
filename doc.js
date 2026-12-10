/* Builds the A4 invoice / quotation HTML from an invoice record.
   Rules kept from the Mac documents: total only (no line prices), no VAT line,
   no signature image (printed name only), number = work date, plain file names. */
(function () {
  "use strict";
  const MONTHS_AR = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
  const MONTHS_EN = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const parseISO = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  const toISO = (dt) => dt.getFullYear() + "-" + String(dt.getMonth() + 1).padStart(2, "0") + "-" + String(dt.getDate()).padStart(2, "0");

  function fmtDate(iso, lang, upper) {
    if (!iso) return "";
    const d = parseISO(iso);
    if (lang === "ar") return d.getDate() + " " + MONTHS_AR[d.getMonth()] + " " + d.getFullYear();
    const s = d.getDate() + " " + MONTHS_EN[d.getMonth()] + " " + d.getFullYear();
    return upper ? s.toUpperCase() : s;
  }
  const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + n); return toISO(d); };

  // money is kept in baisa (integers) so 447.5 never becomes 447.49999
  const baisa = (x) => Math.round(Number(x || 0) * 1000);
  const fmt3 = (b) => { const neg = b < 0; b = Math.abs(b); const r = Math.floor(b / 1000), f = b % 1000;
    return (neg ? "−" : "") + r.toLocaleString("en-US") + "." + String(f).padStart(3, "0"); };
  const OMR = '<svg class="omr" viewBox="0 0 741.36 415.06" aria-hidden="true"><use href="#omr"/></svg>';
  const money = (b) => '<b dir="ltr">' + (b < 0 ? "−" : "") + OMR + fmt3(Math.abs(b)) + "</b>";

  const total = (inv) => baisa(inv.amount) - baisa(inv.discount);
  const docNo = (inv, kind) => "CUBE-" + (kind === "quotation" ? "QT" : "INV") + "-" + inv.no;
  const hasEnglish = (inv) => !!(inv.titleEn && (inv.items || []).length && inv.items.every((i) => (i.tEn || "").trim()));

  function fileName(inv, client, kind, lang) {
    const who = ((client && client.en) || "").replace(/[\\/:*?"<>|_]+/g, " ").replace(/\s+/g, " ").trim();
    return ["CUBE", kind === "quotation" ? "Quotation" : "Invoice", inv.no, who].filter(Boolean).join(" ") + (lang === "ar" ? " Arabic" : "");
  }

  function countWord(n, lang) {
    if (lang === "en") return n === 1 ? "1 item" : n + " items";
    if (n === 1) return "بند واحد";
    if (n === 2) return "بندان";
    return n + (n <= 10 ? " بنود" : " بنداً");
  }
  const dot = (s) => { s = String(s || "").trim(); return s && !/[.!؟?…]$/.test(s) ? s + "." : s; };

  const T = {
    ar: {
      inv: { top: "فاتورة رسمية", h1: "فاتورة", no: "رقم الفاتورة", sec: "البنود", h2: "تفاصيل الفاتورة" },
      qt: { top: "عرض سعر رسمي", h1: "عرض سعر", no: "رقم المرجع", sec: "نطاق العمل", h2: "ما يشمله العرض" },
      issue: "تاريخ الإصدار", due: "تاريخ الاستحقاق", onReceipt: "عند الاستلام", work: "تاريخ التنفيذ", valid: "صالح حتى",
      billed: "مفوتر إلى", prepared: "مقدَّم إلى", qref: "مرجع العرض", approved: "المعتمد من العميل",
      items: "البنود", perQuote: "حسب العرض", inScope: "ضمن العرض", currency: "العملة", omr: "ريال عُماني",
      bankHead: "بيانات التحويل البنكي", accName: "اسم الحساب", bank: "البنك", accNo: "رقم الحساب",
      payHead: "الدفع", costHead: "التكلفة", value: "قيمة العمل", discount: "خصم", totalDue: "الإجمالي المستحق",
      once: ["دفعة واحدة", "عند التسليم"], adv: ["دفعة مقدّمة", "عند اعتماد العرض"], fin: ["الدفعة الثانية", "عند التسليم"],
      forC: "عن — ", nameTitle: "الاسم والصفة", sigDate: "التوقيع والتاريخ", cube: "مكعب",
      thanks: "شكراً لتعاملكم مع مكعب.", approve: (d) => "اعتماد العرض يبدأ التنفيذ. صالح حتى " + d + ".",
      paid: "تم الدفع", cr: "السجل التجاري ",
    },
    en: {
      inv: { top: "Official Invoice", h1: "Invoice", no: "Invoice No.", sec: "Line items", h2: "Invoice details" },
      qt: { top: "Official Quotation", h1: "Quotation", no: "Ref. No.", sec: "Scope of work", h2: "What's included" },
      issue: "Issue Date", due: "Due Date", onReceipt: "On receipt", work: "Service Date", valid: "Valid Until",
      billed: "Billed to", prepared: "Prepared for", qref: "Quotation ref.", approved: "Approved by the client",
      items: "Items", perQuote: "As quoted", inScope: "In this quotation", currency: "Currency", omr: "Omani Rial",
      bankHead: "Bank transfer details", accName: "Account name", bank: "Bank", accNo: "Account no.",
      payHead: "Payment", costHead: "Investment", value: "Value of work", discount: "Discount", totalDue: "Total payable",
      once: ["Single payment", "On delivery"], adv: ["Advance payment", "On approval"], fin: ["Final payment", "On delivery"],
      forC: "For — ", nameTitle: "Name & Title", sigDate: "Signature & Date", cube: "CUBE",
      thanks: "Thank you for working with CUBE.", approve: (d) => "Approve this quotation to proceed. Valid until " + d + ".",
      paid: "PAID", cr: "Commercial Registration ",
    },
  };

  function render(inv, client, company, kind, lang, opts) {
    opts = opts || {};
    const t = T[lang], k = kind === "quotation" ? t.qt : t.inv, ar = lang === "ar";
    const co = company || {};
    const cName = ar ? (client && (client.ar || client.en)) : (client && (client.en || client.ar));
    const title = ar ? inv.titleAr : inv.titleEn;
    const note = ar ? inv.noteAr : inv.noteEn;
    const items = (inv.items || []).map((i) => ({ t: ar ? i.tAr : i.tEn, d: ar ? i.dAr : i.dEn }));
    const sum = total(inv), disc = baisa(inv.discount);
    const issue = inv.issueDate || toISO(new Date());
    const validUntil = fmtDate(addDays(issue, 30), lang);
    const z = opts.zain && ar ? " z" : "";
    const parts = [];

    parts.push('<div class="doc' + (opts.zain && ar ? " zain" : "") + '" lang="' + lang + '" dir="' + (ar ? "rtl" : "ltr") + '">');
    parts.push('<header><img class="brandimg" src="img/brand-' + lang + '.png" alt="' + (ar ? "مكعب" : "CUBE") + '">' +
      '<div class="org"><b>' + esc(ar ? co.nameAr : co.nameEn) + "</b>" +
      (co.cr ? "<span>" + t.cr + esc(co.cr) + "</span>" : "") +
      "<span>" + esc(ar ? co.cityAr : co.cityEn) + "</span></div></header>");
    parts.push('<div class="rules"><i></i><u></u></div>');

    // title + meta
    const meta = kind === "quotation"
      ? [[k.no, '<b dir="ltr">' + docNo(inv, kind) + "</b>"], [t.issue, "<b>" + fmtDate(issue, lang) + "</b>"], [t.valid, "<b>" + validUntil + "</b>"]]
      : [[k.no, '<b dir="ltr">' + docNo(inv, kind) + "</b>"], [t.issue, "<b>" + fmtDate(issue, lang) + "</b>"],
         [t.due, "<b>" + t.onReceipt + "</b>"], [t.work, "<b>" + fmtDate(inv.workDate, lang) + "</b>"]];
    parts.push('<div class="title"><div><div class="lbl acc">' + k.top + '</div><h1 class="g' + z + '">' + k.h1 + "<em>.</em></h1>" +
      (title ? "<p>" + esc(dot(title)) + "</p>" : "") + '</div><div class="meta">' +
      meta.map((m) => '<div><span class="lbl">' + m[0] + "</span>" + m[1] + "</div>").join("") + "</div></div>");

    // facts
    const vat = client && client.vatin ? '<span dir="ltr">VATIN ' + esc(client.vatin) + "</span>" : (client && client.attn ? "<span>" + esc(client.attn) + "</span>" : "");
    const facts = kind === "quotation"
      ? [[t.prepared, "<b>" + esc(cName) + "</b>" + (client && client.attn ? "<span>" + esc(client.attn) + "</span>" : "")],
         [t.work, "<b>" + fmtDate(inv.workDate, lang) + "</b>"],
         [t.items, "<b>" + countWord(items.length, lang) + "</b><span>" + t.inScope + "</span>"],
         [t.currency, "<b>" + t.omr + "</b><span>OMR</span>"]]
      : [[t.billed, "<b>" + esc(cName) + "</b>" + vat],
         [t.qref, '<b dir="ltr">' + docNo(inv, "quotation") + "</b><span>" + t.approved + "</span>"],
         [t.items, "<b>" + countWord(items.length, lang) + "</b><span>" + t.perQuote + "</span>"],
         [t.currency, "<b>" + t.omr + "</b><span>OMR</span>"]];
    parts.push('<div class="facts">' + facts.map((f) => '<div><span class="lbl">' + f[0] + "</span>" + f[1] + "</div>").join("") + "</div>");

    // items
    parts.push('<div class="sec"><div class="lbl acc">' + k.sec + '</div><h2 class="g' + z + '">' + k.h2 + '</h2><div class="items">' +
      items.map((it, i) => '<div class="it"><div class="n num">' + String(i + 1).padStart(2, "0") + "</div><div><b>" + esc(it.t) + "</b>" +
        (it.d ? "<p>" + esc(it.d) + "</p>" : "") + "</div></div>").join("") + "</div></div>");

    // money
    let left;
    if (kind === "quotation") {
      const rows = inv.payPlan === "half"
        ? [["50%", t.adv, Math.round(sum / 2)], ["50%", t.fin, sum - Math.round(sum / 2)]]
        : [["100%", t.once, sum]];
      left = '<div class="pay"><div class="lbl acc">' + t.payHead + '</div><div style="height:6px"></div>' +
        rows.map((r) => '<div class="prow"><div class="p num">' + r[0] + "</div><div><b>" + r[1][0] + "</b><span>" + r[1][1] +
          '</span></div><div class="amt">' + money(r[2]) + "</div></div>").join("") + "</div>";
    } else {
      left = '<div class="pay"><div class="lbl acc">' + t.bankHead + '</div><div class="bank">' +
        (co.accName ? '<div class="r"><span>' + t.accName + '</span><b dir="ltr">' + esc(co.accName) + "</b></div>" : "") +
        (co.bank ? '<div class="r"><span>' + t.bank + '</span><b dir="ltr">' + esc(co.bank) + "</b></div>" : "") +
        (co.accNo ? '<div class="r"><span>' + t.accNo + '</span><b dir="ltr">' + esc(co.accNo) + "</b></div>" : "") + "</div>" +
        (inv.status === "paid" && inv.paidAt ? '<div class="paid"><b>' + t.paid + "</b><span>" + fmtDate(inv.paidAt, lang, !ar) + "</span></div>" : "") +
        "</div>";
    }
    const right = '<div class="tot"><div class="lbl acc">' + t.costHead + '</div><div style="height:6px"></div>' +
      '<div class="line"><span>' + t.value + "</span>" + money(baisa(inv.amount)) + "</div>" +
      (disc > 0 ? '<div class="line disc"><span>' + t.discount + "</span>" + money(-disc) + "</div>" : "") +
      '<div class="band"><div><span class="lbl' + z + '">' + t.totalDue + '</span></div><div class="v" dir="ltr">' + OMR + fmt3(sum) + "</div></div></div>";
    parts.push('<div class="money">' + left + right + "</div>");

    if (note && note.trim()) parts.push('<div class="notes"><p>' + esc(note.trim()) + "</p></div>");

    if (kind === "quotation") {
      parts.push('<div class="sign"><div><div class="who">' + t.forC + esc(cName) + '</div><div class="l"></div><div class="c">' + t.nameTitle +
        '</div><div class="l"></div><div class="c">' + t.sigDate + '</div></div><div><div class="who">' + t.forC + t.cube +
        '</div><div class="l filled"><span class="nm">' + esc(ar ? co.signAr : co.signEn) + '</span></div><div class="c">' + t.nameTitle +
        '</div><div class="l"></div><div class="c">' + t.sigDate + "</div></div></div>");
    }
    const contact = [co.insta, co.email].filter(Boolean).map(esc).join(" · ") + (co.phone ? " · <b>" + esc(co.phone) + "</b>" : "");
    parts.push('<footer class="' + (kind === "quotation" ? "" : "end") + '"><span dir="ltr">' + contact + "</span><span>" +
      (kind === "quotation" ? t.approve(validUntil) : t.thanks) + "</span></footer>");
    parts.push("</div>");
    return parts.join("");
  }

  window.CubeDoc = { render, fileName, docNo, fmtDate, fmt3, baisa, total, toISO, parseISO, addDays, hasEnglish, esc, OMR };
})();
