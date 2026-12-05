# 插件回归清单（8.2）

改插件后按顺序过一遍；前两步可自动化，第三步必须在真实浏览器里做。

## 1. 命令行门禁

```bash
pnpm check:extension                    # manifest / 引用 / 权限白名单 / 不联网
pnpm exec vitest run extensions/hotlens-browser/link-core.test.ts
```

期望：`浏览器插件检查通过`；7 个链接契约用例全绿。

## 2. 站点联动（Playwright）

```bash
pnpm e2e apps/web/e2e/extension.spec.ts
```

覆盖：用插件同一份 `searchUrl()` 生成的地址打开站点搜索，能命中看板上的第一条话题。

## 3. 真实浏览器冒烟（每次发版）

1. 加载扩展，确认无红色错误、popup 能打开；
2. 任意文章页 → 「在 HotLens 搜索本页标题」→ 新标签打开站内搜索，URL 编码正确；
3. 「收藏此页」→ 列表出现该页；刷新 popup 仍在；删除后消失；
4. 选中一段文字 → 「生成命令」→ 命令可粘贴执行；含 `'` 时明确拒绝；
5. `chrome://extensions` 的权限列表里没有「读取和更改您在所有网站上的数据」。
