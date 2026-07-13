/* =====================================================================
 * HeaderBypass — shared/templates.js
 * ---------------------------------------------------------------------
 * HF.TEMPLATES — 一键预设头操作库，面向授权安全测试场景设计。
 *
 * 分类围绕三大实战领域组织：
 *   · 渗透测试 (penetration testing)
 *   · 漏洞挖掘 (vulnerability research)
 *   · 金融对抗 (fintech / anti-fraud evaluation)
 *
 * 8 个功能分类，共 52 条预设。选项页按 `group` 自动分组渲染为分类
 * 筹码 (chip)，↑ 前缀为请求头预设、↓ 前缀为响应头预设，点击即把该
 * 预设的头操作追加到当前规则。
 *
 * Shape: Array<{ label, group, requestHeaders?:HeaderOp[],
 *                responseHeaders?:HeaderOp[] }>
 * HeaderOp 由 HF.createHeaderOp 工厂构建，匹配数据模型。以 CLASSIC
 * 脚本形式在 shared/constants.js 之后加载。
 *
 * 说明：Host / Origin / Sec-* 等头在 declarativeNetRequest 中受浏览器
 * 限制，仍收录（选项页会对受保护头显示告警）；X-Forwarded-* 系可靠生效。
 * ===================================================================== */
(function (root) {
  'use strict';
  const HF = (root.HF = root.HF || {});
  const OPS = HF.OPERATIONS;

  // 统一构建一个头操作；remove 需显式传 ''，避免 Object.assign 把 value
  // 覆盖成 undefined（clone 走 JSON 时会丢键）。
  function req(header, operation, value) {
    return HF.createHeaderOp({
      header: header,
      operation: operation,
      value: value == null ? '' : value,
    });
  }

  HF.TEMPLATES = [
    /* ============================================================ *
     * 1. IP 伪造·来源伪装                                           *
     *    绕过 IP 白名单 / 地理限制 / 速率限制 / 风控地域判定        *
     * ============================================================ */
    {
      label: '本地回环(XFF)',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [req('X-Forwarded-For', OPS.SET, '127.0.0.1')],
    },
    {
      label: '内网IP(X-Real-IP)',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [req('X-Real-IP', OPS.SET, '192.168.1.1')],
    },
    {
      label: 'IPv6回环(XFF)',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [req('X-Forwarded-For', OPS.SET, '::1')],
    },
    {
      label: '公网地理(CF-IP)',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [req('CF-Connecting-IP', OPS.SET, '8.8.8.8')],
    },
    {
      label: '伪造代理链(XFF追加)',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [req('X-Forwarded-For', OPS.APPEND, '203.0.113.7, 70.41.3.18')],
    },
    {
      label: '一键伪造全来源',
      group: 'IP 伪造·来源伪装',
      requestHeaders: [
        req('X-Forwarded-For', OPS.SET, '127.0.0.1'),
        req('X-Real-IP', OPS.SET, '127.0.0.1'),
        req('X-Client-IP', OPS.SET, '127.0.0.1'),
        req('X-Originating-IP', OPS.SET, '127.0.0.1'),
        req('X-Remote-IP', OPS.SET, '127.0.0.1'),
        req('X-Remote-Addr', OPS.SET, '127.0.0.1'),
        req('Client-IP', OPS.SET, '127.0.0.1'),
        req('True-Client-IP', OPS.SET, '127.0.0.1'),
        req('CF-Connecting-IP', OPS.SET, '127.0.0.1'),
        req('Fastly-Client-IP', OPS.SET, '127.0.0.1'),
        req('X-ProxyUser-Ip', OPS.SET, '127.0.0.1'),
        req('Proxy-Client-IP', OPS.SET, '127.0.0.1'),
        req('WL-Proxy-Client-IP', OPS.SET, '127.0.0.1'),
      ],
    },

    /* ============================================================ *
     * 2. Host 注入·越权绕过                                         *
     *    密码重置投毒 / 缓存投毒 / 虚拟主机混淆 / 403 路径绕过      *
     * ============================================================ */
    {
      label: '转发Host投毒',
      group: 'Host 注入·越权绕过',
      requestHeaders: [req('X-Forwarded-Host', OPS.SET, 'evil.example.com')],
    },
    {
      label: '403越权绕过',
      group: 'Host 注入·越权绕过',
      requestHeaders: [
        req('X-Original-URL', OPS.SET, '/admin'),
        req('X-Rewrite-URL', OPS.SET, '/admin'),
      ],
    },
    {
      label: '伪造Host(X-Host)',
      group: 'Host 注入·越权绕过',
      requestHeaders: [req('X-Host', OPS.SET, 'evil.example.com')],
    },
    {
      label: '虚拟主机混淆',
      group: 'Host 注入·越权绕过',
      requestHeaders: [req('X-Forwarded-Server', OPS.SET, 'internal.example.com')],
    },
    {
      label: '原始Host伪造',
      group: 'Host 注入·越权绕过',
      requestHeaders: [req('X-Original-Host', OPS.SET, 'internal.example.com')],
    },
    {
      label: 'Host改写',
      group: 'Host 注入·越权绕过',
      requestHeaders: [req('Host', OPS.SET, 'localhost')],
    },

    /* ============================================================ *
     * 3. 协议·端口伪造                                              *
     *    强制 HTTPS 方案 / 端口伪造 / 降级升级绕过                  *
     * ============================================================ */
    {
      label: '强制HTTPS(XFP)',
      group: '协议·端口伪造',
      requestHeaders: [req('X-Forwarded-Proto', OPS.SET, 'https')],
    },
    {
      label: 'TLS组合(XFP+Ssl)',
      group: '协议·端口伪造',
      requestHeaders: [
        req('X-Forwarded-Proto', OPS.SET, 'https'),
        req('X-Forwarded-Ssl', OPS.SET, 'on'),
      ],
    },
    {
      label: '前端HTTPS',
      group: '协议·端口伪造',
      requestHeaders: [req('Front-End-Https', OPS.SET, 'on')],
    },
    {
      label: '伪造443端口',
      group: '协议·端口伪造',
      requestHeaders: [req('X-Forwarded-Port', OPS.SET, '443')],
    },
    {
      label: 'IIS方案(X-Url-Scheme)',
      group: '协议·端口伪造',
      requestHeaders: [req('X-Url-Scheme', OPS.SET, 'https')],
    },
    {
      label: '清除协议头',
      group: '协议·端口伪造',
      requestHeaders: [req('X-Forwarded-Proto', OPS.REMOVE, '')],
    },

    /* ============================================================ *
     * 4. 认证·会话测试                                              *
     *    缺失认证 / 注入令牌 / 头式 API 密钥 / 伪装已登录身份       *
     * ============================================================ */
    {
      label: '注入 Bearer Token',
      group: '认证·会话测试',
      requestHeaders: [
        req('Authorization', OPS.SET,
          'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
          'eyJzdWIiOiIxMDAxIiwibmFtZSI6ImFkbWluIiwicm9sZSI6ImFkbWluIiwiaWF0IjoxNzUxMzI4MDAwLCJleHAiOjE3ODI4NjQwMDB9.' +
          'SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQssw5c'),
      ],
    },
    {
      label: 'Basic 弱口令',
      group: '认证·会话测试',
      requestHeaders: [req('Authorization', OPS.SET, 'Basic YWRtaW46YWRtaW4=')],
    },
    {
      label: '注入 API Key',
      group: '认证·会话测试',
      requestHeaders: [req('X-API-Key', OPS.SET, 'sk-test-1234567890abcdef')],
    },
    {
      label: '注入 X-Auth-Token',
      group: '认证·会话测试',
      requestHeaders: [req('X-Auth-Token', OPS.SET, 'a3f9c1d7e2b4f6a08d5e9c8b7a6f5e4d2c')],
    },
    {
      label: '伪装已登录用户',
      group: '认证·会话测试',
      requestHeaders: [
        req('X-Forwarded-User', OPS.SET, 'admin'),
        req('X-Remote-User', OPS.SET, 'admin'),
      ],
    },
    {
      label: '删除授权头',
      group: '认证·会话测试',
      requestHeaders: [req('Authorization', OPS.REMOVE, '')],
    },

    /* ============================================================ *
     * 5. 缓存·CDN 对抗                                              *
     *    未键头缓存投毒 / 强制回源 / 缓存欺骗                       *
     * ============================================================ */
    {
      label: '投毒 X-Forwarded-Host',
      group: '缓存·CDN 对抗',
      requestHeaders: [req('X-Forwarded-Host', OPS.SET, 'evil.example.com')],
    },
    {
      label: '投毒 X-Forwarded-Scheme',
      group: '缓存·CDN 对抗',
      requestHeaders: [req('X-Forwarded-Scheme', OPS.SET, 'https')],
    },
    {
      label: '投毒 X-Original-URL',
      group: '缓存·CDN 对抗',
      requestHeaders: [req('X-Original-URL', OPS.SET, '/admin')],
    },
    {
      label: '强制回源(no-cache)',
      group: '缓存·CDN 对抗',
      requestHeaders: [
        req('Cache-Control', OPS.SET, 'no-cache'),
        req('Pragma', OPS.SET, 'no-cache'),
      ],
    },
    {
      label: '删除条件请求头',
      group: '缓存·CDN 对抗',
      requestHeaders: [
        req('If-None-Match', OPS.REMOVE, ''),
        req('If-Modified-Since', OPS.REMOVE, ''),
      ],
    },
    {
      label: '响应标记 X-Cache-Test',
      group: '缓存·CDN 对抗',
      responseHeaders: [req('X-Cache-Test', OPS.SET, 'header-forge')],
    },

    /* ============================================================ *
     * 6. UA·设备·爬虫伪装                                           *
     *    移动端专用接口 / UA 型 WAF 绕过 / 爬虫伪装 / SEO 伪装测试  *
     * ============================================================ */
    {
      label: 'iPhone Safari',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [
        req('User-Agent', OPS.SET,
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4_1 like Mac OS X) ' +
          'AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4.1 ' +
          'Mobile/15E148 Safari/604.1'),
      ],
    },
    {
      label: 'Android Chrome',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [
        req('User-Agent', OPS.SET,
          'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36'),
      ],
    },
    {
      label: 'Windows Chrome',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [
        req('User-Agent', OPS.SET,
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
          '(KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36'),
      ],
    },
    {
      label: 'Googlebot 爬虫',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [
        req('User-Agent', OPS.SET,
          'Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) ' +
          'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 ' +
          'Mobile Safari/537.36 (compatible; Googlebot/2.1; ' +
          '+http://www.google.com/bot.html)'),
      ],
    },
    {
      label: 'Baiduspider 爬虫',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [
        req('User-Agent', OPS.SET,
          'Mozilla/5.0 (compatible; Baiduspider/2.0; ' +
          '+http://www.baidu.com/search/spider.html)'),
      ],
    },
    {
      label: 'curl 命令行',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [req('User-Agent', OPS.SET, 'curl/8.21.0')],
    },
    {
      label: 'Postman',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [req('User-Agent', OPS.SET, 'PostmanRuntime/7.32.3')],
    },
    {
      label: '移除 User-Agent',
      group: 'UA·设备·爬虫伪装',
      requestHeaders: [req('User-Agent', OPS.REMOVE, '')],
    },

    /* ============================================================ *
     * 7. 金融风控对抗                                               *
     *    设备绑定 / 地理围栏 / 设备指纹 / 风控信任客户端头评估      *
     * ============================================================ */
    {
      label: '伪造设备指纹',
      group: '金融风控对抗',
      requestHeaders: [req('X-Device-Fingerprint', OPS.SET, 'a1b2c3d4e5f67890abcdef1234567890')],
    },
    {
      label: '伪造设备ID',
      group: '金融风控对抗',
      requestHeaders: [req('X-Device-Id', OPS.SET, 'a1b2c3d4-e5f6-7890-abcd-ef1234567890')],
    },
    {
      label: '伪造 IMEI',
      group: '金融风控对抗',
      requestHeaders: [req('X-Imei', OPS.SET, '861234567890123')],
    },
    {
      label: '伪造时区(上海)',
      group: '金融风控对抗',
      requestHeaders: [req('X-Timezone', OPS.SET, 'Asia/Shanghai')],
    },
    {
      label: '伪造来源IP',
      group: '金融风控对抗',
      requestHeaders: [req('X-Forwarded-For', OPS.SET, '36.152.44.95')],
    },
    {
      label: '删除设备指纹',
      group: '金融风控对抗',
      requestHeaders: [req('X-Device-Fingerprint', OPS.REMOVE, '')],
    },
    {
      label: '伪造整套设备身份',
      group: '金融风控对抗',
      requestHeaders: [
        req('X-Device-Id', OPS.SET, 'a1b2c3d4-e5f6-7890-abcd-ef1234567890'),
        req('X-Device-Model', OPS.SET, 'iPhone15,2'),
        req('X-Os-Version', OPS.SET, '17.4.1'),
        req('X-App-Version', OPS.SET, '8.9.0'),
      ],
    },

    /* ============================================================ *
     * 8. 调试·信息收集                                              *
     *    调试开关 / XHR 分支 / 内容协商 / 链路追踪                  *
     * ============================================================ */
    {
      label: '标记为 XHR 请求',
      group: '调试·信息收集',
      requestHeaders: [req('X-Requested-With', OPS.SET, 'XMLHttpRequest')],
    },
    {
      label: '标记为安卓应用',
      group: '调试·信息收集',
      requestHeaders: [req('X-Requested-With', OPS.SET, 'com.example.app')],
    },
    {
      label: '开启调试模式',
      group: '调试·信息收集',
      requestHeaders: [
        req('X-Debug', OPS.SET, 'true'),
        req('X-Debug-Mode', OPS.SET, '1'),
      ],
    },
    {
      label: '强制 JSON 响应',
      group: '调试·信息收集',
      requestHeaders: [req('Accept', OPS.SET, 'application/json')],
    },
    {
      label: '强制 HTML 响应',
      group: '调试·信息收集',
      requestHeaders: [req('Accept', OPS.SET, 'text/html')],
    },
    {
      label: '语言:英文',
      group: '调试·信息收集',
      requestHeaders: [req('Accept-Language', OPS.SET, 'en-US')],
    },
    {
      label: '注入追踪 ID',
      group: '调试·信息收集',
      requestHeaders: [
        req('X-Correlation-Id', OPS.SET, '5f8a3c2e-1b9d-4e7a-9c3f-2d6b8a1e4f07'),
        req('X-Request-Id', OPS.SET, '5f8a3c2e-1b9d-4e7a-9c3f-2d6b8a1e4f07'),
      ],
    },
  ];
})(typeof self !== 'undefined' ? self : this);
