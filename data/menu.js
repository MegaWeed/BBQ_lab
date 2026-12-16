// 点单菜单：按大类 group → 小节 section → 菜品 items 排列，顺序就是点单页上的顺序。
// 菜品字段：name 名称（含份量），price 单价（加元），opts 可选口味/做法（点的时候要选一个），alc 酒精饮品（多收 PST）
// ask: true 点的时候现填价格（price 不用写）；noKitchen: true 不打厨房单；custom: true 名称和价格都现填
// 小节写 alc: true 表示这一节全是酒。改价格、加菜、删菜直接改这里。
// 结账单里存的是当时的名称和价格，改菜单不影响已经结过的账。

// 桌号：每组一个字母，n 是这组有几张桌（A1..A5）
window.TABLES = [
  { g: "A", n: 6 },
  { g: "B", n: 7 },
  { g: "C", n: 5 },
  { g: "D", n: 5 },
  { g: "VIP", n: 5 },
  { g: "Togo", n: 10, label: "外卖 Togo" }
];

// 税率：BC 堂食 GST 5%；酒水另收 PST 10%（饭菜免 PST）
window.TAX = { gst: 0.05, pstAlc: 0.10 };

// 厨房打印机（Star TSP100III 网线版）：手机上要装 Star PassPRNT App，网页通过它出单。
// port 写 "TCP:打印机IP"（打印机关机后按住 FEED 再开机，打出的单子上有 IP）。
// groups 是这台打印机负责的菜单大类（下面 MENU 的 group 名）；"*" 表示所有没被别的打印机指定的大类。
// 一道菜会打到所有负责它的打印机（两台都写 "*" 就是两台各打一遍）。
// except 写不要打到这台的大类（例如凉菜只打凉菜那台，不打炒锅）。
// 单道菜写 printers: ["凉菜"] 就只打到这些打印机，不管它在哪个大类。
// 菜品 optPrice: { "选项": 价格 } 让不同选项不同价（例如馄饨 10个/12个）。
// split: true 表示每道菜单独打一张、切一刀；不写就是整桌一张。
window.PRINTERS = [
  { name: "烧烤", port: "TCP:192.168.0.203", groups: ["烧烤"] },
  { name: "凉菜", port: "TCP:192.168.0.207", groups: "*", split: true },
  { name: "炒锅", port: "TCP:192.168.0.205", groups: "*", except: ["凉菜", "早餐"], split: true }
];
// 结账时给客人的小票打到哪台（填上面的 name）
window.RECEIPT_PRINTER = "炒锅";

// 付款方式（结账时选，晚上对账按方式分开合计）
window.PAY_METHODS = ["刷卡", "现金", "转账", "其他"];

window.MENU = [
  { group: "烧烤", sections: [
    { name: "主厨推荐", items: [
      { name: "骨肉相连 2串", price: 10.99 },
      { name: "羊小排 2串", price: 10.99 },
      { name: "牛胸口 5串", price: 9.99 },
      { name: "大筋皮子 5串", price: 10.99 }
    ] },
    { name: "羊肉", items: [
      { name: "烤羊肉串 5串", price: 11.99 },
      { name: "烤羊肉筋 5串", price: 11.99 },
      { name: "红柳大串 2串", price: 9.99 },
      { name: "烤羊胸口 5串", price: 14.99 },
      { name: "烤羊腰 1串", price: 5.49 },
      { name: "羊肉串荷叶饼", price: 9.99 }
    ] },
    { name: "牛肉", items: [
      { name: "宫后夹肉 3串（每桌限2份）", price: 11.99 },
      { name: "AAA安格斯雪花牛肉 5串", price: 13.99 },
      { name: "烤黄喉 5串", price: 11.99 },
      { name: "烤熟筋 5串", price: 11.99 },
      { name: "碳烤厚切牛舌 1份", price: 14.39 }
    ] },
    { name: "猪肉", items: [
      { name: "烤猪蹄 4只", price: 24.99 },
      { name: "望京小腰 4串", price: 10.99 },
      { name: "烤五花肉 4串", price: 11.99 },
      { name: "烤肥肠 5串", price: 11.99 },
      { name: "烤火腿肠 3串", price: 9.99 }
    ] },
    { name: "鸡肉", items: [
      { name: "烤秘制鸡翅 3串", price: 10.99 },
      { name: "烤鸡皮 5串", price: 9.99 },
      { name: "烤奥尔良鸡翅 3串", price: 10.99 },
      { name: "烤鸡胗 5串", price: 9.99 },
      { name: "烤鸡心 5串", price: 9.99 },
      { name: "烤鸡脆骨 5串", price: 11.99 },
      { name: "烤鸡爪子 4个", price: 9.99 }
    ] },
    { name: "素菜", items: [
      { name: "烤馒头 1串", price: 2.49 },
      { name: "芝麻烧饼 2个", price: 6 },
      { name: "烤大蒜 2串", price: 2.99 },
      { name: "烤豆皮 3串", price: 2.99 },
      { name: "烤面包 1串", price: 3.99 },
      { name: "烤韭菜 1串", price: 3.99 },
      { name: "烤玉米 1串", price: 4.39 },
      { name: "豆皮金针菇 1串", price: 4.49 },
      { name: "烤菜卷 1串", price: 4.99 },
      { name: "烤茄子 1条", price: 9.99 },
      { name: "烤面筋 3串", price: 11.99 },
      { name: "烤旋风土豆片", price: 7.99 },
      { name: "烤包菜 3串", price: 10 }
    ] },
    { name: "海鲜", items: [
      { name: "烤生蚝", price: 7.99 },
      { name: "烤扇贝粉丝", price: 9.99 },
      { name: "碳烤大鱿鱼", price: 17.99 }
    ] },
    { name: "Party 套餐", items: [
      { name: "烤羊腿套餐（4小时）", price: 139 },
      { name: "羊排", price: 139 },
      { name: "烤全羊", price: 788 },
      { name: "荷叶饼套餐 4张", price: 20 }
    ] }
  ] },

  { group: "海鲜香锅", sections: [
    { name: "海鲜", items: [
      { name: "干锅麻辣龙蟹荟", price: 188, opts: ["金沙", "葱姜", "干锅麻辣"] },
      { name: "菠萝炒饭", price: 23.99 },
      { name: "群英荟萃 58", price: 58 },
      { name: "群英荟萃 188", price: 188 },
      { name: "群英荟萃 288", price: 288 },
      { name: "葱油/火爆象拔蚌", price: 46.88, opts: ["葱油", "火爆"] },
      { name: "辣炒活蚬子", price: 26 },
      { name: "生猛珍宝蟹 大份3磅", price: 78, opts: ["金沙", "香辣薯条", "葱姜"] },
      { name: "生猛珍宝蟹 小份2磅", price: 58, opts: ["金沙", "香辣薯条", "葱姜"] },
      { name: "香辣肉蟹煲", price: 68 },
      { name: "游水波龙 2.5磅", price: 88, opts: ["金沙", "避风塘", "葱姜", "奶油伊面"] },
      { name: "椒麻老虎虾", price: 28.99 },
      { name: "石斑烤鱼", price: 59, printers: ["炒锅"], opts: ["麻辣", "香辣", "藤椒", "泡椒", "豆豉", "酱香"] },
      { name: "软炸牡蛎", price: 22.99 },
      { name: "软炸美乃滋虾球", price: 22.99 }
    ] },
    { name: "麻辣香锅", items: [
      { name: "香辣蟹虾锅 小", price: 46.88 },
      { name: "香辣蟹虾锅 大", price: 86.88 },
      { name: "香辣虾锅", price: 39.99 },
      { name: "香辣鸡爪锅", price: 28 },
      { name: "香辣鸡锅", price: 38.99 },
      { name: "香辣猪蹄锅", price: 36.99 },
      { name: "香辣肥牛锅", price: 36.99 }
    ] },
    { name: "香锅配菜", items: [
      { name: "配菜·肉类主食", price: 5.99, opts: ["雪花肥牛", "牛百叶", "鱼丸", "鹌鹑蛋", "蟹柳", "午餐肉", "宽粉", "方便面", "五花肉", "王中王", "老虎虾", "鱿鱼须"] },
      { name: "配菜·素菜小食", price: 3.99, opts: ["豆腐", "白菜", "腐竹", "豆皮", "菜花", "木耳", "金针菇", "土豆片", "薯片", "玉米", "年糕", "藕片", "香菜"] }
    ] }
  ] },

  { group: "凉菜", sections: [
    { name: "爽口凉菜", items: [
      { name: "东北大拉皮", price: 12.99 },
      { name: "老醋六样", price: 16.99 },
      { name: "凉面", price: 13.99, opts: ["香辣", "麻酱"] },
      { name: "爽口大拌菜", price: 12.99 },
      { name: "酸辣凉粉", price: 10.99 },
      { name: "腐竹拌芹菜", price: 7.99 },
      { name: "东北蘸酱菜", price: 12.99 },
      { name: "凉拌猪头肉", price: 15 },
      { name: "什锦菜", price: 8.99 },
      { name: "五香花生米", price: 7.99 },
      { name: "凉拌土豆丝", price: 7.99 },
      { name: "拍黄瓜", price: 7.99 },
      { name: "三拼", price: 12.99 }
    ] }
  ] },

  { group: "小吃", sections: [
    { name: "必点榜", items: [
      { name: "小龙虾尾盖饭", price: 26.99, printers: ["炒锅"] },
      { name: "经典烤冷面", price: 8.99, printers: ["凉菜"] },
      { name: "烤冷面 加蛋", price: 2, printers: ["凉菜"] },
      { name: "烤冷面 加午餐肉", price: 2, printers: ["凉菜"] },
      { name: "烤冷面 加肉松", price: 2, printers: ["凉菜"] },
      { name: "烤冷面 加火腿肠", price: 3, printers: ["凉菜"] },
      { name: "烤冷面 加臭豆腐汁", price: 3, printers: ["凉菜"] },
      { name: "长春炒粉", price: 12.99 },
      { name: "酱大骨（份）", price: 24.99, printers: ["凉菜"] },
      { name: "嗦指龙虾尾", price: 38, printers: ["炒锅"] },
      { name: "嗦指龙虾尾 加面", price: 6, printers: ["炒锅"] },
      { name: "薯塔", price: 7.99, printers: ["凉菜"], opts: ["辣", "不辣"] }
    ] },
    { name: "王牌小吃", items: [
      { name: "锦州麻辣拌", price: 17.99, printers: ["凉菜"] },
      { name: "韭菜煎饼盒子 4个", price: 12.99, printers: ["凉菜"] },
      { name: "东北TACO", price: 14.99, printers: ["凉菜"] },
      { name: "校门口烤肠 2根", price: 7.5 },
      { name: "养生虾皮鸡蛋糕", price: 12.99, printers: ["炒锅"] },
      { name: "灵魂薯条", price: 10.99, printers: ["炒锅"] },
      { name: "炸物摩天轮", price: 28, printers: ["凉菜"] },
      { name: "牛肉馅饼 2张", price: 11.99, printers: ["凉菜"] },
      { name: "拉丝芝士玉米", price: 13.99, printers: ["凉菜"] },
      { name: "大川臭豆腐", price: 12.99, printers: ["凉菜"] },
      { name: "灵魂炸鸡架 大份", price: 28.99, printers: ["凉菜"] },
      { name: "灵魂炸鸡架 小份", price: 15.99, printers: ["凉菜"] },
      { name: "特制QQ炒饼", price: 16.99, printers: ["凉菜"] }
    ] }
  ] },

  { group: "主食甜品", sections: [
    { name: "主食", items: [
      { name: "新鲜菠萝海鲜炒饭", price: 32.88 },
      { name: "番茄鸡蛋疙瘩汤 小份", price: 16.99 },
      { name: "番茄鸡蛋疙瘩汤 大份", price: 27.99 },
      { name: "火腿鸡蛋炒饭", price: 16.99, printers: ["凉菜"] },
      { name: "老奶奶粘豆包", price: 13.99, printers: ["凉菜"] },
      { name: "溏心蛋辛拉面", price: 9.99 },
      { name: "街边炒方便面", price: 15.99 },
      { name: "日式肥牛饭", price: 17.99 },
      { name: "妈妈饭盒水饺", price: 14.99, opts: ["酸菜", "三鲜"] },
      { name: "小摊野馄饨", price: 14.99, opts: ["10个", "12个"], optPrice: { "10个": 10.99, "12个": 14.99 } },
      { name: "招牌水晶锅贴（猪肉虾）", price: 16.99 },
      { name: "儿童套餐+玩具", price: 13 },
      { name: "招牌牛肉面", price: 19.8 },
      { name: "芝士玉米火鸡面", price: 12.99 },
      { name: "冷面（季节限定）", price: 18.99 },
      { name: "炸酱面", price: 15.99 }
    ] },
    { name: "甜品", items: [
      { name: "桂花酒酿小圆子 小份", price: 12.99 },
      { name: "桂花酒酿小圆子 大份", price: 22.99 },
      { name: "椰汁冰粉", price: 5.5 },
      { name: "红糖胖娃娃", price: 12.99 },
      { name: "心中的日月", price: 13.99 },
      { name: "烤棉花糖 2串", price: 6 },
      { name: "炸小馒头 6个", price: 10.95 }
    ] }
  ] },

  { group: "家乡菜", sections: [
    { name: "精致家乡菜", items: [
      { name: "麻辣涮肚土豆粉", price: 35, printers: ["凉菜"] },
      { name: "锅包肉", price: 28 },
      { name: "酸辣鸡杂", price: 26 },
      { name: "瓦罐海带排骨汤", price: 12.99 },
      { name: "羊肉/羊杂汤 小份", price: 15, printers: ["凉菜"], opts: ["羊肉", "羊杂"] },
      { name: "羊肉/羊杂汤 大份", price: 38, printers: ["凉菜"], opts: ["羊肉", "羊杂"] },
      { name: "烧饼", price: 4.99 },
      { name: "锅气香菜炒牛肉", price: 28 },
      { name: "水煮肉片", price: 25 },
      { name: "风味茄子", price: 22 },
      { name: "金沙鸡翅 8个", price: 23 },
      { name: "铲子辣子鸡", price: 38 },
      { name: "私房小炒肉", price: 23 },
      { name: "酸菜大骨棒粉条", price: 36 },
      { name: "酒鬼鸡胗", price: 21.99 },
      { name: "地三鲜", price: 22 },
      { name: "包菜粉丝", price: 16.99 },
      { name: "尖椒干豆腐", price: 18 },
      { name: "炝炒手撕包菜", price: 16.88 },
      { name: "酸辣土豆丝", price: 15.88 },
      { name: "姥家酸菜粉", price: 18 }
    ] }
  ] },

  { group: "饮品", sections: [
    { name: "夏日特饮", items: [
      { name: "西瓜汁", price: 9.99 },
      { name: "菠萝椰奶冰", price: 9.99 },
      { name: "菠萝话梅冰", price: 9.99 },
      { name: "杨梅吐气气泡水", price: 9.99 },
      { name: "杨梅荔枝冰茶", price: 9.99 },
      { name: "彩虹桃汽满满", price: 9.99 },
      { name: "小熊菠萝青柠气泡水", price: 9.99 },
      { name: "杨枝甘露", price: 9.99 },
      { name: "巧克力龙卷风（含花生）", price: 9.99 }
    ] },
    { name: "绿茶", items: [
      { name: "蜂蜜绿茶", price: 7.95 },
      { name: "水蜜桃绿茶", price: 7.95 },
      { name: "草莓绿茶", price: 7.95 },
      { name: "凤梨绿茶", price: 7.95 },
      { name: "百香果青柠绿茶", price: 8.99 },
      { name: "芒果绿茶", price: 7.99 }
    ] },
    { name: "养乐多", items: [
      { name: "草莓养乐多", price: 9.99 },
      { name: "西柚养乐多", price: 9.99 },
      { name: "凤梨养乐多", price: 9.99 },
      { name: "百香果养乐多", price: 9.99 },
      { name: "蜜桃养乐多", price: 9.99 }
    ] },
    { name: "冰沙", items: [
      { name: "水蜜桃冰沙", price: 8.99 },
      { name: "凤梨冰沙", price: 8.99 },
      { name: "荔枝冰沙", price: 8.99 },
      { name: "草莓冰沙", price: 8.99 },
      { name: "芒果冰沙", price: 8.99 },
      { name: "生椰可可", price: 9.99 },
      { name: "酸奶冰沙", price: 9.99, opts: ["山楂", "红枣"] }
    ] },
    { name: "茶 / 咖啡", items: [
      { name: "荔枝茉莉冰茶", price: 8.99 },
      { name: "大川家水果茶", price: 8.99 },
      { name: "酸梅汤 一扎", price: 12.99 },
      { name: "大川家冰柠茶", price: 7.99 },
      { name: "生椰拿铁", price: 8.99 },
      { name: "手磨咖啡", price: 9.99 }
    ] }
  ] },

  { group: "酒水", sections: [
    { name: "啤酒", alc: true, items: [
      { name: "青岛 330ml", price: 7 },
      { name: "青岛青花瓷 500ml", price: 8 },
      { name: "青岛IPA 330ml", price: 7 },
      { name: "青岛白啤 500ml", price: 8 },
      { name: "科罗娜 330ml", price: 8.5 },
      { name: "草莓啤酒 330ml", price: 6.5 },
      { name: "大川家扎啤 1.5L 一扎", price: 20.99 },
      { name: "大川家扎啤 一杯", price: 7 },
      { name: "Kokanee 341ml", price: 6 },
      { name: "Asahi 330ml", price: 7 },
      { name: "Asahi 2L", price: 30 },
      { name: "1664 330ml", price: 7 },
      { name: "Sapporo 瓶装", price: 7 },
      { name: "Sapporo 扎啤 1.5L 一扎", price: 25.99 },
      { name: "Sapporo 扎啤 一杯", price: 9 },
      { name: "烧啤水果桶", price: 68 }
    ] },
    { name: "清酒 / 米酒", alc: true, items: [
      { name: "好喝的米酒（韩国）300ml 一壶", price: 10 },
      { name: "韩国烧酒 360ml", price: 18, opts: ["养乐多", "桃子"] },
      { name: "獭祭39 720ml", price: 160 },
      { name: "獭祭45 300ml", price: 49 },
      { name: "Japan Okinawa 633ml", price: 12 },
      { name: "Japan Echigo 500ml", price: 8.5 },
      { name: "日本柚子酒 300ml", price: 30 },
      { name: "日本桃子酒 300ml", price: 30 },
      { name: "日本宇治茶梅酒 720ml", price: 65 },
      { name: "韩国米酒 750ml", price: 17.99 },
      { name: "韩国雪中梅 375ml", price: 28 }
    ] },
    { name: "鸡尾酒", alc: true, items: [
      { name: "六秒快乐 6杯", price: 45 },
      { name: "彩虹之恋 6杯", price: 45 },
      { name: "玫瑰邂逅 9杯", price: 28 },
      { name: "暗恋桂花酿 9杯", price: 28 },
      { name: "蜜桃莫吉托", price: 12.99 },
      { name: "紫醉金迷", price: 12.99 },
      { name: "荔枝杨梅莫吉托", price: 12.99 },
      { name: "椰林飘香", price: 12.99 }
    ] },
    { name: "其他", items: [
      { name: "开瓶费", ask: true, noKitchen: true }
    ] }
  ] },

  { group: "早餐", sections: [
    { name: "早餐套餐", items: [
      { name: "套餐A 小笼包+豆腐脑+茶叶蛋", price: 18.49 },
      { name: "套餐B 羊汤+馅饼+茶叶蛋", price: 26.48 },
      { name: "套餐C 小米粥+酱黄瓜+烤肠", price: 13 },
      { name: "套餐D 煎饼果子+豆腐脑+烤肠", price: 17.99 },
      { name: "套餐E 烧麦+小米粥+茶叶蛋", price: 17.49 },
      { name: "套餐F 包子+小馄饨+茶叶蛋", price: 23.99 },
      { name: "套餐G 豆浆+油条+烤肠", price: 16 },
      { name: "套餐H 豆腐脑+油条+茶叶蛋", price: 13.5 }
    ] },
    { name: "早餐单点", items: [
      { name: "祖传一口一个小笼包", price: 10.99 },
      { name: "必点招牌烧麦", price: 10.99 },
      { name: "小野馄饨", price: 10.99, opts: ["10个", "12个"], optPrice: { "10个": 10.99, "12个": 14.99 } },
      { name: "招牌嘎嘎脆水晶锅贴", price: 12.99 },
      { name: "馅饼（2张）", price: 11.99 },
      { name: "羊汤（羊肉羊杂）", price: 12.99 },
      { name: "校门口烤肠（2根）", price: 6 },
      { name: "紫菜蛋花汤", price: 6 },
      { name: "古法八宝粥", price: 6 },
      { name: "小米粥", price: 5 },
      { name: "茶叶蛋", price: 2.5 },
      { name: "煎饼果子", price: 6.99 },
      { name: "酱香酥饼夹一切（含蛋）", price: 3.99 },
      { name: "鸡蛋口袋", price: 8.99 },
      { name: "东北豆腐脑", price: 6 },
      { name: "自制油条", price: 6 },
      { name: "糖油饼", price: 8.99 },
      { name: "酱黄瓜", price: 3 },
      { name: "橄榄菜", price: 2 },
      { name: "榨菜", price: 2 }
    ] },
    { name: "加料", items: [
      { name: "加鸡蛋", price: 1.99 },
      { name: "加奥尔良鸡柳", price: 3.99 },
      { name: "加午餐肉", price: 3.99 },
      { name: "加土豆丝", price: 2.99 },
      { name: "加生菜", price: 2.99 },
      { name: "加王中王", price: 2.49 },
      { name: "加薄脆", price: 1.99 },
      { name: "加油条", price: 1.99 }
    ] },
    { name: "暖心饮品", items: [
      { name: "冻柠茶", price: 5.5 },
      { name: "冻鸳鸯", price: 5.5 },
      { name: "冻奶茶", price: 5.5 },
      { name: "冻华田", price: 5.5 },
      { name: "有机冰甜豆浆", price: 5 },
      { name: "黑糖红枣", price: 6 },
      { name: "蜂蜜柚子", price: 6 }
    ] }
  ] },

  { group: "自定义", sections: [
    { name: "自定义项目", items: [
      { name: "自定义项目", custom: true }
    ] }
  ] }
];
