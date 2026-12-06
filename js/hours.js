// 工时计算：一周七天（周一到周日），每天记“来”和“走”的时间，自动算每天和整周的工时
(function () {
  "use strict";
  const KEY = "bbq-hours-v1";
  const KEEP_WEEKS = 26;
  const NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

  // ---------- 存储：{ weeks: { "周一日期": { "0".."6": { in: "HH:MM", out: "HH:MM" } } }, who } ----------
  let DB;
  try { DB = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { DB = {}; }
  DB.weeks = DB.weeks || {};
  DB.who = DB.who || "";
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) {} };
  (function prune() { const ks = Object.keys(DB.weeks).sort(); while (ks.length > KEEP_WEEKS) delete DB.weeks[ks.shift()]; })();

  // ---------- 日期 ----------
  const pad = (n) => String(n).padStart(2, "0");
  const key = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parse = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const mondayOf = (d) => addDays(d, -((d.getDay() + 6) % 7));
  const md = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
  const thisMonday = () => key(mondayOf(new Date()));
  let wk = thisMonday();
  const week = () => (DB.weeks[wk] = DB.weeks[wk] || {});
  const peek = (i) => (DB.weeks[wk] || {})[i] || {};

  // ---------- 计算 ----------
  const mins = (t) => { if (!t) return null; const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  // 返回分钟数；走的时间不晚于来的时间，按跨夜算（加 24 小时）
  function worked(r) {
    const a = mins(r.in), b = mins(r.out);
    if (a == null || b == null) return null;
    return b > a ? b - a : b + 1440 - a;
  }
  const overnight = (r) => r.in && r.out && mins(r.out) <= mins(r.in);
  const hm = (m) => `${Math.floor(m / 60)}小时${m % 60 ? (m % 60) + "分" : ""}`;
  const dec = (m) => Math.round((m / 60) * 100) / 100;

  // ---------- 工具 ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let toastT;
  function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("on"), 1600); }

  // ---------- 渲染 ----------
  function render() {
    const mon = parse(wk); const todayK = key(new Date());
    $("#wkLabel").textContent = `${md(mon)} – ${md(addDays(mon, 6))}`;
    $("#wkSub").innerHTML = wk === thisMonday() ? "本周" : `${wk < thisMonday() ? "以前的周" : "以后的周"} <button data-thiswk>回到本周</button>`;
    let h = "";
    for (let i = 0; i < 7; i++) {
      const d = addDays(mon, i); const r = peek(i); const w = worked(r);
      h += `<div class="hr-day ${w != null ? "has" : ""} ${key(d) === todayK ? "today" : ""}" data-i="${i}">
        <div class="hr-d"><b>${NAMES[i]}</b><small>${md(d)}</small></div>
        <div class="hr-t ${r.in ? "" : "blank"}"><label>来</label><span class="v">${r.in ? esc(r.in) : "点这里"}</span><input type="time" step="300" data-f="in" value="${esc(r.in || "")}" aria-label="${NAMES[i]} 来的时间"></div>
        <div class="hr-t ${r.out ? "" : "blank"}"><label>走</label><span class="v">${r.out ? esc(r.out) : "点这里"}</span><input type="time" step="300" data-f="out" value="${esc(r.out || "")}" aria-label="${NAMES[i]} 走的时间"></div>
        <div class="hr-h">${w != null ? `<b>${dec(w)}</b><small>小时${overnight(r) ? " · 跨夜" : ""}</small><br>` : `<small>—</small><br>`}${r.in || r.out ? `<button class="x" data-clear>清除</button>` : ""}</div>
      </div>`;
    }
    $("#days").innerHTML = h;
    renderTotal();
  }
  function totals() {
    let m = 0, n = 0;
    for (let i = 0; i < 7; i++) { const w = worked(peek(i)); if (w != null) { m += w; n++; } }
    return { m, n };
  }
  function renderTotal() {
    const { m, n } = totals();
    $("#total").textContent = `${dec(m)} 小时`;
    $("#totalSub").textContent = n ? `${n} 天 · ${hm(m)}` : "还没有记录";
  }
  function weekText() {
    const mon = parse(wk); const { m, n } = totals();
    let out = `【工时】${DB.who ? DB.who + " " : ""}${md(mon)} – ${md(addDays(mon, 6))}\n`;
    for (let i = 0; i < 7; i++) {
      const r = peek(i); const w = worked(r);
      if (w != null) out += `${NAMES[i]} ${md(addDays(mon, i))}  ${r.in}–${r.out}${overnight(r) ? "(次日)" : ""}  ${dec(w)}小时\n`;
      else if (r.in || r.out) out += `${NAMES[i]} ${md(addDays(mon, i))}  ${r.in || "?"}–${r.out || "?"}  （没填完）\n`;
    }
    out += `合计：${dec(m)}小时（${n}天）`;
    return out;
  }
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); return true; } catch (e) {
      const ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e2) {} ta.remove(); return ok;
    }
  }

  // ---------- 事件 ----------
  $("#days").addEventListener("change", (e) => {
    const inp = e.target.closest("input[data-f]"); if (!inp) return;
    const i = inp.closest("[data-i]").dataset.i; const w = week();
    const r = (w[i] = w[i] || {}); if (inp.value) r[inp.dataset.f] = inp.value; else delete r[inp.dataset.f];
    if (!r.in && !r.out) delete w[i];
    save(); render();
  });
  $("#days").addEventListener("click", (e) => {
    const inp = e.target.closest("input[data-f]");
    if (inp) { try { inp.showPicker && inp.showPicker(); } catch (err) {} return; } // 电脑浏览器点了不一定弹选择器
    const b = e.target.closest("[data-clear]"); if (!b) return;
    const i = b.closest("[data-i]").dataset.i; delete week()[i]; save(); render();
  });
  $("#wkSub").addEventListener("click", (e) => { if (e.target.closest("[data-thiswk]")) { wk = thisMonday(); disarm(); render(); } });
  $("#prevWk").addEventListener("click", () => { wk = key(addDays(parse(wk), -7)); disarm(); render(); });
  $("#nextWk").addEventListener("click", () => { wk = key(addDays(parse(wk), 7)); disarm(); render(); });
  const who = $("#who"); who.value = DB.who;
  who.addEventListener("input", () => { DB.who = who.value.trim(); save(); });
  $("#copyBtn").addEventListener("click", async () => toast((await copyText(weekText())) ? "已复制" : "复制失败"));
  // 清空本周：点两下才清，防止误删
  let armed = false, armT;
  function disarm() { armed = false; clearTimeout(armT); $("#clearBtn").textContent = "清空本周"; }
  $("#clearBtn").addEventListener("click", () => {
    if (!armed) { armed = true; $("#clearBtn").textContent = "再点一次"; armT = setTimeout(disarm, 3000); return; }
    delete DB.weeks[wk]; save(); disarm(); render(); toast("这一周已清空");
  });
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") render(); });

  render();
})();
