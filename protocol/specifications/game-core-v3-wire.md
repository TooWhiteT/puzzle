# Game Core v3 · M3 实施线格式

日期：2026-12-03（Asia/Shanghai）。本文件将用户确认的 [P1–P6](game-core-v3.md) 落成精确字段、生成表及排序；不改变参数基线。JSON Schema 为结构门禁，Core reader 还检查字段间约束、几何和摘要。v1/v2文件、摘要和Golden不改写。

## 版本与摘要

| 对象     | 版本/域                                                                                                    |
| -------- | ---------------------------------------------------------------------------------------------------------- |
| 方块几何 | definition v1 / `square-grid-v1` / `puzzle:definition:v1\n`                                                |
| 通用几何 | definition v2 / `classic-grid-v1`、`template-tiling-v1`、`voronoi-halfplane-v1` / `puzzle:definition:v2\n` |
| 新局协议 | Core v3；config / history / state 分别 `puzzle:<domain>:v3\n`                                              |
| 独立政策 | `xoshiro128ss-v1`、`rules-v1`、`scatter-v1`、`local-score-v1`                                              |

摘要为 UTF-8 的域前缀加既有整数型 JCS，再 SHA-256，小写64位hex。v3提供独立 `versionHash`；旧 `domainHash` 不新增可接受域。定义摘要排除 definitionHash；config摘要覆盖全部配置；history摘要覆盖有序历史数组。v3 state摘要排除 stateHash 和 history正文，包含 historyHash、statistics及其他完整快照字段。旧v1/v2 state摘要仍按原规范排除statistics。

整数/Unicode/重复字段和深度/JSON输入限制沿用v1，定点尺度256、逻辑最长边1048576FP，坐标绝对值不超过16777216。无隐式默认浮点取整、系统随机数或依赖Map遍历的权威排序。

## Definition v2

根字段：protocolVersion=2、hashVersion=jcs-sha256-v2、generatorVersion、logicalWidth/Height、targetPieceCount、actualPieceCount、rows、columns、pieces、sharedEdges、generation、definitionHash。generation严格为 `{cutSeed, perturbationBps, templateIds}`；扰动仅0/1250/2500，非Voronoi为0，非模板的templateIds为空。

piece严格为 `{id, origin, localBounds, area2, boundary, neighborIds, isBorderPiece}`。area2为正、最简有理数字符串`n/d`，分母为正，无前导零；不能用旧整数面积字符串替代。localBounds为相对origin的整数AABB。origin：classic沿用原网格格子原点，模板/多边形取边界最小x/y。

共享edge为 `{id, pieceA, pieceB, kind, start, end}`；外边pieceB=null。kind=cubic时额外含segments，恰为6段，每段严格 `{start,control1,control2,end}`。相邻段端点连续，首末与edge相同。反向引用按段倒序，并交换起终点及control1/control2。boundary引用严格为 `{edgeId,reversed}`。共享边不是两块分别计算的近似边。

pieces与edges按ID递增规范化；pieceIds/neighborIds为升序唯一；多边形边界沿屏幕坐标顺时针，以最小`(x,y)`顶点开始。边界顺序和托盘顺序有语义，不任意排序。几何reader重新计算精确面积、控制点凸包AABB、邻接和边缘标识；拒绝不闭合、非正面积、不对称共享边、非完整外框、非连通邻接和直边交叉/重叠。Voronoi另检查量化后凸性。classic由再生成的冻结曲线轮廓验证，不能通过替换控制点并重算摘要绕过。

## Classic 控制点表

先用未变的v1网格择优及网格线半值远离零。水平边ID在前，纵边在后，顺序沿用v1。每条内部边按该ID顺序消耗一次`nextInt(2)`：0方向-1，1方向+1，外框不消耗随机数。深度为两格宽高四值最小值×18%，半值远离零到FP。

下表每行一段，点格式为`(纵向千分比, 法向/240)`，名称依次为start、control1、control2、end：

| 段  | start      | control1   | control2   | end        |
| --- | ---------- | ---------- | ---------- | ---------- |
| 1   | (0,0)      | (0,0)      | (300,0)    | (300,0)    |
| 2   | (300,0)    | (380,0)    | (420,-40)  | (400,-90)  |
| 3   | (400,-90)  | (380,-140) | (420,-240) | (500,-240) |
| 4   | (500,-240) | (580,-240) | (620,-140) | (600,-90)  |
| 5   | (600,-90)  | (580,-40)  | (620,0)    | (700,0)    |
| 6   | (700,0)    | (700,0)    | (1000,0)   | (1000,0)   |

每个点的切向分量为边长×纵向/1000，法向分量为深度×方向×法向/240，分别整数取整；横边正法向+y，纵边正法向-x。外框仍直线。曲线面积用多项式形式精确积分 `∫(x y' − y x')dt`，不以采样多边形代替；渲染命中使用Canvas原生三阶Path2D。

## T4/T6/T7 模板与数量选择

模板坐标为一个4×4方形中的有序多边形顶点：

```text
T4:
 [(0,0),(4,0),(2,2)]
 [(4,0),(4,4),(2,2)]
 [(4,4),(0,4),(2,2)]
 [(0,4),(0,0),(2,2)]
T6:
 [(0,0),(1,0),(1,1),(0,2)]
 [(0,2),(1,1),(1,4),(0,4)]
 [(1,0),(3,0),(3,4)]
 [(1,0),(3,4),(1,4)]
 [(3,0),(4,0),(4,2),(3,2)]
 [(3,2),(4,2),(4,4),(3,4)]
T7:
 [(0,0),(4,0),(2,2)]
 [(0,0),(2,2),(0,4)]
 [(4,4),(2,4),(4,2)]
 [(4,0),(4,2),(3,1)]
 [(2,2),(3,1),(4,2),(3,3)]
 [(2,2),(3,3),(1,3)]
 [(0,4),(1,3),(3,3),(2,4)]
```

枚举模板格数M=1..250、非负a+b+c=M、N=4a+6b+7c≤1000。同M先最小|N-target|，再使用模板种类最多，再数量极差最小，再a/b较小。网格r×c=M采用v1同式的数量误差加格形误差有理数代价，等值依次比较数量误差、格形误差、r、c。完整覆盖始终优先，没有数量误差拒绝门槛。

模板ID初始按4/6/7聚集后Fisher–Yates倒序洗牌（nextInt(i+1)）；每格行优先消耗两次nextInt(2)，分别决定横/纵镜像。piece ID按格顺序和模板内顶点表顺序生成。先在四倍坐标下给所有长边插入共线共享顶点，再把共享顶点统一量化到FP。内部镜像不是玩家旋转。

多边形共享边按端点各自`(x,y)`升序规范化，所有物理边按(start,end)字典序编号，pieceA为先遇到的较小piece ID。点接触不构成邻接。

## Voronoi

网格仍用v1择优。每个行优先格子消耗两次nextInt(20001)减10000，生成jitterX/Y。site坐标为`round((2*lo+size)/2)+round(size*jitter*perturbationBps/100000000)`；两次取整均半值远离零。对site p、q裁剪不等式 `2(q−p)·x ≤ |q|²−|p|²`。BigInt有理数交点只在统一顶点量化时舍入。实现按整数距离平方再site ID排序，利用保守整数包围盒跳过必然满足的约束，精确谓词保持不变。

先2500，失败沿用同一组jitter试1250、再0；每次验证完整覆盖和凸性。全部失败明确报错。不做Lloyd、不删小块、不换切割。polygon ID=site ID，边/顶点排序同模板。

## Config / 初态 / 整理

config的精确必填字段见Schema：protocol/hash/generator/prng/rule/scatter/scoring版本，imageId/version，cutStrategy/playMode/ruleMode/scatterMode、target、rotationEnabled=false、maxUndoSteps=50、cutSeed/scatterSeed、snapDistanceFp、referenceTimeMs、timeLimitMs。snap和reference必须等于P3/P5派生值，非挑战timeLimitMs=null，挑战为60000..86400000且整秒。配置创建后不可修改。

初态READY，revision="0"/sequence=0，全部独立未锁定，history为空。先按piece ID洗牌，取前desktopCount，其余按原洗牌顺序放托盘。tray=0桌面、mixed=floor(N/2)、其余全桌面。grid对桌面group按ID再洗牌一次；random逐块最多64次nextInt坐标候选（x/y各一次），失败后保留已消耗RNG，整批按grid重排。核心返回最终randomState以支持后续整理。

grid间距取平均尺度10%，至少1FP。均匀单元尺寸为当前最大组AABB加间距，先中央3倍区域、再最大8倍区域，行优先找位，跳过中央原图区及锁定组。大组合与单块混排放不下时按同一洗牌顺序用可变大小网格分割剩余矩形，不额外消耗RNG；顺序为minY/minX/maxY/maxX，保留完整组并避免已占区域。无法容纳则事务失败保留原态，不能丢块或改变托盘。单个大组可原位对齐原图区用于整理，但不触发吸附、锁定或完成。

有效ORGANIZE_PIECES只影响未锁桌面组，单步history保存位置、工作区和randomState的双向补丁。工作区继承25%扩展至最大8倍的政策。背景、过滤、ghost与minimap不是Core状态；辅助使用通过独立命令累计，不回退、不扣分。

## State / 命令 / 历史 / Patch

state严格为 `{revision,sequence,status,groups,tray,workspace,randomState,clock}`，clock为`{lastAtMs,elapsedMs}`整数毫秒，group为`{id,pieceIds,offset,anchored}`。托盘只能含未锁单块；组连通且成员唯一、代表ID是成员，锁定必须offset=0；fixed禁止多块组，free禁止锁定。sequence每次接受事务（包括时钟/辅助）递增，REJECTED/NO_OP不变；revision为有界十进制字符串。

所有命令都必填atMs：

- MOVE_GROUP：groupId、targetOffset；PLACE_FROM_TRAY：pieceId、targetOffset；RETURN_TO_TRAY：pieceId。
- ORGANIZE_PIECES、START、PAUSE、RESUME、EXIT、TICK、UNDO：只有type和atMs。
- USE_ASSISTANCE：assistance只接受preview/ghost/edges/minimap；organize必须走几何命令。

Bridge使用自己的ClockPort覆盖传入atMs，Phaser只能提交意图。Core本身只消费外部时间，不读取Date、DOM或网络。先检查atMs不回退，再累计有效/连续时间；挑战若已开始且elapsed≥limit，先原子提交TIMED_OUT，effect=TIMEOUT，不执行原操作。终态拒绝后续所有命令。普通PAUSED不累计，挑战PAUSED累计；RESUME先累计此前状态对应时间，再切换。无效/无变化操作不提交时钟，下一次TICK/有效操作仍累计未处理时间。

Patch严格为 `{protocolVersion:3,fromRevision,revision,sequence,geometry,status,clock,statistics,progress,undoDepth}`。geometry=null用于时钟/生命周期/显示辅助，这类补丁不能取消进行中的拖动；几何补丁严格为 `{upsertGroups,removedGroupIds,workspace,tray,randomState}`。

history为最多50项`{sequence,command,forwardPatch,inversePatch}`，只记录有效几何事务。UNDO不记录新history，恢复完整几何/RNG，累计用时、moves/undos/merges/assistance不回退。statistics严格为moves、undos、merges、assistance（preview/ghost/edges/minimap/organize）。快照严格含protocolVersion/snapshotVersion/hashVersion、configHash/definitionHash、state、statistics、history、historyHash、stateHash。TS reader反向恢复每条保留历史并重新执行该几何事务验证双向补丁与链。

## 真实边界

Kotlin本阶段读取新DTO/曲线面积、规范化摘要、进度/精确评分并验证Golden；没有M7完整命令重放、权威初态/种子复核或正式成绩。独立Python生成4种几何、48组合、截止与整理边界及80评分预期；禁止从TS输出改Golden。

浏览器资源生成在Worker，失败时在START前回退主线程；图集仍按M2标准预算。参考图只使用仓库样图的本地Blob/Canvas，禁止新增网络上传路径。没有M4图片导入/存档、M8正式计时/积分或M9排行。
