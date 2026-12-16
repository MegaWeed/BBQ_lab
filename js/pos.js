// 点单 / 结账：选桌 → 按分类点菜 → 账单（税、合计）→ 结账存进历史；历史按营业日看当天总账，可复制成文字
(function () {
  "use strict";
  const KEY = "bbq-pos-v1";
  const KEEP_DAYS = 120;
  const CUTOFF = Number(window.DAY_CUTOFF_HOUR ?? 5);
  const TAX = Object.assign({ gst: 0.05, pstAlc: 0.10 }, window.TAX || {});
  const PAYS = window.PAY_METHODS || ["刷卡", "现金", "其他"];
  const TABLES = window.TABLES || [];
  const MENU = window.MENU || [];
  const PRINTERS = window.PRINTERS || [];
  const CAN_PRINT = PRINTERS.length > 0;

  // ---------- 菜单展开成一维 ----------
  const cents = (p) => Math.round(Number(p) * 100);
  const ITEMS = [];
  MENU.forEach((g) => (g.sections || []).forEach((s) => (s.items || []).forEach((it) => {
    ITEMS.push({ name: it.name, p: cents(it.price || 0), a: !!(it.alc ?? s.alc), ask: !!it.ask, nk: !!it.noKitchen, cu: !!it.custom, pr: it.printers || null, opts: it.opts || null, op: it.optPrice || null, group: g.group, sec: s.name, aliases: [g.group + s.name] });
  })));
  const prep = () => { if (window.Fuzzy) Fuzzy.prepare(ITEMS); };
  prep();

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // ---------- 存储：{ open: { 桌号: { items: [{n,o,p,a,q}], note, t0 } }, days: { "YYYY-MM-DD": [账单] } } ----------
  let DB;
  function load() {
    try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { DB = {}; }
    DB.open = DB.open || {}; DB.days = DB.days || {};
    for (const t in DB.open) DB.open[t].u = DB.open[t].u || uid();
  }
  load();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { toast("保存失败：手机存储满了？"); } };
  (function prune() { const ks = Object.keys(DB.days).sort(); while (ks.length > KEEP_DAYS) delete DB.days[ks.shift()]; })();

  // ---------- 工具 ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (c) => (c < 0 ? "-" : "") + "$" + (Math.abs(c) / 100).toFixed(2);
  const pad = (n) => String(n).padStart(2, "0");
  const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const bizDay = (t) => dkey(new Date(new Date(t).getTime() - CUTOFF * 3600e3));
  const hhmm = (t) => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const WK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const fmtDay = (k) => { const [y, m, d] = k.split("-").map(Number); const dt = new Date(y, m - 1, d); return `${m}月${d}日 ${WK[dt.getDay()]}`; };
  const shiftDay = (k, n) => { const [y, m, d] = k.split("-").map(Number); return dkey(new Date(y, m - 1, d + n)); };
  const lineName = (l) => l.n + (l.o ? `（${l.o}）` : "");
  const same = (l, it, o) => l.n === it.name && l.p === it.p && (l.o || "") === (o || "");
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 1600); }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
    }
  }
  // 危险操作点两下才生效
  function twoTap(btn, again, fn) {
    if (btn.dataset.armed) { delete btn.dataset.armed; clearTimeout(btn._t); btn.textContent = btn.dataset.label; fn(); return; }
    btn.dataset.label = btn.textContent; btn.dataset.armed = "1"; btn.textContent = again;
    btn._t = setTimeout(() => { delete btn.dataset.armed; btn.textContent = btn.dataset.label; }, 3000);
  }

  // ---------- 计算 ----------
  function calc(items) {
    let sub = 0, alc = 0, n = 0;
    for (const l of items) { const s = l.p * l.q; sub += s; if (l.a) alc += s; n += l.q; }
    const gst = Math.round(sub * TAX.gst), pst = Math.round(alc * TAX.pstAlc);
    return { sub, alc, gst, pst, total: sub + gst + pst, n };
  }
  const pct = (r) => `${Math.round(r * 1000) / 10}%`;
  function sumRows(c) {
    return `<div class="ps-row"><span>小计</span><b>${money(c.sub)}</b></div>
      <div class="ps-row"><span>GST ${pct(TAX.gst)}</span><b>${money(c.gst)}</b></div>
      ${c.pst ? `<div class="ps-row"><span>PST ${pct(TAX.pstAlc)}（酒水 ${money(c.alc)}）</span><b>${money(c.pst)}</b></div>` : ""}
      <div class="ps-row total"><span>合计</span><b>${money(c.total)}</b></div>`;
  }
  function billText(b) {
    const c = calc(b.items);
    let out = `${b.no ? "#" + b.no + " " : ""}桌号 ${b.t}　${b.t0 ? hhmm(b.t0) + "–" : ""}${b.t1 ? hhmm(b.t1) : "未结账"}${b.pay ? "　" + b.pay : ""}\n`;
    for (const l of b.items) if (l.q) out += `  ${lineName(l)}${l.a ? "[酒]" : ""} ×${l.q}  @${(l.p / 100).toFixed(2)} = ${(l.p * l.q / 100).toFixed(2)}\n`;
    if (b.note) out += `  备注：${b.note}\n`;
    out += `  小计 ${money(c.sub)}　GST ${money(c.gst)}${c.pst ? "　PST(酒水) " + money(c.pst) : ""}　合计 ${money(c.total)}\n`;
    return out;
  }

  // ---------- 视图切换（用网址 # 记住当前桌，手机返回键可回到桌台） ----------
  let cur = null; // 当前桌号
  const validTable = (t) => TABLES.some((g) => t.startsWith(g.g) && +t.slice(g.g.length) >= 1 && +t.slice(g.g.length) <= g.n);
  function route() {
    const t = decodeURIComponent(location.hash.slice(1));
    cur = t && validTable(t) ? t : null;
    $("#vTables").classList.toggle("on", !cur);
    $("#vOrder").classList.toggle("on", !!cur);
    $("#cart").classList.remove("open");
    closeModals();
    if (cur) { query = ""; $("#q").value = ""; $("#qClear").hidden = true; renderOrder(); } else renderTables();
  }
  const go = (t) => { location.hash = t ? encodeURIComponent(t) : ""; };

  // ---------- 桌台 ----------
  function renderTables() {
    let h = "";
    for (const g of TABLES) {
      h += `<div class="ps-tg"><h3>${esc(g.label || g.g + " 区")}</h3><div class="ps-tgrid">`;
      for (let i = 1; i <= g.n; i++) {
        const t = g.g + i; const o = DB.open[t];
        if (o && o.items.length) {
          const c = calc(o.items);
          h += `<button class="ps-t busy" data-t="${esc(t)}"><b>${esc(t)}</b><span>${money(c.total)}</span><small>${c.n} 份 · ${hhmm(o.t0)}</small></button>`;
        } else h += `<button class="ps-t" data-t="${esc(t)}"><b>${esc(t)}</b><small>空桌</small></button>`;
      }
      h += `</div></div>`;
    }
    const today = DB.days[bizDay(Date.now())] || [];
    const tt = today.reduce((s, b) => s + calc(b.items).total, 0);
    h += `<div class="hint ps-today">今天已结账 ${today.length} 单，合计 ${money(tt)}</div>`;
    if (CAN_PRINT) h += `<button id="printQr" class="ghost ps-qrbtn">打印网站二维码</button>`;
    $("#tables").innerHTML = h;
  }
  $("#tables").addEventListener("click", (e) => { if (e.target.closest("#printQr")) { printQr(); return; } const b = e.target.closest("[data-t]"); if (b) go(b.dataset.t); });
  $("#backTables").addEventListener("click", () => go(""));

  // ---------- 点菜 ----------
  let curGroup = MENU[0] ? MENU[0].group : "";
  let query = "";
  const order = () => DB.open[cur];
  function ensure() { return (DB.open[cur] = DB.open[cur] || { u: uid(), items: [], note: "", t0: new Date().toISOString() }); }
  function countOf(it) { const o = order(); if (!o) return 0; return o.items.reduce((s, l) => s + (l.n === it.name && (it.ask || it.op || l.p === it.p) ? l.q : 0), 0); }
  function itemBtn(it, idx) {
    const n = countOf(it);
    return `<button class="ps-item ${n ? "has" : ""}" data-i="${idx}">
      <span class="nm">${esc(it.name)}${it.opts ? `<small>选口味</small>` : ""}${query ? `<small>${esc(it.group)} · ${esc(it.sec)}</small>` : ""}</span>
      <span class="pr">${it.cu ? "自己填名称和价格" : it.ask ? "自己填价格" : it.op ? money(Math.min(...Object.values(it.op).map(cents))) + " 起" : money(it.p)}</span>${n ? `<span class="ct">${n}</span>` : ""}</button>`;
  }
  function renderGroups() {
    const h = MENU.map((g) => `<button class="chip ${g.group === curGroup && !query ? "on" : ""}" data-g="${esc(g.group)}">${esc(g.group)}</button>`).join("");
    $("#groups").innerHTML = h;
    $("#side").innerHTML = MENU.map((g) => `<button class="${g.group === curGroup && !query ? "on" : ""}" data-g="${esc(g.group)}">${esc(g.group)}</button>`).join("");
  }
  function renderMenu(keepScroll) {
    const m = $("#menu"); const st = m.scrollTop;
    let h = "";
    if (query) {
      const res = window.Fuzzy ? Fuzzy.search(ITEMS, query) || [] : ITEMS.filter((x) => x.name.includes(query));
      h = res.length ? `<div class="ps-grid">${res.map((it) => itemBtn(it, ITEMS.indexOf(it))).join("")}</div>` : `<div class="ps-none">没找到「${esc(query)}」<br><button id="addCustom2" class="ghost">临时加一项</button></div>`;
    } else {
      const g = MENU.find((x) => x.group === curGroup) || MENU[0];
      for (const s of g.sections) {
        h += `<h4 class="ps-sec">${esc(s.name)}${s.alc ? `<small>酒水 +PST</small>` : ""}</h4><div class="ps-grid">`;
        ITEMS.forEach((it, i) => { if (it.group === g.group && it.sec === s.name) h += itemBtn(it, i); });
        h += `</div>`;
      }
    }
    m.innerHTML = h;
    m.scrollTop = keepScroll ? st : 0;
  }
  function renderOrder() {
    $("#tblName").textContent = cur;
    renderGroups(); renderMenu(); renderCart();
  }
  function pickGroup(g) { curGroup = g; query = ""; $("#q").value = ""; $("#qClear").hidden = true; renderGroups(); renderMenu(); }
  $("#groups").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) pickGroup(b.dataset.g); });
  $("#side").addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) pickGroup(b.dataset.g); });
  $("#q").addEventListener("input", (e) => { query = e.target.value.trim(); $("#qClear").hidden = !e.target.value; renderGroups(); renderMenu(); });
  $("#qClear").addEventListener("click", () => { $("#q").value = ""; query = ""; $("#qClear").hidden = true; renderGroups(); renderMenu(); $("#q").focus(); });

  function addItem(it, o) {
    const od = ensure();
    const l = od.items.find((x) => same(x, it, o));
    if (l) l.q++; else od.items.push({ n: it.name, o: o || "", p: it.p, a: it.a, q: 1, g: it.group || "", ...(it.nk ? { nk: 1 } : {}) });
    save(); renderMenu(true); renderCart();
    toast(`+1 ${it.name}${o ? "（" + o + "）" : ""}`);
    const bar = $("#cartBar"); bar.classList.remove("bump"); void bar.offsetWidth; bar.classList.add("bump");
  }
  let optItem = null;
  $("#menu").addEventListener("click", (e) => {
    if (e.target.closest("#addCustom2")) { openCustom(query); return; }
    const b = e.target.closest("[data-i]"); if (!b) return;
    const it = ITEMS[+b.dataset.i];
    if (it.cu) { openCustom(""); return; }
    if (it.ask) { openCustom(it.name, it); return; }
    if (it.opts) {
      optItem = it; $("#optName").textContent = it.op ? it.name : `${it.name}  ${money(it.p)}`;
      $("#optList").innerHTML = it.opts.map((o) => `<button class="qk" data-o="${esc(o)}">${esc(o)}${it.op && it.op[o] != null ? `<br><small>${money(cents(it.op[o]))}</small>` : ""}</button>`).join("");
      $("#optModal").hidden = false;
    } else addItem(it);
  });
  $("#optList").addEventListener("click", (e) => { const b = e.target.closest("[data-o]"); if (!b || !optItem) return; $("#optModal").hidden = true; const o = b.dataset.o; addItem(optItem.op && optItem.op[o] != null ? { ...optItem, p: cents(optItem.op[o]) } : optItem, o); });

  // ---------- 账单 ----------
  function renderCart() {
    const o = order(); const items = o ? o.items : [];
    const c = calc(items);
    $("#cartTbl").textContent = cur || "";
    let h = "";
    if (!items.length) h += `<div class="ps-none">还没点菜<br><small>点左边的菜就会加到这里</small></div>`;
    items.forEach((l, i) => {
      if (!l.q) { h += `<div class="ps-line gone" data-l="${i}"><div class="nm"><s>${esc(lineName(l))}</s><small>已退 ${l.s} 份 · 点「下单打印」通知厨房</small></div><button class="ps-undo" data-d="1">撤回</button></div>`; return; }
      h += `<div class="ps-line" data-l="${i}">
        <div class="nm">${esc(lineName(l))}${l.a ? `<em>酒</em>` : ""}<small>${money(l.p)} / 份</small></div>
        <div class="mini"><button data-d="-1" aria-label="减一">−</button><span class="q">${l.q}</span><button data-d="1" aria-label="加一">+</button></div>
        <b class="lt">${money(l.p * l.q)}</b><button class="ps-x" data-x aria-label="退掉这道菜">✕</button></div>`;
    });
    h += `<button id="addCustom" class="ps-add">＋ 临时加一项（菜单上没有的）</button>`;
    h += `<textarea id="note" class="note" placeholder="备注：不要辣、打包、折扣说明……">${esc(o ? o.note : "")}</textarea>`;
    if (items.some((l) => l.s) && CAN_PRINT) h += `<button id="reprint" class="ghost ps-clear">重送到厨房（可以勾选菜，标「重送」）</button>`;
    if (items.length) h += `<button id="clearTbl" class="ghost danger ps-clear">清空这桌</button>`;
    $("#cartBody").innerHTML = h;
    $("#cartSum").innerHTML = sumRows(c);
    const live = items.some((l) => l.q > 0);
    $("#payBtn").disabled = !live; $("#copyBill").disabled = !live;
    const pend = kitchenDiff(items).length;
    $("#sendBtn").hidden = !CAN_PRINT; $("#sendBtn").disabled = !pend;
    $("#sendBtn").textContent = pend ? `下单打印 ${pend}` : "已全部下单";
    $("#cartBar").innerHTML = items.length ? `<span>${esc(cur)} · 已点 ${c.n} 份</span><b>${money(c.total)}</b><span class="go">看账单 / 结账 ›</span>` : `<span>${esc(cur || "")} · 还没点菜</span>`;
  }
  $("#cartBody").addEventListener("click", (e) => {
    if (e.target.closest("#addCustom")) { openCustom(""); return; }
    if (e.target.closest("#reprint")) { openResend(); return; }
    const cl = e.target.closest("#clearTbl");
    if (cl) { twoTap(cl, "再点一次清空", () => { delete DB.open[cur]; save(); renderMenu(true); renderCart(); toast("这桌已清空"); }); return; }
    const b = e.target.closest("[data-d],[data-x]"); if (!b) return;
    const o = order(); if (!o) return;
    const i = +b.closest("[data-l]").dataset.l; const l = o.items[i]; if (!l) return;
    if (b.hasAttribute("data-x")) l.q = 0; else if (!l.q && l.s) l.q = l.s; else l.q += +b.dataset.d;
    // 已经送过厨房的菜退掉时先留着（显示「已退」），下单打印时给厨房打一张「退」
    if (l.q <= 0) { l.q = 0; if (!l.s) o.items.splice(i, 1); }
    if (!o.items.length && !o.note) delete DB.open[cur];
    save(); renderMenu(true); renderCart();
  });
  $("#cartBody").addEventListener("input", (e) => {
    if (e.target.id !== "note") return;
    const v = e.target.value;
    if (v) ensure().note = v; else if (order()) { order().note = ""; if (!order().items.length) delete DB.open[cur]; }
    save();
  });
  $("#cartBar").addEventListener("click", () => { $("#cart").classList.add("open"); });
  $("#closeCart").addEventListener("click", () => { $("#cart").classList.remove("open"); });
  $("#copyBill").addEventListener("click", async () => {
    const o = order(); if (!o) return;
    toast((await copyText(`【大川家 账单】\n` + billText({ t: cur, t0: o.t0, items: o.items, note: o.note }) + codeLine({ k: "o", t: cur, ...o }))) ? "已复制，发给另一台手机就能导入" : "复制失败");
  });

  // 临时加一项
  let customTpl = null; // 现填价格的菜（比如开瓶费）
  function openCustom(name, tpl) { customTpl = tpl || null; $("#cAlc").closest("label").hidden = !!tpl; $("#cName").value = name || ""; $("#cPrice").value = ""; $("#cAlc").checked = false; $("#customModal").hidden = false; setTimeout(() => (name ? $("#cPrice") : $("#cName")).focus(), 50); }
  $("#cOk").addEventListener("click", () => {
    const n = $("#cName").value.trim(); const p = cents(String($("#cPrice").value).replace(/[^\d.]/g, ""));
    if (!n) { toast("写一下名称"); return; }
    if (!(p > 0)) { toast("写一下单价"); return; }
    $("#customModal").hidden = true;
    addItem(customTpl ? { ...customTpl, name: n, p } : { name: n, p, a: $("#cAlc").checked });
  });

  // 换桌
  $("#moreBtn").addEventListener("click", () => {
    if (!order()) { toast("这桌还没点菜"); return; }
    let h = "";
    for (const g of TABLES) {
      h += `<div class="sec">${esc(g.g)} 区</div><div class="qgrid ps-mgrid">`;
      for (let i = 1; i <= g.n; i++) { const t = g.g + i; if (t === cur) continue; h += `<button class="qk ${DB.open[t] ? "busy" : ""}" data-m="${esc(t)}">${esc(t)}</button>`; }
      h += `</div>`;
    }
    $("#moveList").innerHTML = h; $("#moveModal").hidden = false;
  });
  $("#moveList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    const to = b.dataset.m; const from = DB.open[cur]; const dst = DB.open[to];
    if (dst) {
      for (const l of from.items) { const x = dst.items.find((y) => y.n === l.n && y.p === l.p && (y.o || "") === (l.o || "")); if (x) x.q += l.q; else dst.items.push(l); }
      dst.note = [dst.note, from.note].filter(Boolean).join("；");
      if (from.t0 < dst.t0) dst.t0 = from.t0;
    } else DB.open[to] = from;
    delete DB.open[cur]; save();
    toast(dst ? `已并到 ${to}` : `已换到 ${to}`); go(to);
  });

  // 结账
  let payWith = "";
  $("#payBtn").addEventListener("click", () => {
    const o = order(); if (!o || !o.items.length) return;
    payWith = "";
    $("#payTbl").textContent = cur;
    $("#paySum").innerHTML = sumRows(calc(o.items));
    $("#payMethods").innerHTML = PAYS.map((p) => `<button class="qk" data-p="${esc(p)}">${esc(p)}</button>`).join("");
    $("#payModal").hidden = false;
  });
  $("#payMethods").addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    payWith = payWith === b.dataset.p ? "" : b.dataset.p;
    $("#payMethods").querySelectorAll("[data-p]").forEach((x) => x.classList.toggle("on", x.dataset.p === payWith));
  });
  $("#payOk").addEventListener("click", () => {
    const o = order(); if (!o || !o.items.length) return;
    const now = new Date(); const day = bizDay(now);
    const list = (DB.days[day] = DB.days[day] || []);
    const no = list.reduce((m, b) => Math.max(m, b.no || 0), 0) + 1;
    const c = calc(o.items);
    list.push({ no, u: o.u || uid(), t: cur, t0: o.t0, t1: now.toISOString(), items: o.items.filter((l) => l.q > 0), note: o.note || "", pay: payWith, sub: c.sub, gst: c.gst, pst: c.pst, total: c.total });
    delete DB.open[cur]; save();
    $("#payModal").hidden = true;
    toast(`${cur} 已结账 ${money(c.total)}`);
    go("");
  });

  // ---------- 历史 / 总账 ----------
  let hDay = bizDay(Date.now());
  let openBill = null;
  function daySummary(bills) {
    const s = { n: bills.length, sub: 0, alc: 0, gst: 0, pst: 0, total: 0, by: {} };
    for (const b of bills) {
      const c = calc(b.items);
      s.sub += c.sub; s.alc += c.alc; s.gst += c.gst; s.pst += c.pst; s.total += c.total;
      const k = b.pay || "未选付款方式"; s.by[k] = s.by[k] || { n: 0, total: 0 }; s.by[k].n++; s.by[k].total += c.total;
    }
    return s;
  }
  function renderHist() {
    const bills = DB.days[hDay] || [];
    const today = bizDay(Date.now());
    $("#dayLabel").textContent = fmtDay(hDay);
    $("#daySub").innerHTML = hDay === today ? "今天（凌晨" + CUTOFF + "点前算前一天）" : `<button data-today>回到今天</button>`;
    $("#nextDay").disabled = hDay >= today;
    const s = daySummary(bills);
    let h = `<div class="ps-card ps-daysum">
      <div class="ps-row"><span>结账单数</span><b>${s.n} 单</b></div>
      ${sumRows({ sub: s.sub, alc: s.alc, gst: s.gst, pst: s.pst, total: s.total })}
      ${Object.keys(s.by).length ? `<div class="ps-by">${Object.entries(s.by).map(([k, v]) => `<span>${esc(k)} ${v.n}单 <b>${money(v.total)}</b></span>`).join("")}</div>` : ""}
    </div>`;
    if (!bills.length) h += `<div class="ps-none">这天没有结过账</div>`;
    [...bills].reverse().forEach((b) => {
      const c = calc(b.items); const on = openBill === b.no;
      h += `<div class="ps-card ps-bill ${on ? "on" : ""}" data-no="${b.no}">
        <button class="ps-bh" data-tog><b>#${b.no}　${esc(b.t)}${b.imp ? "<em>导入</em>" : ""}</b><span>${b.t0 ? hhmm(b.t0) + "–" : ""}${hhmm(b.t1)}${b.pay ? " · " + esc(b.pay) : ""}</span><b class="amt">${money(c.total)}</b></button>`;
      if (on) {
        h += `<div class="ps-bd">${b.items.map((l) => `<div class="ps-row"><span>${esc(lineName(l))}${l.a ? "<em>酒</em>" : ""} ×${l.q}</span><b>${money(l.p * l.q)}</b></div>`).join("")}
          ${b.note ? `<div class="ps-bnote">备注：${esc(b.note)}</div>` : ""}
          <div class="ps-bsum">${sumRows(c)}</div>
          <div class="ps-bbtns"><button class="ghost" data-copy>复制这单</button>${CAN_PRINT ? `<button class="ghost" data-rcpt>打小票</button>` : ""}<button class="ghost" data-reopen>撤销结账</button><button class="ghost danger" data-del>删除</button></div></div>`;
      }
      h += `</div>`;
    });
    $("#histBody").innerHTML = h;
  }
  function dayText() {
    const bills = DB.days[hDay] || []; const s = daySummary(bills);
    let out = `【大川家 账单汇总】${hDay}（${fmtDay(hDay).split(" ")[1]}）\n共 ${s.n} 单\n小计 ${money(s.sub)}\nGST ${pct(TAX.gst)} ${money(s.gst)}\n`;
    if (s.pst) out += `PST ${pct(TAX.pstAlc)}（酒水 ${money(s.alc)}）${money(s.pst)}\n`;
    out += `合计 ${money(s.total)}\n`;
    for (const [k, v] of Object.entries(s.by)) out += `  ${k}：${v.n} 单 ${money(v.total)}\n`;
    out += `------------------------\n`;
    for (const b of bills) out += billText(b) + "\n";
    out += `------------------------\n（下面是导入码，另一台手机点「导入」粘贴进去就能看到这些账单）\n`;
    for (const b of bills) out += codeLine({ k: "b", d: hDay, ...b });
    return out.trim();
  }
  $("#histBtn").addEventListener("click", () => { hDay = bizDay(Date.now()); openBill = null; renderHist(); $("#hist").hidden = false; });
  $("#closeHist").addEventListener("click", () => { $("#hist").hidden = true; renderTables(); });
  $("#prevDay").addEventListener("click", () => { hDay = shiftDay(hDay, -1); openBill = null; renderHist(); });
  $("#nextDay").addEventListener("click", () => { hDay = shiftDay(hDay, 1); openBill = null; renderHist(); });
  $("#daySub").addEventListener("click", (e) => { if (e.target.closest("[data-today]")) { hDay = bizDay(Date.now()); openBill = null; renderHist(); } });
  $("#copyDay").addEventListener("click", async () => {
    if (!(DB.days[hDay] || []).length) { toast("这天没有账单"); return; }
    toast((await copyText(dayText())) ? "已复制当天全部账单" : "复制失败");
  });
  $("#histBody").addEventListener("click", async (e) => {
    const card = e.target.closest("[data-no]"); if (!card) return;
    const no = +card.dataset.no; const list = DB.days[hDay] || []; const idx = list.findIndex((b) => b.no === no); const b = list[idx];
    if (!b) return;
    if (e.target.closest("[data-tog]")) { openBill = openBill === no ? null : no; renderHist(); return; }
    if (e.target.closest("[data-rcpt]")) { printReceipt(b); return; }
    if (e.target.closest("[data-copy]")) { toast((await copyText(`【大川家 账单】\n` + billText(b) + codeLine({ k: "b", d: hDay, ...b }))) ? "已复制" : "复制失败"); return; }
    const rb = e.target.closest("[data-reopen]");
    if (rb) {
      twoTap(rb, "再点一次撤销", () => {
        const dst = DB.open[b.t];
        if (dst) { for (const l of b.items) { const x = dst.items.find((y) => y.n === l.n && y.p === l.p && (y.o || "") === (l.o || "")); if (x) x.q += l.q; else dst.items.push(l); } dst.note = [dst.note, b.note].filter(Boolean).join("；"); }
        else DB.open[b.t] = { u: b.u || uid(), items: b.items, note: b.note || "", t0: b.t0 || b.t1 };
        list.splice(idx, 1); if (!list.length) delete DB.days[hDay];
        save(); openBill = null; renderHist(); toast(`已放回 ${b.t}，可以继续点菜`);
      });
      return;
    }
    const db = e.target.closest("[data-del]");
    if (db) twoTap(db, "再点一次删除", () => { list.splice(idx, 1); if (!list.length) delete DB.days[hDay]; save(); openBill = null; renderHist(); toast("已删除"); });
  });

  // ---------- 导入 / 导出（没有联网，靠复制文字在手机之间传账单） ----------
  // 每张账单一行：BBQ1:<base64(JSON)>。o = 没结账的桌，b = 结过的账
  const CODE = "BBQ1:";
  function codeLine(x) {
    const d = { k: x.k, t: x.t, u: x.u, t0: x.t0, items: x.items, note: x.note || "" };
    if (x.k === "b") Object.assign(d, { d: x.d, t1: x.t1, pay: x.pay || "" });
    return CODE + btoa(unescape(encodeURIComponent(JSON.stringify(d)))) + "\n";
  }
  function parseCodes(text) {
    const out = []; const re = /BBQ1:([A-Za-z0-9+/=\s]+)/g; let m;
    while ((m = re.exec(text))) {
      try { const x = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/\s+/g, ""))))); if (x && x.k && x.t && Array.isArray(x.items)) out.push(x); } catch (e) {}
    }
    return out;
  }
  const cleanItems = (items) => items.filter((l) => l && l.n && l.q > 0).map((l) => ({ n: String(l.n), o: String(l.o || ""), p: Math.round(+l.p) || 0, a: !!l.a, q: Math.round(+l.q) || 1, g: String(l.g || ""), s: Math.max(0, Math.round(+l.s) || 0), ...(l.nk ? { nk: 1 } : {}) }));
  function importText(text) {
    const codes = parseCodes(text);
    const r = { open: 0, merged: 0, bills: 0, dup: 0 };
    for (const x of codes) {
      const items = cleanItems(x.items); if (!items.length || !validTable(x.t)) continue;
      if (x.k === "b") {
        const all = Object.values(DB.days).flat();
        if (x.u && all.some((b) => b.u === x.u)) { r.dup++; continue; }
        const day = x.d || bizDay(x.t1 || Date.now()); const list = (DB.days[day] = DB.days[day] || []);
        const no = list.reduce((m, b) => Math.max(m, b.no || 0), 0) + 1; const c = calc(items);
        list.push({ no, u: x.u || uid(), t: x.t, t0: x.t0, t1: x.t1 || new Date().toISOString(), items, note: x.note || "", pay: x.pay || "", sub: c.sub, gst: c.gst, pst: c.pst, total: c.total, imp: 1 });
        list.sort((a, b2) => String(a.t1).localeCompare(String(b2.t1)));
        // 这桌在别的手机上已经结账了：本机还开着同一张单就关掉
        const o = DB.open[x.t]; if (o && o.u === x.u) delete DB.open[x.t];
        r.bills++;
      } else {
        const o = DB.open[x.t];
        if (!o || o.u === x.u) { DB.open[x.t] = { u: x.u || uid(), items, note: x.note || "", t0: x.t0 || new Date().toISOString(), merged: o ? o.merged : undefined }; r.open++; }
        else if ((o.merged || []).includes(x.u)) r.dup++;
        else {
          for (const l of items) { const y = o.items.find((z) => z.n === l.n && z.p === l.p && (z.o || "") === (l.o || "")); if (y) y.q += l.q; else o.items.push(l); }
          o.note = [o.note, x.note].filter(Boolean).join("；"); o.merged = [...(o.merged || []), x.u]; r.merged++;
        }
      }
    }
    save();
    return { n: codes.length, ...r };
  }
  $("#importBtn").addEventListener("click", () => { $("#impText").value = ""; $("#importModal").hidden = false; setTimeout(() => $("#impText").focus(), 50); });
  $("#impPaste").addEventListener("click", async () => {
    try { $("#impText").value = await navigator.clipboard.readText(); } catch (e) { toast("读不到剪贴板，请长按输入框粘贴"); }
  });
  $("#impOk").addEventListener("click", () => {
    const r = importText($("#impText").value);
    if (!r.n) { toast("没找到导入码（BBQ1: 开头的那几行）"); return; }
    $("#importModal").hidden = true;
    const msg = [r.open && `${r.open} 桌在点的单`, r.merged && `${r.merged} 张并进已有的桌`, r.bills && `${r.bills} 张结过的账`, r.dup && `${r.dup} 张以前导过（跳过）`].filter(Boolean).join("，");
    toast(`已导入：${msg || "没有可导入的"}`);
    if (!$("#hist").hidden) renderHist(); else if (cur) { renderMenu(true); renderCart(); } else renderTables();
  });

  // ---------- 厨房打印（Star PassPRNT App 的网址调用；一次只能打一张，打完它会跳回这个页面，再打下一张） ----------
  const PQ = "bbq-pos-printq";
  // 还没打到厨房的：d > 0 加单，d < 0 退菜
  function kitchenDiff(items) { return items.filter((l) => !l.nk).map((l) => ({ ...l, d: l.q - (l.s || 0) })).filter((l) => l.d); }
  // 一道菜打到哪些打印机：指定了这个大类的打印机；没有就是所有写了 "*" 且 except 里没有这个大类的
  // 菜单里单道菜写了 printers: ["凉菜"] 的，只打到这些打印机
  function printersFor(g, name) {
    // 老单子、别的手机导入的单子可能没记大类，按菜名在菜单里找回来
    const it = name && (ITEMS.find((x) => x.name === name && x.group === g) || ITEMS.find((x) => x.name === name));
    if (it && !g) g = it.group;
    if (it && it.pr) { const own = PRINTERS.filter((p) => it.pr.includes(p.name)); if (own.length) return own; }
    const hit = PRINTERS.filter((p) => Array.isArray(p.groups) && p.groups.includes(g));
    if (hit.length) return hit;
    const all = PRINTERS.filter((p) => p.groups === "*" && !(p.except || []).includes(g));
    return all.length ? all : PRINTERS.slice(0, 1);
  }
  const tkCss = `<meta name="format-detection" content="telephone=no"><style>body{width:576px;margin:0;font-family:sans-serif;color:#000}h1{font-size:96px;margin:0}h2{font-size:45px;margin:4px 0}.r{font-size:51px;font-weight:bold;margin:6px 0}.x{text-decoration:line-through}.s{font-size:36px}.t{display:flex;justify-content:space-between;font-size:39px}.t span:last-child{white-space:nowrap;margin-left:12px}.tt{font-size:54px;font-weight:bold}.cut{font-size:39px;text-align:center;margin:220px 0 240px;letter-spacing:2px}.tg{font-size:66px;font-weight:bold;border:4px solid #000;display:inline-block;padding:2px 10px;margin:4px 0}hr{border:0;border-top:3px dashed #000}</style>`;
  // 给客人的小票用原来的小字号（厨房单字大）
  const rcCss = tkCss.replace(/font-size:(\d+)px/g, (m, n) => `font-size:${Math.round(n / 1.5)}px`);
  function kitchenHtml(t, pname, lines, tag, note) {
    let h = `<html><head><meta charset="utf-8">${tkCss}</head><body><h1>${esc(t)}</h1><h2>${esc(pname)}</h2>${tag ? `<div class="tg">【${esc(tag)}】</div>` : ""}<div class="s">${new Date().toLocaleString("zh-CN", { hour12: false })}</div><hr>`;
    for (const l of lines) h += `<div class="r">${l.d < 0 ? "【退】" : ""}${Math.abs(l.d)} × ${esc(lineName(l))}</div>`;
    if (note) h += `<hr><div class="r">备注：${esc(note)}</div>`;
    return h + `<hr></body></html>`;
  }
  // 总单的内容（不带 html 外壳）：这次新加的菜标「新」
  function totalHtml(t, items, tag, note, fresh) {
    const c = calc(items); const isNew = (l) => fresh.some((f) => f.d > 0 && f.n === l.n && f.p === l.p && (f.o || "") === (l.o || ""));
    let h = `<h1>${esc(t)}</h1><h2>总单${tag ? "　【" + esc(tag) + "】" : ""}</h2><div class="s">${new Date().toLocaleString("zh-CN", { hour12: false })}</div><hr>`;
    for (const l of items) h += `<div class="t" style="font-size:45px;font-weight:bold"><span>${isNew(l) && tag ? "新 " : ""}${l.q} × ${esc(lineName(l))}</span><span>${money(l.p * l.q)}</span></div>`;
    if (note) h += `<hr><div class="r">备注：${esc(note)}</div>`;
    return h + `<hr><div class="t"><span>共 ${c.n} 份　小计</span><span>${money(c.sub)}</span></div><div class="t tt"><span>合计（含税）</span><span>${money(c.total)}</span></div>`;
  }
  function receiptHtml(b) {
    const c = calc(b.items);
    let h = `<html><head><meta charset="utf-8">${rcCss}</head><body><h2 style="text-align:center">大川家 HOME BBQ LAB</h2><div class="t"><span>桌号 ${esc(b.t)}</span><span>${new Date(b.t1 || Date.now()).toLocaleString("zh-CN", { hour12: false })}</span></div><hr>`;
    for (const l of b.items) h += `<div class="t"><span>${esc(lineName(l))} ×${l.q}</span><span>${money(l.p * l.q)}</span></div>`;
    h += `<hr><div class="t"><span>小计</span><span>${money(c.sub)}</span></div><div class="t"><span>GST ${pct(TAX.gst)}</span><span>${money(c.gst)}</span></div>`;
    if (c.pst) h += `<div class="t"><span>PST ${pct(TAX.pstAlc)}（酒水）</span><span>${money(c.pst)}</span></div>`;
    h += `<div class="t tt"><span>合计</span><span>${money(c.total)}</span></div>${b.pay ? `<div class="t"><span>付款方式</span><span>${esc(b.pay)}</span></div>` : ""}<hr><div class="t" style="justify-content:center">谢谢光临 · Thank you!</div></body></html>`;
    return h;
  }
  const baseUrl = () => location.href.split(/[?#]/)[0];
  // 打印队列：{ jobs: 还没打的, cur: 已经交给 PassPRNT 正在等结果的那张, ret, done }
  // 苹果浏览器连续自动跳转会吞掉「在 PassPRNT 中打开」的提示，所以每一张都要人点一下按钮再跳
  const readQ = () => { try { return JSON.parse(localStorage.getItem(PQ)); } catch (e) { return null; } };
  const writeQ = (q) => { if (q && (q.cur || q.jobs.length)) localStorage.setItem(PQ, JSON.stringify(q)); else localStorage.removeItem(PQ); };
  function runJobs(jobs) {
    if (!jobs.length) { toast("没有要打的"); return; }
    writeQ({ jobs, cur: null, ret: location.hash, done: 0, total: jobs.length });
    sendJob();
  }
  function sendJob(again) {
    const q = readQ(); if (!q) return;
    if (!again || !q.cur) { if (!q.jobs.length) { writeQ(null); return; } q.cur = q.jobs.shift(); }
    writeQ(q);
    const j = q.cur;
    location.href = "starpassprnt://v1/print/nopreview?back=" + encodeURIComponent(baseUrl() + "?pq=1") + "&port=" + encodeURIComponent(j.port) + "&size=3&html=" + encodeURIComponent(j.html);
    setTimeout(showQ, 300);
  }
  function showQ(err) {
    const q = readQ(); const m = $("#printModal");
    if (!q) { m.hidden = true; return; }
    const n = (q.total || 0); const no = (q.done || 0) + 1;
    if (err) { $("#pqText").innerHTML = `<b class="bad">打印失败：${esc(err)}</b><br>${esc(q.cur ? q.cur.label : "")}<br>检查打印机和 WiFi 后点「重试」`; $("#pqGo").textContent = "重试这一张"; $("#pqGo").dataset.mode = "again"; }
    else if (q.cur) { $("#pqText").innerHTML = `正在打第 ${no}/${n} 张：<b>${esc(q.cur.label)}</b><br><small>没有跳到 PassPRNT 的话，点下面再发一次</small>`; $("#pqGo").textContent = "再发一次"; $("#pqGo").dataset.mode = "again"; }
    else { $("#pqText").innerHTML = `已打 ${q.done || 0}/${n} 张，还有 ${q.jobs.length} 张<br>下一张：<b>${esc(q.jobs[0].label)}</b>`; $("#pqGo").textContent = `打印下一张（${no}/${n}）`; $("#pqGo").dataset.mode = "next"; }
    m.hidden = false;
  }
  $("#pqGo").addEventListener("click", () => sendJob($("#pqGo").dataset.mode === "again"));
  $("#pqStop").addEventListener("click", (e) => twoTap(e.target, "再点一次放弃", () => { writeQ(null); $("#printModal").hidden = true; toast("剩下的不打了"); }));
  // PassPRNT 打完会打开 ...pos.html?pq=1&passprnt_code=0&passprnt_message=SUCCESS
  function afterPrint() {
    const sp = new URLSearchParams(location.search); const q = readQ();
    if (!sp.has("pq")) { if (q) setTimeout(showQ, 300); return; } // 上次没打完：提示继续
    history.replaceState(null, "", baseUrl() + ((q && q.ret) || ""));
    if (!q) return;
    const code = sp.get("passprnt_code");
    if (code && code !== "0") { setTimeout(() => showQ(sp.get("passprnt_message") || code), 300); return; }
    q.cur = null; q.done = (q.done || 0) + 1; writeQ(q);
    if (q.jobs.length) setTimeout(showQ, 300); else setTimeout(() => toast("全部打印完成"), 300);
  }
  function printKitchen(lines, tag, keep) {
    const o = order(); if (!o || !lines.length) return;
    const by = new Map();
    for (const l of lines) for (const p of printersFor(l.g || "", l.n)) { if (!by.has(p)) by.set(p, []); by.get(p).push(l); }
    const jobs = [];
    for (const [p, ls] of by) {
      // 每道菜一段，中间印撕开线（PassPRNT 一次只能打一张，这样每台打印机只跳一次 App）
      if (p.split) jobs.push({ port: p.port, label: `${cur} → ${p.name}`, html: ls.map((l, i) => kitchenHtml(cur, `${p.name}　${i + 1}/${ls.length}`, [l], tag, o.note)).join("").replace(/<\/body><\/html><html><head>.*?<body>/g, `<div class="cut">✂ - - - - 撕开 - - - - ✂</div>`) });
      else jobs.push({ port: p.port, label: `${cur} → ${p.name}`, html: kitchenHtml(cur, p.name, ls, tag, o.note) });
    }
    // 总单：整桌现在所有的菜（含价格），打两张，打到小票那台；那台已经有单子就接在后面，不多跳一次
    const live = o.items.filter((l) => l.q > 0);
    const tp = PRINTERS.find((x) => x.name === window.RECEIPT_PRINTER) || PRINTERS[0];
    if (live.length && tp) {
      const one = totalHtml(cur, live, tag, o.note, lines);
      const two = one + `<div class="cut">✂ - - - - 撕开 - - - - ✂</div>` + one;
      const j = jobs.find((x) => x.port === tp.port);
      if (j) j.html = j.html.replace("</body></html>", `<div class="cut">✂ - - - - 撕开 - - - - ✂</div>${two}</body></html>`);
      else jobs.push({ port: tp.port, label: `${cur} 总单`, html: `<html><head><meta charset="utf-8">${tkCss}</head><body>${two}</body></html>` });
    }
    if (!keep) { for (const l of o.items) l.s = l.q; o.items = o.items.filter((l) => l.q > 0); if (!o.items.length && !o.note) delete DB.open[cur]; }
    save(); renderMenu(true); renderCart();
    runJobs(jobs);
  }
  // 打印网站二维码（img/site-qr.png，扫了打开 https://megaweed.github.io/BBQ_lab/），打到小票那台
  async function printQr() {
    const p = PRINTERS.find((x) => x.name === window.RECEIPT_PRINTER) || PRINTERS[0]; if (!p) return;
    let src = new URL("img/site-qr.png", location.href).href;
    try { const bl = await (await fetch("img/site-qr.png")).blob(); src = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(bl); }); } catch (e) {}
    const html = `<html><head><meta charset="utf-8">${tkCss}</head><body style="text-align:center"><h2>大川家 HOME BBQ LAB</h2><img src="${src}" style="width:420px;height:420px;margin:10px auto;display:block"><div class="r">手机扫码打开</div><div class="s">盘货订货 · 顶部「点单」进入点单</div></body></html>`;
    runJobs([{ port: p.port, label: "网站二维码", html }]);
  }
  // 重送：勾选要重送的菜（默认全选）
  function openResend() {
    const o = order(); if (!o) return;
    const ls = o.items.map((l, i) => [l, i]).filter(([l]) => l.q > 0 && !l.nk);
    if (!ls.length) { toast("没有可以重送的菜"); return; }
    $("#rsList").innerHTML = ls.map(([l, i]) => `<label class="ps-rs"><input type="checkbox" data-i="${i}" checked><span>${l.q} × ${esc(lineName(l))}</span></label>`).join("");
    $("#resendModal").hidden = false;
  }
  $("#rsAll").addEventListener("click", () => { const cb = [...$("#rsList").querySelectorAll("input")]; const on = !cb.every((c) => c.checked); cb.forEach((c) => (c.checked = on)); });
  $("#rsOk").addEventListener("click", () => {
    const o = order(); if (!o) return;
    const sel = [...$("#rsList").querySelectorAll("input:checked")].map((c) => o.items[+c.dataset.i]).filter(Boolean);
    if (!sel.length) { toast("至少勾一道菜"); return; }
    $("#resendModal").hidden = true;
    printKitchen(sel.map((l) => ({ ...l, d: l.q })), "重送", true);
  });
  function printReceipt(b) {
    const p = PRINTERS.find((x) => x.name === window.RECEIPT_PRINTER) || PRINTERS[0]; if (!p) return;
    runJobs([{ port: p.port, label: `${b.t} 小票`, html: receiptHtml(b) }]);
  }
  $("#sendBtn").addEventListener("click", () => { const o = order(); if (!o) return; const d = kitchenDiff(o.items); const add = d.some((l) => l.d > 0), ret = d.some((l) => l.d < 0);
    printKitchen(d, !o.items.some((l) => l.s) ? "" : add && ret ? "加单 / 退菜" : ret ? "退菜" : "加单"); });
  $("#payRcpt").addEventListener("click", () => { const o = order(); if (!o) return; printReceipt({ t: cur, items: o.items.filter((l) => l.q > 0), pay: payWith, t1: new Date().toISOString() }); });
  $("#payRcpt").hidden = !CAN_PRINT;

  // ---------- 弹框 ----------
  function closeModals() { document.querySelectorAll(".modal").forEach((m) => (m.hidden = true)); }
  document.querySelectorAll(".modal").forEach((m) => m.addEventListener("click", (e) => { if (e.target === m || e.target.closest("[data-close]")) m.hidden = true; }));
  $("#cPrice").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#cOk").click(); });

  window.addEventListener("hashchange", route);
  // 切回这个页面时重新读一遍（同一台设备开了两个标签页也不会互相覆盖）
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    load();
    if (!$("#hist").hidden) renderHist(); else if (cur) { renderMenu(true); renderCart(); } else renderTables();
  });

  window.POS = { onPinyinReady() { prep(); if (cur && query) renderMenu(); } };
  afterPrint();
  route();
})();
