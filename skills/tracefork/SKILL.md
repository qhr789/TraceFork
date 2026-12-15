---
name: tracefork
description: 计算机基础课（Cache 组相联缓存、二分查找下界、操作系统 Clock 页面置换）确定性推演、可执行错因分流与最短反例生成技能。用于学习辅导、错因诊断、反例构造与课堂讲评，防止大模型手算状态幻觉或过早剧透答案。
---

# TraceFork 分岔实验室 · EduWork / 智能体确定性辅导技能

当学生在《计算机组成原理》（Cache 缓存映射与 LRU 替换）、《数据结构与算法》（二分查找 `lower_bound` 区间边界）或《操作系统》（Clock 二次机会页面置换）中答错题目或询问推演过程时，**禁止凭语言模型自由心算缓存槽位、半开区间边界或循环指针状态**，应调用本技能的零依赖确定性引擎完成核验与苏格拉底式追问。

## 1. 核心教学原则

1. **先分流错因，不直接剧透标准答案**：同一错误答案背后往往对应 2–3 种截然不同的推理假设（如 Cache 首题答“替换”既可能是“把字节当独立块”，也可能是“每组只留一行”；Clock 首题答“换出页 3”既可能是“当成纯 LRU”，也可能是“首次装入把访问位 R 设为 0”）。
2. **用下一道高区分度题检验假设**：若当前作答与 ≥ 2 条可执行规则相符，优先给出 `diagnose` 返回的 `nextQuestion` 让学生预测，而不是写长篇解析。
3. **用最短保序反例讲清分岔点**：一旦锁定最相符的对照规则，调用 `shrink` 删除无关输入项，只保留能使标准规则与学生规则输出分岔的最短输入子序列，逐步对比状态。

## 2. 命令行工具调用（零依赖，Node.js 20+）

在 TraceFork 仓库根目录下直接执行：

### 查询全部可执行错因规则与教学追问

```sh
node scripts/cli.js rules
node scripts/cli.js rules cache   # 可选 cache | lower | page
```

### 确定性逐步推演（同时返回对照预测）

`explain` 对应选择的规则；指定对照规则时，另有 `standardExplain`，只说明标准答案。不可把两者混为一谈。

```sh
# 组相联 Cache：s=组位数(S=2^s), b=块位数(B=2^b), e=每组行数, a=字节地址序列
node scripts/cli.js simulate '{"domain":"cache","s":1,"b":2,"e":2,"a":[0,8,1]}' truth

# 二分查找下界：非递减数组 a，目标值 x
node scripts/cli.js simulate '{"domain":"lower","a":[1,3,3,5],"x":3}' early

# 操作系统 Clock 页面置换：f=页框数(2..4)，a=页面访问序列
node scripts/cli.js simulate '{"domain":"page","f":3,"a":[1,2,3,2,1,4]}' cold0
```

### 构造保序最短反例（Witness Shrinking）

```sh
node scripts/cli.js shrink '{"domain":"cache","s":1,"b":2,"e":2,"a":[0,8,1]}' byte
node scripts/cli.js shrink '{"domain":"page","f":3,"a":[1,2,3,2,1,4]}' lru
```

### 贝叶斯主动追问与 20× 审慎拒判（Ville 不等式门控）

```sh
node scripts/cli.js diagnose '{"domain":"cache","strict":true,"history":[{"id":"C001","answer":"E"}]}'
```

- 当 `done: false` 时，向学生提问 `nextQuestion`（不透露 `predictions`）。
- 当 `done: true` 且 `settled: false` 时，诚实告知“当前作答证据不足或前后冲突（见 `conflicts`），不强行贴错因标签”，引导其口述哪一步改变了想法。
- 当 `done: true` 且 `settled: true` 时，围绕 `witness` 开展对照复盘，并从 `transferCandidates` 中选一道保留迁移题检验是否真正掌握。

## 3. 本地 HTTP 接口调用（当 `node server.js` 已启动时）

若本地服务运行在 `http://127.0.0.1:4173`，也可通过 JSON 接口调用：

- `POST http://127.0.0.1:4173/api/simulate`：传入 `{"question": {...}, "rule": "truth"}` 获取精确逐步轨迹。
- `POST http://127.0.0.1:4173/api/guide`（联通元景个性化策略选择）与 `POST http://127.0.0.1:4173/api/brief`（联通元景班级共性讲评编排）：详见 `docs/API.md`。
