# HeaderBypass — 设计文档

> 批量新增 / 修改 / 删除**请求头**与**响应头**的规则化 Chrome 扩展。
> Manifest V3 · 原生 JS 免构建 · `chrome.declarativeNetRequest`(DNR) 动态规则。
> 日期：2026-07-13 · 状态：已实现

## 1. 目标

- 以**规则**为单位管理请求头改写：增(`set`)/改(`set`)/删(`remove`)/追加(`append`)。
- 每条规则支持 **URL 匹配**（DNR `urlFilter` 语法或正则）、**资源类型过滤**、独立**启停**。
- 同时支持**请求头**与**响应头**。
- **导入 / 导出**规则集（JSON）。
- 内置**预设模板**（UA、X-Forwarded-For、Referer、Origin、CORS 等）。
- 两级开关：**全局总开关** + 每条规则独立启停。

## 2. 技术选型与理由

| 决策 | 选择 | 理由 |
|------|------|------|
| Manifest | V3 | 新扩展强制；V2 webRequest 阻塞模式已废弃 |
| 改头 API | `declarativeNetRequest` 动态规则 | MV3 唯一正规改头途径；同时支持请求/响应头 |
| 语言/构建 | 原生 JS，无构建 | 免构建，`load unpacked` 即调试，最快 |
| 模块方式 | classic script + 全局命名空间 `HF` | SW 用 `importScripts`，页面用 `<script>`，避免 ES module 在扩展页的加载坑 |
| 存储 | `chrome.storage.local` | 规则持久化，跨 SW 生命周期存活 |

权限：`declarativeNetRequest`、`declarativeNetRequestWithHostAccess`、`storage`、`<all_urls>`。
> `<all_urls>` 是改头生效的前提（DNR `modifyHeaders` 需要匹配 URL 的主机权限）。个人/开发用途可接受。

## 3. 目录结构

```
header-forge/
├── manifest.json            # MV3 声明（已写）
├── background.js            # Service Worker：storage <-> DNR 动态规则同步
├── options.html/.js/.css    # 全功能规则管理页
├── popup.html/.js/.css      # 快捷开关面板
├── shared/
│   ├── constants.js         # HF 命名空间 + 数据模型 + 工厂（THE CONTRACT，已写）
│   ├── storage.js           # HF.Store —— chrome.storage.local 访问层
│   ├── rules-engine.js      # HF.Engine —— 规则校验 + Rule→DNR 转换（纯函数）
│   └── templates.js         # HF.TEMPLATES —— 预设模板
├── icons/                   # 16/32/48/128 PNG
├── test/echo.html           # 本地头回显测试页
└── README.md
```

## 4. 数据模型

见 `shared/constants.js` 顶部注释（唯一事实来源）。摘要：

```js
HeaderOp = { header, operation:'set'|'remove'|'append', value }
Rule = { id, enabled, name, priority, matchType:'urlFilter'|'regex',
         urlFilter, resourceTypes:[], requestHeaders:[], responseHeaders:[] }
```

`urlFilter` 为空 ⇒ 匹配所选资源类型的全部 URL。`resourceTypes` 为空 ⇒ 全部类型。

## 5. 共享 API 契约（所有模块据此编码）

### `HF.Store`（storage.js）— 全部 async，返回 Promise
- `getRules() → Rule[]`
- `saveRules(rules) → rules`
- `getGlobalEnabled() → boolean`（缺省 `true`）
- `setGlobalEnabled(v:boolean) → boolean`
- `nextId() → number`（单调递增，持久化于 `ID_SEQ`，用作 DNR ruleId）

### `HF.Engine`（rules-engine.js）— 纯函数，无 DOM/存储
- `validateRule(rule) → { ok:boolean, errors:string[] }`
- `ruleToDnr(rule) → DnrRule|null`（禁用/非法返回 `null`）
- `rulesToDnr(rules, globalEnabled) → DnrRule[]`（全局关闭 ⇒ `[]`）

转换要点：
- `remove` 操作**不得**带 `value`；`set`/`append` 必须有 `value`。
- `condition` 永远含 `resourceTypes`（空则补全为全部类型），保证条件合法；
  `matchType==='regex'` 用 `regexFilter`，否则非空才用 `urlFilter`，二者互斥。
- `action.type='modifyHeaders'`，非空才挂 `requestHeaders`/`responseHeaders`。

### `HF.TEMPLATES`（templates.js）
`Array<{ label, group, requestHeaders?:HeaderOp[], responseHeaders?:HeaderOp[] }>`。

### 常量（constants.js，已写）
`HF.STORAGE_KEYS`、`HF.OPERATIONS`/`OP_LIST`、`HF.MATCH_TYPES`、`HF.RESOURCE_TYPES`、
`HF.PROTECTED_HEADERS`、`HF.createHeaderOp()`、`HF.createRule()`、`HF.isProtectedHeader()`。

## 6. 数据流

```
options/popup 改规则
   │  HF.Store.saveRules()
   ▼
chrome.storage.local
   │  chrome.storage.onChanged
   ▼
background.js (SW)
   │  HF.Engine.rulesToDnr(rules, globalEnabled)
   ▼
chrome.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules })
```

- 用稳定的 `Rule.id` 作为 DNR ruleId，增量增删，避免全量抖动。
- 全局关闭 ⇒ `rulesToDnr` 返回 `[]` ⇒ 清空所有动态规则。

## 7. 错误处理与限制

- DNR 校验失败：UI 层 `validateRule` 前置拦截；SW 侧 `updateDynamicRules` 的 rejection 记录到控制台。
- **保护头**：`HF.isProtectedHeader()` 命中时 UI 黄色警告（Chrome 对 `Cookie`/`Host`/`Sec-*` 等有改写限制，不静默失败）。
- `append` 仅对 Chrome 白名单头生效；其余情况转换层照传，由浏览器兜底。
- 动态规则数量上限（≥5000）对个人使用充裕。

## 8. 测试

免构建：`chrome://extensions` → 开发者模式 → 加载已解压 → 选 `header-forge/`。
- `test/echo.html`：内嵌脚本回显 `fetch` 请求头，本地验证规则是否生效。
- 亦可配合 httpbin.org/headers 验证。
- 手动清单见 README。

## 9. YAGNI / 暂不做

- 不做云同步、不做规则定时调度、不做请求体改写、不做按 Tab/按域名 UI 分组。
- 不做国际化框架（界面直接中文）。
