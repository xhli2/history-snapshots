# 数据维护指南（DATA_GUIDE · v5）

所有历史与地理数据均位于 `src/data/`，编辑后运行 `npm run check-data` 即可完成离线结构与引用校验。

行动模板的录入步骤见[模板指南](docs/templates/README.md)。运行配置与史实事件分开维护。

## 1. 事件目录规范（强制嵌套）

[事件分包脚本](scripts/event-packs.mjs)扫描下列目录，生成常驻目录和年度详情。只维护一份事件 JSON，按开始年存放。分包依据事件的 date 与 endDate，跨年事件无需复制。离线测试通过 src/data/eventSource.ts 读取全量原件，npm test 会逐日比较两个版本的结果。

```
src/data/events/
  1945/conferences.json
  1947/campaigns.json
  1947/policies.json
  1948/campaigns.json
  1948/policies.json
```

**不要**在 `src/data/events/` 根目录放置 `1945.json` 等扁平文件，`scripts/check-data.mjs` 会直接报错拦截。

## 2. 控制区与防溢出（`regions.json`）

新增城市时必须提供真实 WGS84 经纬度 `[lon, lat]` 与四项 `economyBreakdown`：

```json
{
  "id": "suxian",
  "lonLat": [116.96, 33.64],
  "maxInfluenceRadius": 55,
  "initialPointOwner": "kmt",
  "initialSurfaceOwner": "kmt",
  "economyBreakdown": { "industrial": 4, "commerceRail": 14, "agriculture": 16, "warModifier": -2 }
}
```

- `maxInfluenceRadius`（SVG 像素半径）用于限制边疆或孤立节点 Voronoi 控制面的最大延伸范围，避免影响面跨区域溢出。
- `importance` 支持 `capital` | `major` | `hub` | `base` | `frontier`。
- 会议与战场可用 `theaterOnly` 微节点，避免借用邻近大城市。当前包括城南庄 `chengnanzhuang`、杨家沟 `yangjiagou`、川口 `chuankou`、衡宝 `hengbao`、塘沽 `tanggu`。

## 3. 部队生命周期、体系符号与分兵阻击（`units.json`）

- `activeFrom` / `activeUntil`：必填 `YYYY-MM-DD`，默认仅在该时间窗内显示于地图；开启图层栏 `常驻部队` 可查看全部部队。
- `commandGroup`：`{ id, label, symbol: "square" | "diamond" | "triangle" | "circle", accentColor }`。
- `parentUnitId` + `role: "blocking" | "detachment"`：分兵支队会以虚线连回所属主力，并在地图上保持极简无文字小图标，悬停/点击时展示所属主力、兵力与任务。
- `campaignId`：填写后该部队/支队仅在进入对应战役的**战区模式**时出现，避免污染全国视角。

## 4. 三阶段合围与战役聚焦模式（`events/YYYY/campaigns.json`）

在战役事件上添加以下字段即可自动获得“进入战役”按钮与底部子阶段栏：

```json
"theaterCenterLonLat": [116.85, 33.85],
"theaterZoom": 3.2,
"theaterLabel": "淮海战区",
"childStages": [
  {
    "id": "stage_1",
    "date": "1948-11-06",
    "endDate": "1948-11-22",
    "title": "第一阶段：围歼碾庄",
    "regionId": "xuzhou",
    "encirclementStage": 1,
    "blockingPointLonLat": [117.65, 34.30],
    "blockingLabel": "徐东阻援线"
  }
]
```

## 5. 铁路与山川地形（`railways.json` / `terrain.json`）

- `railways.json` 中每条干线必须提供 `strategicNote`；所有 `segments` 的起终点必须存在于 `regions.json`。
- `terrain.json` 包含 `rivers` 与 `mountains` 数组，每项只需 `{ id, name, coords: [[lon, lat], ...] }`。

## 6. 替换更高精度 1945–1949 省界底图

将更高精度的 WGS84 GeoJSON（`FeatureCollection`）直接覆盖 `src/data/chinaProvinces1947.geojson` 即可，无需改动业务代码；运行 `npm run check-data` 确认坐标范围有效。

## 7. 战区微节点与多段关键帧动画（v5.1）

- **战区微节点（`theaterOnly`）**：在 `regions.json` 中设置 `"theaterOnly": true` 与 `"campaignId"`，该节点不会参与全国 Voronoi 分割，也不会出现在全国视角；只有进入对应战役战区模式时才会显示（示例：`nianzhuang`、`shuangduiji`、`chenguanzhuang`、`bengbu`）。
- **部队多段关键帧（`keyframes`）**：在 `units.json` 中配置按日期排序的 `keyframes` 数组，拖拽时间轴时 `timelineEngine.ts` 会自动对经纬度、兵力、任务描述与合围状态进行平滑插值，并在战区模式下绘制淡淡的行军轨迹虚线：

```json
"keyframes": [
  { "date": "1948-11-06", "lonLat": [117.55, 35.15], "mission": "南下突击" },
  { "date": "1948-11-12", "lonLat": [117.90, 34.62], "mission": "合围碾庄圩" }
]
```

## 8. 紧凑战术棋子与闪显标签（v6）

- 图层栏 `unitLabels`（部队名称）默认关闭：地图仅绘制几何战术棋子（`commandGroup.symbol`）。
- 当模拟日期处于 `activeFrom` 后 7 天或任意 `keyframe.date` 后 5 天内，`timelineEngine.ts` 会自动计算 `introLabelOpacity`（平滑淡入/淡出）短暂提示部队简称。
- `timelineBar` 始终保留单一全局 `1945-08` 至 `1951-11` 滑块，战区放大按钮仅平滑切换镜头视角。播放时按日内进度插值部队、人物与总部航点；城点易手仍按日历日生效，事件边界不会被跳过。

## v6.1 新增数据结构说明

### 1. 分段包围弧圈（`childStages[].arcSegments`）
```json
{
  "id": "nz_west_block",
  "startAngle": 145,
  "endAngle": 225,
  "task": "blocking",
  "label": "徐东阻援（面向徐州）",
  "troopsDisplay": "约 16 万人",
  "unitId": "hu_huaihai_huanye"
}
```
- `task`: `"siege"`（实线粗弧，围攻/主攻）或 `"blocking"`（虚线弧，阻援/打援）。
- 当某支部队出现在当前活跃阶段的 `arcSegments[].unitId` 中时，地图会自动隐藏其重叠的常规棋子，由弧圈本身承担呈现与点击交互。
- 可选字段：`supplyFromRegionId`（如 `"nanjing"`）与 `supplyLabel`（如 `"空投/补给切断"`）。

### 2. 部队结局动画（`units.json`）
- `outcome`: `"eliminated" | "defected" | "withdrew"`
- `resolvedAt`: `YYYY-MM-DD`（结局触发日期）
- `outcomeLabel`: 地图短签（如 `"被围歼"`、`"全歼"`、`"阵前起义"`）
- 提示：为 `eliminated` 部队保留约 `+7` 天的 `activeUntil` 余量，以便动画在 7 天窗口内平滑收束并移除。

### 3. 全国兵力态势（`src/data/forceBalance.json`）
数组元素为 `{ date, kmtWan, cpcWan, note? }`，用于底部时间轴上方的全局红蓝兵力对比条（线性插值，估算口径仅供教学参考）。

## v7 新增字段说明（谱系、机动方式与渡江涟漪）
- `keyframes[].transferMode`: `"rail" | "march" | "sea" | "air"`（`rail` 在地图上以暗底金虚线显示铁路调动轨迹）。
- `units[].predecessors` / `units[].successors`: `Array<{ unitId, type: 'rename' | 'reorganize' | 'split' | 'merge', note? }>`，右侧 `编制` 栏自动渲染可点击沿革链接。
- `units[].outcome`: 新增 `"peaceful"`（用于和平解放金白波纹，如北平和平解放）。
- `childStages[].crossingPoints`: `Array<{ id, lonLat, label }>`，用于渡江战役长江渡口涟漪标记。

## v8 海空运曲线调动示例（`transferMode: 'sea' | 'air'`）
```json
{ "date": "1945-10-15", "lonLat": [113.26, 23.13], "transferMode": "sea", "mission": "自华南港口集结登船" }
```
- `sea`：绘制向外海弯曲的青蓝虚线弧。
- `air`：绘制高弧度淡金虚线弧。

## v37 日期与展示约定

- 日期使用 YYYY-MM-DD，起止日均计入。每条 patches.regionUpdates 必须填写 effectiveDate，位于事件区间内。只更新城点时仅填 pointOwner，周边单独使用 surfaceOwner。同一地点可写多条，按生效日重放。同日按事件开始日、事件 ID 和数组顺序依次应用。
- 日终口径下，驻军换防日为新记录的 from，上一条 to 截止前一天。地方势力与驻军不同可并存。资料缺失的上级保留 null，注明待考。已知上级的有效期须完整覆盖下属记录，跨期改隶应拆成不同记录。
- childStages 可用 actionLabel 表示行动中的名称，resultDate 用于提前到已核实的结果日，默认取阶段结束日。battleMarker.eliminatedNote 在结果日及之后显示。阶段摘要仍保留完整背景。
- 未单独考证的区域变化沿用项目事件或阶段边界作教学近似，周边颜色不代表精确战线。徐州外围取 1948-11-22，城点取 12 月 1 日。开封 6 月只变更城点。拉萨取 1951-10-26 入城式为驻控节点，与协议签署分开。
- 区域 `sources` / `confidence` 优先补教学路径节点。城点与驻军阵营不同时，详情页和城名旁写明两种口径并存。
- `battleMarker` 阶段应绑定日期窗覆盖的 `unitIds` 或 `targetUnitIds`。暂无对应部队时，在阶段摘要写明未单列番号。
- 战役导览定义在 `src/engine/guide.ts`，当前包括淮海、辽沈、平津、渡江。
