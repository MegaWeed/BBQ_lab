// 模糊搜索：名称 / 别名 / 全拼 / 拼音首字母 / 错字容错
(function () {
  const norm = (s) => String(s || "").toLowerCase().replace(/[\s·・\-_/()（）]/g, "");
  const isAscii = (s) => /^[a-z0-9]+$/.test(s);

  // 对单个关键词打分（0 = 不匹配）
  function scoreText(q, t) {
    if (!t) return 0;
    if (t === q) return 100;
    if (t.startsWith(q)) return 85;
    if (t.includes(q)) return 70;
    if (q.includes(t) && t.length >= 2) return 55; // 搜“红腐乳汁”也能命中“红腐乳”
    const qc = [...q];
    if (qc.length < 2) return 0;
    // 按顺序出现的字（“豆乳”→“豆腐乳”）
    let i = 0;
    for (const ch of t) if (ch === qc[i]) i++;
    if (i === qc.length) return 45;
    // 字重合度（“红豆腐”≈“红腐乳”，错一个字也能找到）
    const tc = new Set(t);
    const hit = qc.filter((c) => tc.has(c)).length;
    const ratio = hit / Math.max(qc.length, tc.size);
    if (hit >= 2 && ratio >= 0.6) return Math.round(40 * ratio);
    return 0;
  }

  function pinyinScore(q, item) {
    const syl = item._py || [];
    if (!syl.length) return 0;
    const full = syl.join("");
    const ini = syl.map((s) => s[0]).join("");
    if (ini === q) return 75;
    if (full === q) return 75;
    if (ini.startsWith(q)) return 60;
    if (full.startsWith(q)) return 60;
    if (q.length >= 2 && ini.includes(q)) return 45;
    if (q.length >= 3 && full.includes(q)) return 45;
    // 混合：全拼前缀 + 首字母，如 "doufr"
    let pos = 0, si = 0;
    while (si < syl.length && pos < q.length) {
      const s = syl[si];
      let k = 0;
      while (k < s.length && q[pos + k] === s[k]) k++;
      if (k === 0) break;
      pos += k; si++;
    }
    if (pos === q.length && q.length >= 2) return 50;
    return 0;
  }

  // 预处理：生成拼音音节（优先用数据里的 py 字段；没有时如果拼音库已加载就自动生成）
  function prepare(items) {
    for (const it of items) {
      it._keys = [norm(it.name), ...(it.aliases || []).map(norm)].filter(Boolean);
      if (it.py) it._py = it.py.toLowerCase().split(/\s+/).filter(Boolean);
      else if (window.pinyinPro) {
        try {
          it._py = window.pinyinPro.pinyin(it.name, { toneType: "none", type: "array", v: true })
            .map((s) => s.toLowerCase().replace(/[^a-z0-9]/g, "")).filter(Boolean);
        } catch (e) { it._py = []; }
      } else it._py = [];
    }
  }

  function search(items, query) {
    const q = norm(query);
    if (!q) return null;
    const out = [];
    for (const it of items) {
      let best = 0;
      it._keys.forEach((k, idx) => {
        const s = scoreText(q, k) - (idx === 0 ? 0 : 3); // 名称略优先于别名
        if (s > best) best = s;
      });
      if (isAscii(q)) best = Math.max(best, pinyinScore(q, it));
      if (best > 0) out.push([it, best]);
    }
    out.sort((a, b) => b[1] - a[1]);
    return out.map((x) => x[0]);
  }

  window.Fuzzy = { prepare, search };
})();
