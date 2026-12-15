# TraceFork 1.1.1 · API、CLI 与联通元景联调

## 本地 HTTP 接口

在仓库根目录运行 `node server.js`。默认监听 `http://127.0.0.1:4173`。请求与响应均为 UTF-8 JSON，POST 正文上限 8 KiB。服务默认只接受 `localhost`、`127.0.0.1`、`[::1]` 作为 Host，并校验有 `Origin` 的请求来自同源网页；容器模式保持同样的 Host 限制并禁用上游模型路由，不开放静态目录遍历，不向客户端回传任何令牌。

### GET /api/status

```json
{"configured":false,"version":"1.1.1"}
```

`configured` 表示本地已通过端点、模型和非空凭据格式检查，不代表鉴权已通过或账户额度充足。配置不符合时会返回 `configured:false`，并可能附带脱敏错误码。

### POST /api/simulate

```sh
curl -s http://127.0.0.1:4173/api/simulate -H 'Content-Type: application/json' \
  -d '{"question":{"domain":"page","f":3,"a":[1,2,3,2,1,4]},"rule":"cold0"}'
```

- **Cache（`domain: "cache"`）**：`s` 组位数 `0–4`，`e` 每组行数 `1–4`，`b` 块位数 `0–6`，`a` 含 `1–12` 个字节地址 `0–65535`。支持规则 `truth,byte,direct,fifo,full,unbounded,alias`。返回 `answer`（`H`/`M`/`E`）及逐步 `rows`。
- **二分下界（`domain: "lower"`）**：非递减整数数组 `a`（`1–12` 项，`−9999..9999`）与目标 `x`。支持规则 `truth,upper,early,bound,exact,last`。返回字符串下标与区间收敛轨迹 `rows`。
- **Clock 页面置换（`domain: "page"`）**：页框数 `f`（`2–4`），页面序列 `a`（`1–12` 项，`0..99`）。支持规则 `truth,lru,cold0,fifo,stay,hitmove`。返回 `answer`（`"H"` 命中、`"M"` 装入空框、或被换出页号字符串如 `"1"`）及每步环形指针与 `R` 位状态 `rows`。

### POST /api/guide（学生单人困惑自述导学）

仅在报告页用户显式勾选同意后调用：

```json
{
  "domain":"cache",
  "strict":false,
  "history":[{"id":"C001","answer":"E"},{"id":"C041","answer":"M"},{"id":"C002","answer":"M"}],
  "thought":"字节地址不同就一定要占两个格子吗？",
  "consent":true
}
```

服务端重算题目路径并确认本轮已结束。`thought` 限 `2–140` 字符，拦截控制字符、`@`、网址与 7 位以上连续数字。仅发送当前题目参数、最短反例、候选策略、观察步、三道备选迁移题和该句自述，不含报告 ID 或身份标识。返回结构经严格白名单校验：

```json
{"provider":"中国联通 · 元景 MaaS","model":"yuanjing-70b-chat","intent":"concept","strategy":"contrast","step":1,"transfer":"CT001"}
```

### POST /api/brief（教师班级聚合讲评编排）

仅上传全班规则聚合计数（零个人报告 ID、零个人作答序列）与可选课时备注（`0–140` 字符，经同一 PII 过滤器校验）：

```json
{
  "domain":"cache",
  "counts":{"truth":3,"byte":5,"direct":3,"none":1},
  "note":"剩余 10 分钟，想先投票再板书反例",
  "consent":true
}
```

返回经白名单核验的主讲规则、讲评节奏（`vote`/`trace`/`contrast`）、最短反例板书焦点步与当堂复测题：

```json
{"provider":"中国联通 · 元景 MaaS","model":"yuanjing-70b-chat","primary":"byte","pacing":"vote","step":2,"poll":"CT001"}
```

本地服务对进入上游模型的请求按进程限流（每分钟最多 5 次）。

## 联通元景 MaaS 接口规范与实测脚本

依据：[中国联通元景 MaaS 官方文档](https://maas.ai-yuanjing.com/doc/pages/216543069/)。

- **默认端点**：`https://maas-api.ai-yuanjing.com/openapi/compatible-mode/v1/chat/completions`。端点参数只允许同一官方 Host、固定 HTTPS 路径（或该路径的官方 Base URL）；不接受其他网关、URL 登录信息、查询字符串、片段及非默认端口，不跟随重定向，超时 15 秒。
- **请求参数**：`model`、`messages`、`temperature: 0.1`、`stream: false`。根据联通官方文档：`yuanjing-70b-chat`（默认）发送 `max_new_tokens: 320`；[`gpt-oss-20b`](https://maas.ai-yuanjing.com/doc/pages/216556719/) 发送 `max_tokens: 320`。仅允许这两个已对照官方契约的模型，应选账户确实获授权的模型。不得用校园账号调用不同的平台。
- **推理模型兼容**：响应解析器自动剥离 `<think>...</think>` 思维链块与 Markdown 代码围栏，再执行字段集合与取值域精确校验。
- **一键实测并保存脱敏回执**：
  ```sh
  printf "元景 Access Token："; read -rs YUANJING_ACCESS_TOKEN; echo
  export YUANJING_ACCESS_TOKEN
  node scripts/live.js --confirm --save
  ```
  脚本只使用纯合成数据依次请求 `/api/guide` 与 `/api/brief`，两项均通过才会记录成功。`--save` 可将无密钥的回执存到默认忽略的 `docs/yuanjing-live-receipt.json`；公开前仍应检查。此版验证包含协议替身，没有取得实网成功回执。

## EduWork 智能体 CLI 接口

无需启动 HTTP 服务，智能体可通过 `node scripts/cli.js` 直接调用确定性内核：

- `node scripts/cli.js rules [cache|lower|page]`
- `node scripts/cli.js simulate '<question-json>' [rule]`
- `node scripts/cli.js shrink '<question-json>' <wrong-rule>`
- `node scripts/cli.js diagnose '<session-json>'`

详见 [skills/tracefork/SKILL.md](../skills/tracefork/SKILL.md)。

## 错误码契约

错误体统一为 `{"error":"CODE"}`：`400`（`INPUT` / `JSON` / `CONSENT` / `PRIVACY`）、`403`（`ORIGIN`）、`404`（`NOT_FOUND`）、`413`（`LARGE`）、`415`（`TYPE`）、`429`（`QUOTA`）、`503`（`UNCONFIGURED` / `ENDPOINT` / `MODEL_CONFIG` / `TOKEN_CONFIG` / `LOCAL_ONLY`）、`502`（`AUTH` / `QUOTA` / `NETWORK` / `UPSTREAM` / `CONTRACT`）。任何上游错误均平滑回退至本地确定性教学提示。
