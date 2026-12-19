# 圣奥蕾莉亚圣城 · 程序化哥特建筑群

> Sainte-Aurélie · Opus VIII — 一座 **100% 用代码生成**的三维哥特圣城：一座大教堂、六处地标、两片城区，全部在浏览器里实时渲染。

**在线体验：** <https://wanghaonan0355.github.io/sainte-aurelie-cathedral/>

![圣城全景](shots/grand.jpg)

## 这是什么

整个场景没有加载任何外部模型文件（除了一座用 Blender 做的风车），几何、贴图、彩窗、天气都是代码算出来的。成品是一个**单文件 HTML**（Three.js r170 已内联，24.4 MB），双击就能离线打开。

| 指标 | 数值 |
|---|---|
| 全场景三角面 | 4,805,209 |
| 全场景顶点 | 13,926,852 |
| 大教堂本体三角面 | 2,433,802 |
| 独立地标 / 城墙塔楼 | 6 / 12 座 |
| 房屋 | 125 栋（老城 68 + 新城 57） |
| 预设视角 | 15 个 |
| 灰岩贴图 | 2048² 颜色 + 法线 + 粗糙度 |
| 玫瑰窗贴图 | 2048² |

## 看什么

- **大教堂**：双塔立面、玫瑰窗、中庭、侧廊、飞扶壁、钟楼，参数化生成的尖券与肋拱
- **老城与新城**：68 + 57 栋房屋、城墙、塔楼、桥、河、喷泉、广场、人物
- **地标**：钟楼、集市、修道院、水磨、北门、风车
- **动态体验**：白天 / 夜晚灯光、雨雪雷暴天气、111 秒电影镜头
- **15 个预设视角**，可自由旋转、缩放、切换

| 立面 | 中庭 | 玫瑰窗 |
|---|---|---|
| ![立面](shots/front.jpg) | ![中庭](shots/nave.jpg) | ![玫瑰窗](shots/rose.jpg) |

| 老城 | 老城夜景 |
|---|---|
| ![老城](shots/city.jpg) | ![老城夜景](shots/city_night.jpg) |

## 目录

```
sainte-aurelie-cathedral/
├── index.html            ← 成品：单文件交互场景（直接打开）
├── src/
│   ├── main.js           入口：渲染链、材质、昼夜、视角、统计、GLB 导出
│   ├── cathedral.js      大教堂主体
│   ├── parts.js          窗、玫瑰、门廊、拱顶、雕像
│   ├── statues.js        参数化圣人雕像
│   ├── town.js           老城 68 栋房屋、桥、河、泉、人物
│   ├── district.js       Saint-Michel 新城：街道、57 栋新屋、城墙、广场
│   ├── landmarks.js      地标建筑生成器
│   ├── textures*.js      程序化 PBR 贴图（灰岩 / 石雕 / 板岩 / 彩窗）
│   ├── weather.js        雨雪雷暴
│   ├── movie.js          111 秒电影镜头
│   └── assets/windmill_heritage.glb   精简版风车模型（17.5 MB，内嵌）
├── tools/                验证截图、GLB 导出、电影渲染脚本
├── shots/                渲染截图
└── build.mjs             esbuild 打包脚本
```

## 本地运行 / 重新构建

**直接看**：双击 `index.html` 即可。

**重新构建**（需要 Node.js）：

```bash
npm install
node build.mjs        # 生成新的 index.html
```

**检查 / 导出 GLB**（需要本机有 Edge 或 Chrome，脚本用 CDP 驱动页面）：

```bash
node tools/check.mjs http://127.0.0.1:8792/index.html shots/check_hero.png
node tools/export_glb.mjs http://127.0.0.1:8792/index.html exports
```

## 说明

- 302 MB 的 GLB 导出（大教堂本体）没有放进仓库，用 `tools/export_glb.mjs` 可本地重新导出。
- 代码与截图均为原创生成，MIT 许可，见 [LICENSE](LICENSE)。

---

*记录「用几何和代码描述建筑」的一次练习——从尖券、肋拱到整座城，每一块石头都是参数。*
