(function () {
  "use strict";
  const ITEMS = (window.ITEMS || []).filter((x) => x && x.id && x.name);
  const TAGS = (window.TAGS || []).slice();
  const CUTOFF = Number(window.DAY_CUTOFF_HOUR ?? 5);
  const KEY = "bbq-inv-v1";
  const KEEP_DAYS = 30;

  // 数据里出现但 config 没列的部门，自动补进标签栏
  const palette = ["#7a5cc7", "#c2477a", "#2a8fa8", "#8a8f2a", "#b0603a"];
  ITEMS.forEach((it) => (it.tags || []).forEach((t) => {
    if (!TAGS.some((x) => x.name === t)) TAGS.push({ name: t, color: palette[TAGS.length % palette.length] });
  }));
  const tagColor = (t) => (TAGS.find((x) => x.name === t) || {}).color || "#888";
  // 菜品类型（第二种分类）：没填 type 的算“其他”
  const TYPES = (window.TYPES || []).slice();
  ITEMS.forEach((it) => { const t = it.type || "其他"; if (!TYPES.some((x) => x.name === t)) TYPES.push({ name: t, color: palette[TYPES.length % palette.length] }); });
  const typeOf = (it) => it.type || "其他";
  Fuzzy.prepare(ITEMS);
  const byId = Object.fromEntries(ITEMS.map((x) => [x.id, x]));

  // ---------- 存储 ----------
  let DB;
  try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { DB = {}; }
  DB.days = DB.days || {};
  DB.prefs = Object.assign({ mode: "swipe", tags: [], status: "all", cat: "", by: "tag", types: [] }, DB.prefs || {});
  const BBQ_CATS = (window.BBQ_CATS || []).slice();
  ITEMS.forEach((it) => { if (it.cat && !BBQ_CATS.includes(it.cat)) BBQ_CATS.push(it.cat); });
  const bbqOnly = () => DB.prefs.tags.length === 1 && DB.prefs.tags[0] === "烧烤";
  DB.prefs.tags = DB.prefs.tags.filter((t) => TAGS.some((x) => x.name === t));
  DB.prefs.types = (DB.prefs.types || []).filter((t) => TYPES.some((x) => x.name === t));
  if (DB.prefs.by !== "type") DB.prefs.by = "tag";
  const byType = () => DB.prefs.by === "type";
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };

  function bizDate(d = new Date()) {
    const t = new Date(d.getTime() - CUTOFF * 3600e3);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }
  const WEEK = "日一二三四五六";
  function fmtDay(s, plus = 0) {
    const [y, m, d] = s.split("-").map(Number);
    const t = new Date(y, m - 1, d + plus);
    return `${t.getMonth() + 1}月${t.getDate()}日 周${WEEK[t.getDay()]}`;
  }
  let day = bizDate();
  function today() { return (DB.days[day] = DB.days[day] || { items: {}, note: "" }); }
  function rec(id) { const d = today(); return (d.items[id] = d.items[id] || {}); }
  function peek(id) { return today().items[id] || {}; }
  function prune() {
    const keys = Object.keys(DB.days).sort();
    while (keys.length > KEEP_DAYS) delete DB.days[keys.shift()];
  }
  prune();

  // ---------- 工具 ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : 0; };
  const fmtN = (n) => (n == null || n === "" ? "" : String(n));
  let toastT;
  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("on");
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 1600);
  }
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };
  function avatar(it, cls) {
    const c = tagColor((it.tags || [])[0]);
    const img = it.image ? `<img src="${esc(it.image)}" alt="" onerror="this.remove()">` : "";
    return `<div class="${cls}" style="background:${c}">${esc([...it.name][0])}${img}</div>`;
  }
  const tagHtml = (it) => (it.tags || []).map((t) => `<span class="tag" style="background:${tagColor(t)}">${esc(t)}</span>`).join("");
  const UNITS = (window.UNITS || ["斤", "袋", "箱", "件", "包", "瓶", "桶", "盒", "个", "块", "根", "把", "公斤", "份"]).slice();
  DB.last = DB.last || {}; // 每个食材上次订的数量和单位
  const qtyText = (r) => (r && r.q ? `${fmtN(r.q)}${r.u || ""}` : "");

  // ---------- 筛选 ----------
  let query = "";
  let passed = new Set();   // 本轮滑卡已划过的
  let review = null;        // null | 'hold' | 'skip'：重看待定/跳过
  const undoStack = [];

  function visible() {
    let list;
    if (byType()) { const sel = DB.prefs.types; list = sel.length ? ITEMS.filter((it) => sel.includes(typeOf(it))) : ITEMS.slice(); }
    else { const sel = DB.prefs.tags; list = sel.length ? ITEMS.filter((it) => (it.tags || []).some((t) => sel.includes(t))) : ITEMS.slice(); }
    if (query.trim()) {
      const hits = Fuzzy.search(list, query) || [];
      list = hits;
    }
    return list;
  }
  function deck() {
    const searching = !!query.trim();
    return visible().filter((it) => {
      if (passed.has(it.id)) return false;
      const s = peek(it.id).s;
      if (review) return s === review;
      return searching || !s;
    });
  }
  function resetRound() { passed = new Set(); review = null; }

  // ---------- 顶部 ----------
  function renderTop() {
    $("#dayLabel").textContent = fmtDay(day);
    document.querySelectorAll(".seg button").forEach((b) => b.classList.toggle("on", b.dataset.mode === DB.prefs.mode));
    $("#swipeView").classList.toggle("on", DB.prefs.mode === "swipe");
    $("#listView").classList.toggle("on", DB.prefs.mode === "list");
    const T = byType();
    const sel = T ? DB.prefs.types : DB.prefs.tags;
    const counts = {};
    ITEMS.forEach((it) => (T ? [typeOf(it)] : it.tags || []).forEach((t) => (counts[t] = (counts[t] || 0) + 1)));
    $("#tags").innerHTML =
      `<button class="chip by-switch" data-by aria-label="切换分类方式"><b class="${T ? "" : "on"}">区域</b><b class="${T ? "on" : ""}">类型</b></button>` +
      `<button class="chip ${sel.length ? "" : "on"}" data-tag="">全部 <span class="n">${ITEMS.length}</span></button>` +
      (T ? TYPES : TAGS).filter((t) => !T || counts[t.name]).map((t) => `<button class="chip ${sel.includes(t.name) ? "on" : ""}" data-tag="${esc(t.name)}"><span class="dot" style="background:${t.color}"></span>${esc(t.name)} <span class="n">${counts[t.name] || 0}</span></button>`).join("");
    const cc = $("#cats");
    cc.style.display = "none"; // 烧烤小分类只用于排序，不显示
    if (false) {
      const bbq = ITEMS.filter((it) => (it.tags || []).includes("烧烤"));
      cc.innerHTML = `<button class="chip ${DB.prefs.cat ? "" : "on"}" data-cat="">全部烧烤 <span class="n">${bbq.length}</span></button>` +
        BBQ_CATS.map((c) => `<button class="chip ${DB.prefs.cat === c ? "on" : ""}" data-cat="${esc(c)}">${esc(c)} <span class="n">${bbq.filter((it) => it.cat === c).length}</span></button>`).join("");
    }
    const sc = $("#statusChips");
    sc.style.display = DB.prefs.mode === "list" ? "" : "none";
    if (DB.prefs.mode === "list") {
      const v = visible(); const c = { all: v.length, none: 0, add: 0 };
      v.forEach((it) => c[peek(it.id).s === "add" ? "add" : "none"]++);
      if (!(DB.prefs.status in c)) DB.prefs.status = "all";
      const opts = [["all", "全部"], ["none", "未订"], ["add", "已订"]];
      sc.innerHTML = opts.map(([k, l]) => `<button class="chip ${DB.prefs.status === k ? "on" : ""}" data-status="${k}">${l} <span class="n">${c[k]}</span></button>`).join("");
    }
    renderBadge();
  }
  function renderBadge(bump) {
    const n = Object.values(today().items).filter((r) => r.s === "add").length;
    const b = $("#badge"); b.textContent = n;
    if (bump) { b.classList.remove("bump"); void b.offsetWidth; b.classList.add("bump"); }
  }

  // ---------- 滑卡模式 ----------
  function cardHtml(it, back) {
    const r = peek(it.id);
    const label = { add: "已订货", hold: "待定", skip: "已跳过" }[r.s];
    return `<div class="card ${back ? "back" : ""}" data-id="${esc(it.id)}">
      <div class="stamp add">订货</div><div class="stamp skip">跳过</div><div class="stamp hold">待定</div>
      ${avatar(it, "pic")}
      <div class="info">
        <div class="tagrow">${tagHtml(it)}${label ? `<span class="tag" style="background:#555">${label}</span>` : ""}</div>
        <h3>${esc(it.name)}</h3>
        <div class="hint">右滑订货 · 左滑跳过 · 上滑待定</div>
      </div></div>`;
  }
  function renderDeck() {
    const d = deck();
    const el = $("#deck");
    const total = visible().length;
    const done = query.trim() || review ? passed.size : visible().filter((it) => peek(it.id).s).length;
    $("#progress div").style.width = total ? `${Math.min(100, (done / total) * 100)}%` : "0";
    ["#aSkip", "#aHold", "#aAdd"].forEach((s) => ($(s).disabled = !d.length));
    $("#aUndo").disabled = !undoStack.length;
    if (!d.length) {
      const v = visible();
      const holds = v.filter((it) => peek(it.id).s === "hold").length;
      const skips = v.filter((it) => peek(it.id).s === "skip").length;
      const msg = !v.length ? (query.trim() ? `没找到“${esc(query)}”` : "这个分类下还没有食材") : review ? "重看完了" : "这一组都看完了";
      el.innerHTML = `<div class="empty"><b>${msg}</b>
        <div>已订 ${Object.values(today().items).filter((r) => r.s === "add").length} 项 · 待定 ${holds} · 跳过 ${skips}</div>
        <div class="btns">
          ${holds ? `<button class="ghost" data-review="hold">重看待定 (${holds})</button>` : ""}
          ${skips ? `<button class="ghost" data-review="skip">重看跳过 (${skips})</button>` : ""}
          <button class="primary" data-open-order>查看订货单</button>
        </div></div>`;
      return;
    }
    el.innerHTML = (d[1] ? cardHtml(d[1], true) : "") + cardHtml(d[0], false);
    bindDrag(el.querySelector(".card:not(.back)"));
  }

  function decide(id, s) {
    const r = rec(id);
    undoStack.push({ id, prev: Object.assign({}, r), wasPassed: passed.has(id) });
    if (undoStack.length > 50) undoStack.shift();
    r.s = s;
    passed.add(id);
    save();
    buzz(s === "add" ? 25 : 12);
    renderBadge(s === "add");
    renderDeck();
  }
  function fly(card, s) {
    if (!card || card.classList.contains("fly")) return;
    const id = card.dataset.id;
    const W = window.innerWidth;
    const tf = s === "add" ? `translate(${W * 1.3}px, 40px) rotate(25deg)` : s === "skip" ? `translate(${-W * 1.3}px, 40px) rotate(-25deg)` : `translate(0, ${-window.innerHeight}px)`;
    card.querySelector(`.stamp.${s}`).style.opacity = 1;
    card.classList.add("fly");
    card.style.transform = tf; card.style.opacity = 0;
    setTimeout(() => decide(id, s), 260);
  }
  function topCard() { return $("#deck .card:not(.back)"); }

  function bindDrag(card) {
    if (!card) return;
    let sx, sy, dx = 0, dy = 0, dragging = false, pid = null;
    const st = { add: card.querySelector(".stamp.add"), skip: card.querySelector(".stamp.skip"), hold: card.querySelector(".stamp.hold") };
    card.addEventListener("pointerdown", (e) => {
      if (e.target.closest("button,input")) return;
      dragging = true; pid = e.pointerId; sx = e.clientX; sy = e.clientY; dx = dy = 0;
      card.classList.remove("snap"); card.setPointerCapture(pid);
    });
    card.addEventListener("pointermove", (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      card.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 18}deg)`;
      st.add.style.opacity = Math.max(0, Math.min(1, dx / 100));
      st.skip.style.opacity = Math.max(0, Math.min(1, -dx / 100));
      st.hold.style.opacity = Math.abs(dx) < 60 ? Math.max(0, Math.min(1, -dy / 110)) : 0;
    });
    const end = (e) => {
      if (!dragging || e.pointerId !== pid) return;
      dragging = false;
      if (dx > 100) return fly(card, "add");
      if (dx < -100) return fly(card, "skip");
      if (dy < -110 && Math.abs(dx) < 80) return fly(card, "hold");
      card.classList.add("snap"); card.style.transform = ""; Object.values(st).forEach((x) => (x.style.opacity = 0));
    };
    card.addEventListener("pointerup", end);
    card.addEventListener("pointercancel", end);
  }

  function undo() {
    const u = undoStack.pop();
    if (!u) return;
    today().items[u.id] = u.prev;
    if (!u.wasPassed) passed.delete(u.id);
    save(); renderBadge(); renderTop();
    if (DB.prefs.mode === "swipe") {
      // 撤销的卡片放回最上面
      const it = byId[u.id];
      if (it && !deck().some((x) => x.id === u.id)) { review = null; passed.delete(u.id); }
      renderDeck();
      const d = deck();
      if (d[0] && d[0].id !== u.id && it) {
        const el = $("#deck");
        el.innerHTML = cardHtml(d[0], true) + cardHtml(it, false);
        bindDrag(topCard());
      }
    } else renderList();
    toast(`已撤销：${byId[u.id] ? byId[u.id].name : ""}`);
  }

  // ---------- 列表模式 ----------
  function rowHtml(it) {
    const r = peek(it.id);
    return `<li class="row ${r.s === "add" ? "s-add" : ""}" data-id="${esc(it.id)}">
      ${avatar(it, "av")}
      <div class="name">${esc(it.name)} ${tagHtml(it)}</div>
      <button class="ordbtn ${r.s === "add" ? "on" : ""}" data-set="add">${r.s === "add" ? "✓ 已订" : "订"}</button></li>`;
  }
  function renderList() {
    const f = DB.prefs.status;
    const v = visible().filter((it) => { const s = peek(it.id).s; return f === "all" || (f === "none" ? s !== "add" : s === "add"); });
    $("#list").innerHTML = v.length ? v.map(rowHtml).join("") : `<li class="none">${query.trim() ? `没找到“${esc(query)}”` : "没有符合条件的食材"}</li>`;
  }
  function refreshRow(id) {
    const li = document.querySelector(`#list .row[data-id="${CSS.escape(id)}"]`);
    if (li) li.outerHTML = rowHtml(byId[id]);
  }

  // ---------- 订货单 ----------
  let histView = null; // null=今天; 'list'=历史列表; 日期=查看某天
  let resetArm = false;
  // 订货单按当前选的分类方式分组（区域 / 类型）
  const groupOrder = () => (byType() ? TYPES : TAGS).map((t) => t.name).concat("其他");
  function groupOf(it) {
    if (byType()) return typeOf(it);
    const order = TAGS.map((t) => t.name);
    const ts = (it.tags || []).slice().sort((a, b) => order.indexOf(a) - order.indexOf(b));
    return ts[0] || "其他";
  }
  function orderText(dayKey) {
    const d = DB.days[dayKey]; if (!d) return "";
    const groups = {};
    Object.entries(d.items).forEach(([id, r]) => {
      const it = byId[id]; if (!it || r.s !== "add") return;
      (groups[groupOf(it)] = groups[groupOf(it)] || []).push(r.q ? `${it.name} ${qtyText(r)}` : `${it.name}（数量未填）`);
    });
    const order = groupOrder();
    let out = `【订货单】${fmtDay(dayKey, 1)} 到货\n`;
    const keys = order.filter((k) => groups[k]);
    if (!keys.length) out += "（暂无订货）\n";
    keys.forEach((k) => { out += `\n— ${k} —\n` + groups[k].join("\n") + "\n"; });
    if (d.note && d.note.trim()) out += `\n备注：${d.note.trim()}\n`;
    return out.trim();
  }
  function renderPreview() { const p = $("#preview"); if (p) p.textContent = orderText(day); }
  function renderSheet() {
    const body = $("#sheetBody");
    resetArm = false; $("#resetBtn").textContent = "清空今天";
    const foot = $(".sheet-foot");
    if (histView === "list") {
      $("#sheetDay").textContent = "历史";
      $("#histBtn").textContent = "今天";
      foot.style.display = "none";
      const keys = Object.keys(DB.days).filter((k) => k !== day).sort().reverse();
      body.innerHTML = keys.length ? keys.map((k) => {
        const n = Object.values(DB.days[k].items).filter((r) => r.s === "add").length;
        return `<button class="hist" style="width:100%" data-hday="${k}"><span>${fmtDay(k)}</span><span>${n} 项 ›</span></button>`;
      }).join("") : `<div class="empty" style="position:static;padding:40px 0">还没有历史记录</div>`;
      return;
    }
    if (histView) {
      $("#sheetDay").textContent = fmtDay(histView);
      $("#histBtn").textContent = "返回";
      foot.style.display = "";
      $("#resetBtn").style.display = "none";
      body.innerHTML = `<div class="preview" id="histPreview">${esc(orderText(histView))}</div>`;
      return;
    }
    $("#resetBtn").style.display = "";
    $("#sheetDay").textContent = fmtDay(day);
    $("#histBtn").textContent = "历史";
    foot.style.display = "";
    const items = today().items;
    const adds = [], holds = [];
    ITEMS.forEach((it) => { const r = items[it.id]; if (!r) return; if (r.s === "add") adds.push(it); else if (r.s === "hold") holds.push(it); });
    const order = groupOrder();
    const groups = {};
    adds.forEach((it) => (groups[groupOf(it)] = groups[groupOf(it)] || []).push(it));
    let h = "";
    const unfilled = adds.filter((it) => !items[it.id].q).length;
    if (unfilled) h += `<button class="fillall" data-fillall>还有 ${unfilled} 项没填数量 · 点这里依次填写 ›</button>`;
    if (!adds.length) h += `<h4>订货 <span>0 项</span></h4><div class="hint" style="padding:16px 0">还没有加入订货的食材</div>`;
    order.filter((k) => groups[k]).forEach((k) => {
      h += `<h4>${esc(k)} <span>${groups[k].length} 项</span></h4>`;
      h += groups[k].map((it) => {
        const r = items[it.id];
        return `<div class="orow" data-id="${esc(it.id)}"><button class="nm" data-edit>${esc(it.name)}</button>
        <button class="qpill ${r.q ? "" : "unset"}" data-edit>${r.q ? esc(qtyText(r)) : "填数量"}</button>
        <button class="x" data-remove aria-label="移出">✕</button></div>`;
      }).join("");
    });
    if (holds.length) {
      h += `<h4>待定 <span>${holds.length} 项（不会复制进订单）</span></h4>`;
      h += holds.map((it) => `<div class="orow" data-id="${esc(it.id)}"><div class="nm">${esc(it.name)}<small>${tagHtml(it)}</small></div>
        <button class="go" data-promote>订货</button><button class="x" data-remove aria-label="移出">✕</button></div>`).join("");
    }
    h += `<h4>备注</h4><textarea class="note" id="note" placeholder="给供应商的备注（会附在订单最后）">${esc(today().note || "")}</textarea>`;
    h += `<h4>预览（复制的内容）</h4><div class="preview" id="preview"></div>`;
    body.innerHTML = h;
    renderPreview();
  }
  function openSheet() { histView = null; $("#sheet").hidden = false; renderSheet(); }
  function closeSheet() { $("#sheet").hidden = true; renderAll(); }

  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {}
      ta.remove(); return ok;
    }
  }
  const currentText = () => orderText(histView && histView !== "list" ? histView : day);

  // ---------- 事件 ----------
  function renderAll() { renderTop(); if (DB.prefs.mode === "swipe") renderDeck(); else renderList(); }

  document.querySelector(".seg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]"); if (!b) return;
    DB.prefs.mode = b.dataset.mode; save(); resetRound(); renderAll();
  });
  $("#tags").addEventListener("click", (e) => {
    const b = e.target.closest("[data-tag],[data-by]"); if (!b) return;
    if (b.hasAttribute("data-by")) { DB.prefs.by = byType() ? "tag" : "type"; save(); resetRound(); renderAll(); return; }
    const t = b.dataset.tag; const sel = byType() ? DB.prefs.types : DB.prefs.tags;
    if (!t) sel.length = 0;
    else if (sel.includes(t)) sel.splice(sel.indexOf(t), 1);
    else sel.push(t);
    save(); resetRound(); renderAll();
  });
  $("#cats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    DB.prefs.cat = b.dataset.cat; save(); resetRound(); renderAll();
  });
  $("#statusChips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-status]"); if (!b) return;
    DB.prefs.status = b.dataset.status; save(); renderAll();
  });
  const q = $("#q");
  q.addEventListener("input", () => { query = q.value; $("#qClear").hidden = !query; resetRound(); renderAll(); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") q.blur(); });
  $("#qClear").addEventListener("click", () => { q.value = ""; query = ""; $("#qClear").hidden = true; resetRound(); renderAll(); });

  // 滑卡
  $("#aAdd").addEventListener("click", () => fly(topCard(), "add"));
  $("#aSkip").addEventListener("click", () => fly(topCard(), "skip"));
  $("#aHold").addEventListener("click", () => fly(topCard(), "hold"));
  $("#aUndo").addEventListener("click", undo);
  $("#deck").addEventListener("click", (e) => {
    const rv = e.target.closest("[data-review]");
    if (rv) { passed = new Set(); review = rv.dataset.review; renderDeck(); return; }
    if (e.target.closest("[data-open-order]")) openSheet();
  });

  // 列表
  $("#list").addEventListener("click", (e) => {
    const b = e.target.closest("[data-set]"); if (!b) return;
    const id = b.closest("[data-id]").dataset.id;
    const r = rec(id); const prev = Object.assign({}, r);
    const s = b.dataset.set;
    r.s = r.s === "add" ? undefined : "add";
    undoStack.push({ id, prev, wasPassed: true });
    save(); buzz(10);
    refreshRow(id); renderTop(); if (r.s === "add") renderBadge(true);
  });

  // 订货单
  $("#openOrder").addEventListener("click", openSheet);
  $("#closeOrder").addEventListener("click", () => { if (histView && histView !== "list") { histView = "list"; renderSheet(); } else closeSheet(); });
  $("#histBtn").addEventListener("click", () => { histView = histView === null ? "list" : null; renderSheet(); });
  $("#sheetBody").addEventListener("click", (e) => {
    const hd = e.target.closest("[data-hday]");
    if (hd) { histView = hd.dataset.hday; renderSheet(); return; }
    if (e.target.closest("[data-fillall]")) { const f = fillQueue(null); if (f) openQty(f, true); return; }
    const row = e.target.closest(".orow"); if (!row) return;
    const id = row.dataset.id; const r = rec(id);
    if (e.target.closest("[data-remove]")) { delete r.s; save(); renderSheet(); renderBadge(); toast(`已移出：${byId[id].name}`); }
    else if (e.target.closest("[data-promote]")) { r.s = "add"; save(); renderSheet(); renderBadge(true); }
    else if (e.target.closest("[data-edit]")) openQty(id, false);
  });
  $("#sheetBody").addEventListener("input", (e) => {
    if (e.target.id === "note") { today().note = e.target.value; save(); renderPreview(); }
  });
  $("#printBtn").addEventListener("click", () => { const t = orderText(day); if (!t || /暂无订货/.test(t)) { toast("订货单是空的"); return; } TextPrint.print(t); });
  $("#copyBtn").addEventListener("click", async () => {
    const ok = await copyText(currentText());
    const miss = histView ? 0 : Object.values(today().items).filter((r) => r.s === "add" && !r.q).length;
    toast(!ok ? "复制失败，请长按预览文字手动复制" : miss ? `已复制，但还有 ${miss} 项没填数量` : "已复制，可以直接粘贴发给供应商");
  });

  // ---------- 数量 / 单位弹框 ----------
  let qm = null; // { id, batch, q, u }
  function orderedAdds() {
    const items = today().items; const order = groupOrder();
    return ITEMS.filter((it) => items[it.id] && items[it.id].s === "add")
      .sort((x, y) => order.indexOf(groupOf(x)) - order.indexOf(groupOf(y)));
  }
  function fillQueue(afterId) {
    const list = orderedAdds(); const items = today().items;
    let start = afterId ? list.findIndex((it) => it.id === afterId) + 1 : 0;
    for (let i = 0; i < list.length; i++) { const it = list[(start + i) % list.length]; if (it.id !== afterId && !items[it.id].q) return it.id; }
    return null;
  }
  function openQty(id, batch) {
    const it = byId[id]; const r = rec(id); const last = DB.last[id];
    qm = { id, batch, q: r.q || "", u: r.u || (last && last.u) || it.unit || UNITS[0] };
    renderQty(); $("#qtyModal").hidden = false;
  }
  function closeQty() { $("#qtyModal").hidden = true; qm = null; }
  function renderQty() {
    const it = byId[qm.id]; const last = DB.last[qm.id];
    const units = UNITS.includes(it.unit) || !it.unit ? UNITS.slice() : [it.unit].concat(UNITS);
    if (qm.u && !units.includes(qm.u)) units.unshift(qm.u);
    const list = orderedAdds(); const idx = list.findIndex((x) => x.id === qm.id);
    const left = list.filter((x) => !peek(x.id).q && x.id !== qm.id).length;
    $("#qmName").textContent = it.name;
    $("#qmPos").textContent = list.length ? `${idx + 1} / ${list.length}` : "";
    $("#qmInput").value = fmtN(qm.q);
    $("#qmUnitShow").textContent = qm.u || "";
    $("#qmLast").innerHTML = last && last.q ? `<button class="chip-l" data-last>上次：${esc(fmtN(last.q) + (last.u || ""))}</button>` : "";
    $("#qmQuick").innerHTML = [0.5, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 30].map((n) => `<button class="qk ${Number(qm.q) === n ? "on" : ""}" data-q="${n}">${n}</button>`).join("");
    $("#qmUnits").innerHTML = units.map((u) => `<button class="qk ${qm.u === u ? "on" : ""}" data-u="${esc(u)}">${esc(u)}</button>`).join("");
    $("#qmOk").textContent = qm.batch && left ? `确定，下一项（还剩 ${left}）` : "确定";
  }
  function confirmQty() {
    const q = num(qm.q);
    if (!q) { toast("先选或输入数量"); return; }
    const r = rec(qm.id); r.q = q; r.u = qm.u; r.s = "add";
    DB.last[qm.id] = { q, u: qm.u }; save();
    const next = qm.batch ? fillQueue(qm.id) : null;
    renderSheet(); renderBadge();
    if (next) { qm = null; openQty(next, true); } else closeQty();
  }
  $("#qtyModal").addEventListener("click", (e) => {
    if (e.target.id === "qtyModal" || e.target.closest("[data-close]")) return closeQty();
    const b = e.target.closest("button"); if (!b || !qm) return;
    if (b.dataset.q) { qm.q = Number(b.dataset.q); buzz(8); }
    else if (b.dataset.u) { qm.u = b.dataset.u; buzz(8); }
    else if (b.hasAttribute("data-last")) { const l = DB.last[qm.id]; qm.q = l.q; qm.u = l.u || qm.u; }
    else if (b.dataset.step) qm.q = Math.max(0, Math.round((num(qm.q) + Number(b.dataset.step)) * 100) / 100) || "";
    else if (b.id === "qmOk") return confirmQty();
    else if (b.id === "qmClear") { const r = rec(qm.id); delete r.q; delete r.u; save(); renderSheet(); return closeQty(); }
    else if (b.id === "qmCustomOk") { const v = $("#qmCustom").value.trim(); if (v) { qm.u = v.slice(0, 6); $("#qmCustom").value = ""; } }
    else return;
    renderQty();
  });
  $("#qmInput").addEventListener("input", (e) => { qm.q = e.target.value; $("#qmQuick").querySelectorAll(".qk").forEach((b) => b.classList.toggle("on", Number(b.dataset.q) === Number(qm.q))); });
  $("#qmInput").addEventListener("focus", (e) => setTimeout(() => e.target.select(), 0));
  $("#resetBtn").addEventListener("click", () => {
    if (!resetArm) { resetArm = true; $("#resetBtn").textContent = "再点一次确认"; setTimeout(() => { resetArm = false; const b = $("#resetBtn"); if (b) b.textContent = "清空今天"; }, 3000); return; }
    DB.days[day] = { items: {}, note: "" }; undoStack.length = 0; resetRound(); save(); renderSheet(); renderBadge(); toast("今天的记录已清空");
  });

  // 跨天自动切换（凌晨 CUTOFF 点之后算新的一天）
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    const d = bizDate();
    if (d !== day) { day = d; undoStack.length = 0; resetRound(); prune(); save(); renderAll(); if (!$("#sheet").hidden) renderSheet(); toast("新的一天，已开始新的盘点"); }
  });

  window.App = {
    onPinyinReady() { if (ITEMS.some((it) => !it.py)) { Fuzzy.prepare(ITEMS); if (query) renderAll(); } },
  };
  if (window.pinyinPro) window.App.onPinyinReady();
  renderAll();
})();
