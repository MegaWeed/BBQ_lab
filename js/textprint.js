// 把一段文字通过 Star PassPRNT App 打到店里的小票打印机（订货页、烤串页共用）。
// 用法：TextPrint.print(文字) 。打完 App 会跳回本页，带 passprnt_code，这里提示结果。
(function () {
  "use strict";
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = `<meta name="format-detection" content="telephone=no"><style>body{width:576px;margin:0;font-family:sans-serif;color:#000}.l{font-size:32px;line-height:1.35;white-space:pre-wrap;word-break:break-all}.h{font-size:42px;font-weight:bold;margin-bottom:8px}.g{font-size:34px;font-weight:bold;margin-top:14px;border-bottom:3px solid #000}.s{font-size:22px;margin-top:20px}</style>`;
  function toHtml(text) {
    const lines = String(text).split("\n");
    const now = new Date();
    const ts = now.toLocaleString("zh-CN", { hour12: false });
    let h = "";
    lines.forEach((ln, i) => {
      if (!ln.trim()) { h += `<div style="height:14px"></div>`; return; }
      const cls = i === 0 ? "h" : /^—.*—$|^【.*】$|：$/.test(ln.trim()) ? "g" : "l";
      h += `<div class="${cls}">${esc(ln)}</div>`;
    });
    return `<html><head>${css}</head><body>${h}<div class="s">打印时间 ${esc(ts)}</div><br><br></body></html>`;
  }
  function print(text) {
    const port = window.INV_PRINTER;
    if (!port) { alert("没有设置打印机（data/config.js 的 INV_PRINTER）"); return; }
    const back = location.href.split(/[?#]/)[0] + "?pp=1" + location.hash;
    location.href = "starpassprnt://v1/print/nopreview?back=" + encodeURIComponent(back) + "&port=" + encodeURIComponent(port) + "&size=3&html=" + encodeURIComponent(toHtml(text));
  }
  // 打完跳回来：去掉网址上的参数，提示结果
  function afterPrint() {
    const sp = new URLSearchParams(location.search);
    if (!sp.has("pp")) return;
    const code = sp.get("passprnt_code"), msg = sp.get("passprnt_message") || "";
    history.replaceState(null, "", location.href.split(/[?#]/)[0] + location.hash);
    const t = document.getElementById("toast"); if (!t) return;
    t.textContent = code === null ? "已返回" : code === "0" ? "打印完成" : `打印失败：${msg || code}，检查 WiFi 和打印机`;
    t.classList.add("on"); setTimeout(() => t.classList.remove("on"), 3500);
  }
  window.TextPrint = { print, toHtml };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", afterPrint); else afterPrint();
})();
