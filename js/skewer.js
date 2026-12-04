// 烤串库存：每种烤串记“已穿（串）”和“未穿（原料单位）”；不穿串的烧烤食材只记一个库存
(function () {
  "use strict";
  const ALL = (window.ITEMS || []).filter((x) => x && x.id && x.name);
  const ITEMS = ALL.filter((it) => (it.tags || []).includes("烧烤"));
  const CATS = (window.BBQ_CATS || []).slice();
  ITEMS.forEach((it) => { if (it.cat && !CATS.includes(it.cat)) CATS.push(it.cat); });
  if (ITEMS.some((it) => !it.cat)) CATS.push("其他");
  const catOf = (it) => it.cat || "其他";
  const CUTOFF = Number(window.DAY_CUTOFF_HOUR ?? 5);
  const KEY = "bbq-skewer-v1";
  const ORDER_KEY = "bbq-inv-v1"; // 订货页的数据，用来“加入订货单”
  Fuzzy.prepare(ITEMS);
  const byId = Object.fromEntries(ITEMS.map((x) => [x.id, x]));

  // ---------- 存储 ----------
  let DB;
  try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { DB = {}; }
  DB.days = DB.days || {};
  DB.targets = DB.targets || {};
  DB.prefs = Object.assign({ cat: "", filter: "all" }, DB.prefs || {});
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };

  function bizDate(d = new Date()) {
    const t = new Date(d.getTime() - CUTOFF * 3600e3);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  }
  const WEEK = "日一二三四五六";
  function fmtDay(s) { const [y, m, d] = s.split("-").map(Number); const t = new Date(y, m - 1, d); return `${t.getMonth() + 1}月${t.getDate()}日 周${WEEK[t.getDay()]}`; }
  let day = bizDate();
  const today = () => (DB.days[day] = DB.days[day] || {});
  const rec = (id) => { const d = today(); return (d[id] = d[id] || {}); };
  const peek = (id) => today()[id] || {};
  function prevDay() { return Object.keys(DB.days).filter((k) => k < day && Object.keys(DB.days[k]).length).sort().pop(); }
  (function prune() { const ks = Object.keys(DB.days).sort(); while (ks.length > 30) delete DB.days[ks.shift()]; })();

  // ---------- 工具 ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v) => { const n = parseFloat(v); return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null; };
  const has = (v) => v != null && v !== "";
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 1600); }
  const buzz = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  // 字段：a = 已穿(串)，r = 未穿(原料单位)，s = 库存(不穿串的)，t = 目标串数(长期保存)
  const fieldsOf = (it) => (it.skewer ? ["a", "r"] : ["s"]);
  const FIELD = { a: "已穿", r: "未穿", s: "库存", t: "备货目标（已穿）" };
  const unitOf = (it, f) => (f === "a" || f === "t" ? "串" : it.unit || "");
  const need = (it) => { const t = DB.targets[it.id]; if (!it.skewer || !t) return 0; return Math.max(0, t - (peek(it.id).a || 0)); };
  const counted = (it) => fieldsOf(it).every((f) => has(peek(it.id)[f]));

  // 订货单联动
  function orderDB() { try { return JSON.parse(localStorage.getItem(ORDER_KEY)) || {}; } catch (e) { return {}; } }
  function isOrdered(id) { const o = orderDB(); const d = (o.days || {})[day]; return !!(d && d.items && d.items[id] && d.items[id].s === "add"); }
  function toggleOrder(id) {
    const o = orderDB(); o.days = o.days || {};
    const d = (o.days[day] = o.days[day] || { items: {}, note: "" });
    const r = (d.items[id] = d.items[id] || {});
    if (r.s === "add") delete r.s; else r.s = "add";
    try { localStorage.setItem(ORDER_KEY, JSON.stringify(o)); } catch (e) {}
    return r.s === "add";
  }

  // ---------- 列表 ----------
  let query = "";
  function visible() {
    let list = DB.prefs.cat ? ITEMS.filter((it) => catOf(it) === DB.prefs.cat) : ITEMS.slice();
    const f = DB.prefs.filter;
    if (f === "need") list = list.filter((it) => need(it) > 0);
    else if (f === "todo") list = list.filter((it) => !counted(it));
    if (query.trim()) { const hits = Fuzzy.search(list, query) || []; list = hits; }
    return list;
  }
  function cntBtn(it, f) {
    const v = peek(it.id)[f];
    return `<button class="cnt ${has(v) ? "" : "unset"}" data-f="${f}"><span>${FIELD[f]}</span><b>${has(v) ? `${esc(v)}<i>${esc(unitOf(it, f))}</i>` : "点击填写"}</b></button>`;
  }
  function rowHtml(it, ordered) {
    const t = DB.targets[it.id]; const n = need(it);
    const badge = it.skewer && t ? (n > 0 ? `<span class="needb">还要穿 ${n} 串</span>` : has(peek(it.id).a) ? `<span class="okb">够了</span>` : "") : "";
    const cls = it.skewer && t && has(peek(it.id).a) ? (n > 0 ? "need" : "done") : "";
    return `<div class="sk-row ${cls}" data-id="${esc(it.id)}">
      <div class="sk-l1"><button class="sk-name" data-target>${esc(it.name)} ${badge}${it.skewer ? `<small>${t ? `目标 ${t} 串` : "设目标"}</small>` : ""}</button>
      <button class="sk-ord ${ordered ? "on" : ""}" data-order>${ordered ? "✓ 已订" : "订"}</button></div>
      <div class="sk-l2 ${it.skewer ? "" : "one"}">${fieldsOf(it).map((f) => cntBtn(it, f)).join("")}</div></div>`;
  }
  function render() {
    $("#dayLabel").textContent = fmtDay(day);
    $("#cats").innerHTML = `<button class="chip ${DB.prefs.cat ? "" : "on"}" data-cat="">全部 <span class="n">${ITEMS.length}</span></button>` +
      CATS.map((c) => `<button class="chip ${DB.prefs.cat === c ? "on" : ""}" data-cat="${esc(c)}">${esc(c)} <span class="n">${ITEMS.filter((it) => catOf(it) === c).length}</span></button>`).join("");
    const pool = DB.prefs.cat ? ITEMS.filter((it) => catOf(it) === DB.prefs.cat) : ITEMS;
    const nNeed = pool.filter((it) => need(it) > 0).length, nTodo = pool.filter((it) => !counted(it)).length;
    $("#filters").innerHTML = [["all", "全部", pool.length], ["todo", "未盘", nTodo], ["need", "要穿", nNeed]]
      .map(([k, l, n]) => `<button class="chip ${DB.prefs.filter === k ? "on" : ""}" data-filter="${k}">${l} <span class="n">${n}</span></button>`).join("");

    const totalA = ITEMS.reduce((s, it) => s + (peek(it.id).a || 0), 0);
    const allNeed = ITEMS.filter((it) => need(it) > 0);
    const pd = prevDay();
    $("#summary").innerHTML = `<div class="stat"><b>${ITEMS.filter(counted).length}/${ITEMS.length}</b>已盘</div>
      <div class="stat"><b>${Math.round(totalA * 100) / 100}</b>已穿(串)</div>
      <div class="stat ${allNeed.length ? "warn" : ""}"><b>${allNeed.length}</b>项要穿</div>
      ${pd && !Object.keys(today()).length ? `<button class="ghost" data-copyprev>沿用 ${fmtDay(pd).split(" ")[0]} 的数</button>` : ""}`;

    const v = visible();
    const o = orderDB(); const od = ((o.days || {})[day] || {}).items || {};
    if (!v.length) { $("#list").innerHTML = `<div class="hint" style="padding:40px 0">${query.trim() ? `没找到“${esc(query)}”` : DB.prefs.filter === "need" ? "没有要穿的，都够了" : DB.prefs.filter === "todo" ? "都盘完了" : "这个分类下还没有食材"}</div>`; return; }
    let h = "";
    if (query.trim()) h = v.map((it) => rowHtml(it, od[it.id] && od[it.id].s === "add")).join("");
    else CATS.forEach((c) => {
      const g = v.filter((it) => catOf(it) === c); if (!g.length) return;
      h += `<div class="grp"><span>${esc(c)}</span><span>${g.length} 项</span></div>` + g.map((it) => rowHtml(it, od[it.id] && od[it.id].s === "add")).join("");
    });
    $("#list").innerHTML = h;
  }

  // ---------- 数字弹框 ----------
  let nm = null; // { id, f, v }
  const QUICK = { a: [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100], t: [10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300], r: [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 20], s: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20] };
  function seq() { // 盘点顺序：当前列表里每个食材的每个字段
    const out = []; visible().forEach((it) => fieldsOf(it).forEach((f) => out.push([it.id, f]))); return out;
  }
  function openNum(id, f) {
    const cur = f === "t" ? DB.targets[id] : peek(id)[f];
    nm = { id, f, v: has(cur) ? cur : "" };
    renderNum(); $("#numModal").hidden = false;
  }
  function renderNum() {
    const it = byId[nm.id];
    $("#nmName").textContent = it.name;
    $("#nmField").textContent = FIELD[nm.f];
    $("#nmInput").value = has(nm.v) ? nm.v : "";
    $("#nmUnit").textContent = unitOf(it, nm.f);
    const pd = prevDay(); const pv = pd && DB.days[pd][nm.id] && DB.days[pd][nm.id][nm.f];
    $("#nmHint").innerHTML = nm.f !== "t" && has(pv) ? `<button class="chip-l" data-prev="${esc(pv)}">昨天：${esc(pv)}${esc(unitOf(it, nm.f))}</button>` : "";
    $("#nmQuick").innerHTML = QUICK[nm.f].map((n) => `<button class="qk ${has(nm.v) && Number(nm.v) === n ? "on" : ""}" data-q="${n}">${n}</button>`).join("");
    $("#nmNext").style.display = nm.f === "t" ? "none" : "";
    $("#nmOk").className = nm.f === "t" ? "primary" : "ghost";
  }
  function commit() {
    const v = num(nm.v);
    if (nm.f === "t") { if (v) DB.targets[nm.id] = v; else delete DB.targets[nm.id]; }
    else { const r = rec(nm.id); if (v == null) delete r[nm.f]; else r[nm.f] = v; }
    save();
  }
  function closeNum() { $("#numModal").hidden = true; nm = null; render(); }
  $("#numModal").addEventListener("click", (e) => {
    if (e.target.id === "numModal" || e.target.closest("[data-close]")) return closeNum();
    const b = e.target.closest("button"); if (!b || !nm) return;
    if (b.dataset.q != null) { nm.v = Number(b.dataset.q); buzz(8); }
    else if (b.dataset.prev != null) nm.v = Number(b.dataset.prev);
    else if (b.dataset.step) { const n = (num(nm.v) || 0) + Number(b.dataset.step); nm.v = Math.max(0, Math.round(n * 100) / 100); }
    else if (b.id === "nmClear") { nm.v = ""; commit(); return closeNum(); }
    else if (b.id === "nmOk") { commit(); return closeNum(); }
    else if (b.id === "nmNext") {
      commit();
      const s = seq(); const i = s.findIndex(([id, f]) => id === nm.id && f === nm.f);
      const nx = s[i + 1];
      if (!nx) { toast("这一组盘完了"); return closeNum(); }
      render(); openNum(nx[0], nx[1]);
      const row = document.querySelector(`.sk-row[data-id="${CSS.escape(nx[0])}"]`); if (row) row.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    else return;
    renderNum();
  });
  $("#nmInput").addEventListener("input", (e) => { nm.v = e.target.value; $("#nmQuick").querySelectorAll(".qk").forEach((b) => b.classList.toggle("on", e.target.value !== "" && Number(b.dataset.q) === Number(e.target.value))); });
  $("#nmInput").addEventListener("focus", (e) => setTimeout(() => e.target.select(), 0));

  // ---------- 文本 ----------
  function stockText() {
    let out = `【烤串库存】${fmtDay(day)}\n`;
    CATS.forEach((c) => {
      const g = ITEMS.filter((it) => catOf(it) === c && fieldsOf(it).some((f) => has(peek(it.id)[f])));
      if (!g.length) return;
      out += `\n— ${c} —\n` + g.map((it) => {
        const r = peek(it.id); const n = need(it);
        const parts = fieldsOf(it).filter((f) => has(r[f])).map((f) => `${FIELD[f]}${r[f]}${unitOf(it, f)}`);
        return `${it.name} ${parts.join(" / ")}${n ? `（还要穿${n}串）` : ""}`;
      }).join("\n") + "\n";
    });
    const nd = ITEMS.filter((it) => need(it) > 0);
    if (nd.length) out += `\n【要穿】` + nd.map((it) => `${it.name}${need(it)}串`).join("、");
    return out.trim();
  }
  function needText() {
    const nd = ITEMS.filter((it) => need(it) > 0);
    if (!nd.length) return "";
    return `【${fmtDay(day)} 要穿的串】\n` + CATS.map((c) => nd.filter((it) => catOf(it) === c).map((it) => `${it.name} ${need(it)}串`).join("\n")).filter(Boolean).join("\n");
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
    }
  }

  // ---------- 事件 ----------
  $("#cats").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; DB.prefs.cat = b.dataset.cat; save(); render(); });
  $("#filters").addEventListener("click", (e) => { const b = e.target.closest("[data-filter]"); if (!b) return; DB.prefs.filter = b.dataset.filter; save(); render(); });
  const q = $("#q");
  q.addEventListener("input", () => { query = q.value; $("#qClear").hidden = !query; render(); });
  q.addEventListener("keydown", (e) => { if (e.key === "Enter") q.blur(); });
  $("#qClear").addEventListener("click", () => { q.value = ""; query = ""; $("#qClear").hidden = true; render(); });
  $("#summary").addEventListener("click", (e) => {
    if (!e.target.closest("[data-copyprev]")) return;
    const pd = prevDay(); if (!pd) return;
    DB.days[day] = JSON.parse(JSON.stringify(DB.days[pd])); save(); render(); toast("已沿用上次的数，改有变化的就行");
  });
  $("#list").addEventListener("click", (e) => {
    const row = e.target.closest(".sk-row"); if (!row) return;
    const id = row.dataset.id;
    const c = e.target.closest("[data-f]");
    if (c) return openNum(id, c.dataset.f);
    if (e.target.closest("[data-order]")) { const on = toggleOrder(id); buzz(10); toast(on ? `已加入订货单：${byId[id].name}` : `已移出订货单：${byId[id].name}`); return render(); }
    if (e.target.closest("[data-target]") && byId[id].skewer) openNum(id, "t");
  });
  $("#copyBtn").addEventListener("click", async () => toast((await copyText(stockText())) ? "盘点已复制" : "复制失败"));
  $("#needBtn").addEventListener("click", async () => {
    const t = needText(); if (!t) return toast("还没有要穿的（先给烤串设目标串数）");
    toast((await copyText(t)) ? "要穿的清单已复制" : "复制失败");
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { const d = bizDate(); if (d !== day) { day = d; render(); toast("新的一天"); } else render(); } });

  render();
})();
