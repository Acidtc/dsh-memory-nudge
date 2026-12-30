# dsh-memory-nudge

中文 | [English](README.en.md)

DeepSeek Harness（DSH）插件：**记忆轻推**——两个「记忆主动找上门」的机制合为一体。

> 思想来源：欠账机制借自 [dsh-xiaoyu-wake](https://github.com/abrahamadams2436-glitch/dsh-xiaoyu-wake)（2026-11-25 评估，只取思想）；注入与挂起借自 [FrogMoo/SuperMemory](https://github.com/FrogMoo/SuperMemory)（2026-12-31 评估，只取思想）。都只取思想，没装包。

## 两个模块

### 落笔欠账（debt）

拿旺财说了值得记的话（「记住」「存一下」，或明确的偏好/决定/雷点），当场没写进记忆宫殿，下一轮请求顶上就会多一行：

```
【欠账】刚才聊到了值得记的事（记住），但我还没写进记忆宫殿。要么现在补一条（mempalace_add_drawer），要么在回复里说清这次为什么不记。
```

落笔即销账，最多催三轮，之后安静放弃。判据克制：应答词、短消息、单条弱信号不挂账；教导/纠正类短句（≥10 字）也认。

### 记忆自动注入（inject）

每轮真人发言自动搜记忆宫殿，相关记忆卡注入系统提示（预算内 top-3）：

```
【宫殿相关记忆】（自动召回，仅供参照，细节用 mempalace_get_drawer 读原文）
- [0.67] palace-debt v0.2.1：判账增强 · 2026-12-30
- [0.64] 【DSH 0.4.0-rc.2 升级收尾】…
```

连续 3 轮无命中自动挂起（不再搜），每 5 轮试探一次，命中即恢复——防陈旧上下文持续占预算。

- **检索范围**：wing 白名单（工具/错题本/项目/拿旺财/个人/索引/tools/technical/reference/insight/personal/wing_user），排除存档转储、games、hermes 等噪音源
- **阈值**：similarity ≥ 0.55
- **去重**：同一抽屉 30 分钟内不重复注入
- **预算**：单条 ≤160 字符，总预算 1200 字符

## 安装

前置：DSH 0.4+，记忆宫殿（MemPalace）HTTP MCP 在跑（默认 `http://127.0.0.1:19530/mcp`）。

### 方式一：本地安装

```bash
# 1. clone 本仓库
git clone https://github.com/Acidtc/dsh-memory-nudge.git

# 2. 在 DSH profile 的 package.json 加依赖
#    "dsh-memory-nudge": "file:E:/path/to/dsh-memory-nudge"
# 3. bundles 加 "dsh-memory-nudge"
# 4. pnpm install（或手动同步 node_modules）+ 重启 DSH
```

### 开关（环境变量）

| 变量 | 默认 | 说明 |
|---|---|---|
| `NUDGE_DEBT` | on | `off` 关闭欠账 |
| `NUDGE_INJECT` | on | `off` 关闭注入 |
| `NUDGE_PALACE_MCP` | `http://127.0.0.1:19530/mcp` | 宫殿 MCP 地址 |

## 摘除

删 `node_modules/dsh-memory-nudge` + `package.json` 里一行依赖 + bundles 一行 + 重启。

## 测试

```bash
node test/test.mjs
```

## 许可

MIT
