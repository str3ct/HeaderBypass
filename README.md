# HeaderBypass ▦

批量 **新增 / 修改 / 删除** HTTP **请求头**与**响应头**的规则化 Chrome 扩展。
Manifest V3 · 原生 JS 免构建 · 基于 `chrome.declarativeNetRequest`(DNR) 动态规则。

## 功能

- ✅ 以**规则**管理请求头改写：`set` / `remove` / `append`
- ✅ 同时支持**请求头**与**响应头**
- ✅ **URL 匹配**：DNR `urlFilter` 语法或**正则**；可按**资源类型**过滤
- ✅ 每条规则独立**启停** + **全局总开关**
- ✅ **导入 / 导出**规则集（JSON）
- ✅ 内置**预设模板**（UA、X-Forwarded-For、Referer、Origin、CORS 等）
- ✅ 选项页全功能管理 + 工具栏弹窗快捷开关

## 安装（开发者模式加载）

1. 打开 `chrome://extensions`
2. 右上角开启 **开发者模式**
3. 点 **加载已解压的扩展程序**，选择本目录 `header-forge/`
4. 点击工具栏图标打开快捷面板；右键图标 → **选项** 进入完整设置

> 无需任何构建步骤，直接加载源码即可。

## 使用

**新建规则（选项页）**
- 名称、启用开关
- 匹配方式：`urlFilter`（如 `||example.com^`）或 `regex`
- URL 匹配：留空 = 匹配全部；资源类型不选 = 全部类型
- 请求头 / 响应头：每行一个 `头名 + 操作 + 值`（`remove` 无需值）
- 可从**模板**快速插入常用头

**常用 `urlFilter` 写法**

| 写法 | 含义 |
|------|------|
| `||example.com^` | 匹配 example.com 及其子域 |
| `*example.com*` | 任意位置含 example.com |
| `https://api.*` | 以 https://api. 开头 |
| 留空 | 匹配全部 URL |

**验证是否生效**：用浏览器打开 `test/echo.html`，按页面步骤对 `||httpbin.org^` 建一条规则并发送测试请求，即可看到服务器实际收到的头。

## 目录结构

```
manifest.json            # MV3 声明
background.js            # Service Worker：storage <-> DNR 动态规则同步
options.html/.js/.css    # 全功能规则管理页
popup.html/.js/.css      # 快捷开关面板
shared/
  constants.js           # HF 命名空间 + 数据模型（契约）
  storage.js             # HF.Store —— chrome.storage.local
  rules-engine.js        # HF.Engine —— 校验 + Rule→DNR 转换
  templates.js           # HF.TEMPLATES —— 预设模板
icons/                   # 扩展图标
scripts/gen-icons.js     # 图标生成脚本（node scripts/gen-icons.js）
test/echo.html           # 头回显测试页
docs/superpowers/specs/  # 设计文档
```

## 数据模型

```js
HeaderOp = { header, operation:'set'|'remove'|'append', value }
Rule = {
  id, enabled, name, priority,
  matchType:'urlFilter'|'regex',
  urlFilter, resourceTypes:[],
  requestHeaders:[HeaderOp], responseHeaders:[HeaderOp]
}
```

## 已知限制

- Chrome 对少数**特权头**（如 `Cookie`、`Host`、`Sec-*`、`Content-Length` 等）有 DNR 改写限制；UI 会以 ⚠ 提示，改写可能不生效。
- `append` 仅对 Chrome 白名单头生效；`set`/`remove` 通用。
- 规则存于 `chrome.storage.local`，仅本地，不云同步。

## 技术说明

- 改头走 `declarativeNetRequest` **动态规则**；后台 Service Worker 监听 `storage.onChanged`，把规则增量同步为 DNR 规则。
- 权限：`declarativeNetRequest` + `declarativeNetRequestWithHostAccess` + `storage` + `<all_urls>`（改头需匹配 URL 的主机权限）。
