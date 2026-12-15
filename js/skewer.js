// 烤串库存：每种烤串记“已穿”和“未穿”；不穿串的烧烤食材只记一个库存。默认单位是盒（config 里 SKEWER_UNIT），弹框里可按食材改
(function () {
  "use strict";
  const ALL = (window.ITEMS || []).filter((x) => x && x.id && x.name);
  const ITEMS0 = ALL.filter((it) => (it.tags || []).includes("烧烤"));
  const CATS = (window.BBQ_CATS || []).slice();
  ITEMS0.forEach((it) => { if (it.cat && !CATS.includes(it.cat)) CATS.push(it.cat); });
  if (ITEMS0.some((it) => !it.cat)) CATS.push("其他");
  const catOf = (it) => it.cat || "其他";
  // 小分类只用来排序（同类挨在一起），页面上不显示
  const ITEMS = ITEMS0.map((it, i) => [it, i]).sort((x, y) => CATS.indexOf(catOf(x[0])) - CATS.indexOf(catOf(y[0])) || x[1] - y[1]).map((x) => x[0]);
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

  // 字段：a = 已穿，r = 未穿，s = 库存(不穿串的)，t = 已穿的目标数(长期保存，单位跟已穿一样)
  const fieldsOf = (it) => (it.skewer ? ["a", "r"] : ["s"]);
  const FIELD = { a: "已穿", r: "未穿", s: "库存", t: "目标" };
  const DEF_UNIT = window.SKEWER_UNIT || "盒";
  const SK_UNITS = (window.SKEWER_UNITS || ["盒", "串", "斤", "袋", "个", "只"]).slice();
  DB.units = DB.units || {}; // 按“食材:字段”记住改过的单位
  const unitOf = (it, f) => DB.units[`${it.id}:${f === "t" ? (it.skewer ? "a" : "s") : f}`] || DEF_UNIT;
  const need = (it) => { const t = DB.targets[it.id]; if (!it.skewer || !t) return 0; return Math.max(0, t - (peek(it.id).a || 0)); };
  // 要进多少：穿串的 = 目标 − 已穿 − 未穿（已穿和未穿单位一样才能算；单位不同时，未穿为 0 就按要穿的数算）；不穿串的 = 目标 − 库存
  function restock(it) {
    const t = DB.targets[it.id]; if (!t) return 0; const r = peek(it.id);
    if (!it.skewer) return Math.max(0, Math.round((t - (r.s || 0)) * 100) / 100);
    if (unitOf(it, "a") === unitOf(it, "r")) return Math.max(0, Math.round((t - (r.a || 0) - (r.r || 0)) * 100) / 100);
    return r.r ? 0 : need(it);
  }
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
    let list = ITEMS.slice();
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
    const main = it.skewer ? "a" : "s"; const gap = it.skewer ? n : restock(it);
    const badge = t ? (gap > 0 ? `<span class="needb">${it.skewer ? "还要穿" : "差"} ${gap} ${esc(unitOf(it, main))}</span>` : has(peek(it.id)[main]) ? `<span class="okb">够了</span>` : "") : "";
    const cls = t && has(peek(it.id)[main]) ? (gap > 0 ? "need" : "done") : "";
    return `<div class="sk-row ${cls}" data-id="${esc(it.id)}">
      <div class="sk-l1"><button class="sk-name" data-target>${esc(it.name)} ${badge}<small>${t ? `目标 ${t} ${esc(unitOf(it, main))}` : "设目标"}</small></button>
      <button class="sk-ord ${ordered ? "on" : ""}" data-order>${ordered ? "✓ 已订" : "订"}</button></div>
      <div class="sk-l2 ${it.skewer ? "" : "one"}">${fieldsOf(it).map((f) => cntBtn(it, f)).join("")}</div></div>`;
  }
  function render() {
    $("#dayLabel").textContent = fmtDay(day);
    const pool = ITEMS;
    const nNeed = pool.filter((it) => need(it) > 0).length, nTodo = pool.filter((it) => !counted(it)).length;
    $("#filters").innerHTML = [["all", "全部", pool.length], ["todo", "未盘", nTodo], ["need", "要穿", nNeed]]
      .map(([k, l, n]) => `<button class="chip ${DB.prefs.filter === k ? "on" : ""}" data-filter="${k}">${l} <span class="n">${n}</span></button>`).join("");

    const allNeed = ITEMS.filter((it) => need(it) > 0);
    const pd = prevDay();
    $("#summary").innerHTML = `<div class="stat"><b>${ITEMS.filter(counted).length}/${ITEMS.length}</b>已盘</div>
      <div class="stat ${allNeed.length ? "warn" : ""}"><b>${allNeed.length}</b>项要穿</div>
      ${pd && !Object.keys(today()).length ? `<button class="ghost" data-copyprev>沿用 ${fmtDay(pd).split(" ")[0]} 的数</button>` : ""}`;

    const v = visible();
    const o = orderDB(); const od = ((o.days || {})[day] || {}).items || {};
    if (!v.length) { $("#list").innerHTML = `<div class="hint" style="padding:40px 0">${query.trim() ? `没找到“${esc(query)}”` : DB.prefs.filter === "need" ? "没有要穿的，都够了" : DB.prefs.filter === "todo" ? "都盘完了" : "这个分类下还没有食材"}</div>`; return; }
    $("#list").innerHTML = v.map((it) => rowHtml(it, od[it.id] && od[it.id].s === "add")).join("");
  }

  // ---------- 数字弹框 ----------
  let nm = null; // { id, f, v }
  // 快捷数字按单位给：串数一般大，盒/斤等一般小
  const quickFor = (f, u) => u === "串" ? (f === "t" ? [10, 20, 30, 40, 50, 60, 80, 100, 120, 150, 200, 300] : [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100])
    : (f === "t" ? [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30] : [0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12]);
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
    const u = unitOf(it, nm.f);
    $("#nmUnits").innerHTML = nm.f === "t" ? "" : SK_UNITS.concat(SK_UNITS.includes(u) ? [] : [u]).map((x) => `<button class="qk ${x === u ? "on" : ""}" data-u="${esc(x)}">${esc(x)}</button>`).join("");
    $("#nmQuick").innerHTML = quickFor(nm.f, u).map((n) => `<button class="qk ${has(nm.v) && Number(nm.v) === n ? "on" : ""}" data-q="${n}">${n}</button>`).join("");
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
    else if (b.dataset.u != null) { const key = `${nm.id}:${nm.f}`; if (b.dataset.u === DEF_UNIT) delete DB.units[key]; else DB.units[key] = b.dataset.u; save(); buzz(8); }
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
    {
      const g = ITEMS.filter((it) => fieldsOf(it).some((f) => has(peek(it.id)[f])));
      out += "\n" + g.map((it) => {
        const r = peek(it.id); const n = need(it);
        const parts = fieldsOf(it).filter((f) => has(r[f])).map((f) => `${FIELD[f]}${r[f]}${unitOf(it, f)}`);
        return `${it.name} ${parts.join(" / ")}${n ? `（还要穿${n}${unitOf(it, "a")}）` : ""}`;
      }).join("\n") + "\n";
    }
    const nd = ITEMS.filter((it) => need(it) > 0);
    if (nd.length) out += `\n【要穿】` + nd.map((it) => `${it.name}${need(it)}${unitOf(it, "a")}`).join("、");
    return out.trim();
  }
  // ---------- 汇总：要串 / 要进 / 差多少 ----------
  function summary() {
    const chuan = ITEMS.filter((it) => need(it) > 0);
    const jin = ITEMS.filter((it) => restock(it) > 0);
    const withT = ITEMS.filter((it) => DB.targets[it.id]);
    const ok = withT.filter((it) => !need(it) && !restock(it) && has(peek(it.id)[it.skewer ? "a" : "s"]));
    const noT = ITEMS.length - withT.length;
    const todo = withT.filter((it) => !counted(it)).length;
    return { chuan, jin, ok, noT, todo };
  }
  function summaryText() {
    const S = summary();
    let out = `【烤串汇总】${fmtDay(day)}\n`;
    out += `\n要串：\n` + (S.chuan.length ? S.chuan.map((it) => `${it.name} 差${need(it)}${unitOf(it, "a")}`).join("\n") : "（没有）") + "\n";
    out += `\n要进：\n` + (S.jin.length ? S.jin.map((it) => `${it.name} 差${restock(it)}${unitOf(it, it.skewer ? "a" : "s")}`).join("\n") : "（没有）");
    return out.trim();
  }
  function renderSummary() {
    const S = summary(); const o = orderDB(); const od = ((o.days || {})[day] || {}).items || {};
    const row = (it, n, u, sub, ord) => `<div class="orow" data-id="${esc(it.id)}"><div class="nm">${esc(it.name)}<small>${sub}</small></div>
      <span class="qpill">差 ${n}${esc(u)}</span>${ord ? `<button class="sk-ord ${od[it.id] && od[it.id].s === "add" ? "on" : ""}" data-order>${od[it.id] && od[it.id].s === "add" ? "✓ 已订" : "订"}</button>` : ""}</div>`;
    let h = "";
    if (S.todo) h += `<div class="hint" style="text-align:left;margin-bottom:8px">还有 ${S.todo} 样设了目标但今天没盘，按 0 算。</div>`;
    h += `<h4>要串 <span>${S.chuan.length} 样</span></h4>` + (S.chuan.length ? S.chuan.map((it) => { const r = peek(it.id); return row(it, need(it), unitOf(it, "a"), `已穿 ${r.a || 0} / 目标 ${DB.targets[it.id]}${esc(unitOf(it, "a"))}`, false); }).join("") : `<div class="hint" style="padding:10px 0">都够了</div>`);
    h += `<h4>要进 <span>${S.jin.length} 样</span></h4>` + (S.jin.length ? S.jin.map((it) => { const r = peek(it.id); const u = unitOf(it, it.skewer ? "a" : "s");
      const sub = it.skewer ? `已穿 ${r.a || 0}${esc(unitOf(it, "a"))} + 未穿 ${r.r || 0}${esc(unitOf(it, "r"))} / 目标 ${DB.targets[it.id]}${esc(u)}` : `库存 ${r.s || 0} / 目标 ${DB.targets[it.id]}${esc(u)}`;
      return row(it, restock(it), u, sub, true); }).join("") : `<div class="hint" style="padding:10px 0">都够了</div>`);
    h += `<h4>够了 <span>${S.ok.length} 样</span></h4><div class="hint" style="text-align:left">${S.ok.map((it) => esc(it.name)).join("、") || "—"}</div>`;
    if (S.noT) h += `<div class="hint" style="text-align:left;margin-top:14px">另有 ${S.noT} 样没设目标，不算在汇总里。点食材名就能设。</div>`;
    $("#sumBody").innerHTML = h;
    $("#sumDay").textContent = fmtDay(day);
  }
  $("#sumBtn").addEventListener("click", () => { renderSummary(); $("#sumSheet").hidden = false; });
  $("#sumClose").addEventListener("click", () => { $("#sumSheet").hidden = true; render(); });
  $("#sumBody").addEventListener("click", (e) => {
    const b = e.target.closest("[data-order]"); if (!b) return;
    const id = b.closest("[data-id]").dataset.id; const on = toggleOrder(id); buzz(10);
    toast(on ? `已加入订货单：${byId[id].name}` : `已移出订货单：${byId[id].name}`); renderSummary();
  });
  $("#sumCopy").addEventListener("click", async () => toast((await copyText(summaryText())) ? "汇总已复制" : "复制失败"));
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
    }
  }

  // ---------- 事件 ----------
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
    if (e.target.closest("[data-target]")) openNum(id, "t");
  });
  $("#printBtn").addEventListener("click", () => TextPrint.print(stockText()));
  $("#sumPrint").addEventListener("click", () => TextPrint.print(summaryText()));
  $("#copyBtn").addEventListener("click", async () => toast((await copyText(stockText())) ? "盘点已复制" : "复制失败"));
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { const d = bizDate(); if (d !== day) { day = d; render(); toast("新的一天"); } else render(); } });

  render();
})();
