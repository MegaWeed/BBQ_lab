// 部门标签：顺序决定筛选栏和订货单分组顺序；color 为标签颜色。新增部门直接加一行。
window.TAGS = [
  { name: "凉菜", color: "#2e9d6a" },
  { name: "烧烤", color: "#d9572b" },
  { name: "炒锅", color: "#c7921a" },
  { name: "铁板", color: "#4a6fd1" },
  { name: "通用", color: "#7a7f8c" }
];
// 每天几点前算“前一天”（凌晨下班时仍记在当天的单子上）
window.DAY_CUTOFF_HOUR = 5;

// 订货单弹框里可选的单位（食材自己的 unit 会自动加进去）
window.UNITS = ["斤", "袋", "箱", "件", "包", "瓶", "桶", "盒", "个", "块", "根", "把", "公斤", "份"];
