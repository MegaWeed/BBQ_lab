// 部门标签：顺序决定筛选栏和订货单分组顺序；color 为标签颜色。新增部门直接加一行。
window.TAGS = [
  { name: "凉菜", color: "#2e9d6a" },
  { name: "烧烤", color: "#d9572b" },
  { name: "炒锅", color: "#c7921a" },
  { name: "铁板", color: "#4a6fd1" },
  { name: "通用", color: "#7a7f8c" }
];
// 菜品类型：食材的第二种分类（肉类、海鲜、蔬菜……），顶部可以在“区域”和“类型”之间切换。食材的 type 填这里的名字
window.TYPES = [
  { name: "肉类", color: "#c0392b" },
  { name: "海鲜", color: "#2a8fa8" },
  { name: "蔬菜", color: "#2e9d6a" },
  { name: "豆制品", color: "#b8a03a" },
  { name: "面制品", color: "#c7921a" },
  { name: "速冻小吃", color: "#7a5cc7" },
  { name: "蛋奶", color: "#d4a017" },
  { name: "调料", color: "#b0603a" },
  { name: "干货", color: "#8a6d4a" },
  { name: "其他", color: "#7a7f8c" }
];
// 每天几点前算“前一天”（凌晨下班时仍记在当天的单子上）
window.DAY_CUTOFF_HOUR = 5;

// 订货单弹框里可选的单位（食材自己的 unit 会自动加进去）
window.UNITS = ["斤", "袋", "箱", "件", "包", "瓶", "桶", "盒", "个", "块", "根", "把", "公斤", "份"];

// 烧烤小分类：只用于烤串库存页的排序，不显示
window.BBQ_CATS = ["羊肉", "牛肉", "猪肉", "鸡肉", "素菜", "海鲜"];

// 烤串库存页的默认单位，以及弹框里可选的单位（某个食材改过单位会单独记住）
window.SKEWER_UNIT = "盒";
window.SKEWER_UNITS = ["盒", "串", "斤", "袋", "个", "只"];

// 订货单 / 烤串盘点的「打印」打到哪台打印机（Star PassPRNT，"TCP:打印机IP"）。目前是烧烤那台。
window.INV_PRINTER = "TCP:192.168.0.203";
