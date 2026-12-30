# dsh-memory-nudge

[中文](README.md) | English

DeepSeek Harness (DSH) plugin: **memory nudge** — two "memory comes to you" mechanisms in one plugin.

> Ideas borrowed from [dsh-xiaoyu-wake](https://github.com/abrahamadams2436-glitch/dsh-xiaoyu-wake) (debt) and [FrogMoo/SuperMemory](https://github.com/FrogMoo/SuperMemory) (inject + suspend). Ideas only, no code copied.

## Two modules

### Debt (落笔欠账)

When the owner says something worth remembering ("remember this", "save that", or explicit preferences/decisions/landmines) and it wasn't written to the memory palace, the next turn gets a gentle reminder:

```
【欠账】刚才聊到了值得记的事（记住），但我还没写进记忆宫殿。要么现在补一条（mempalace_add_drawer），要么在回复里说清这次为什么不记。
```

Writing clears the debt. Nudges at most 3 turns, then gives up quietly.

### Inject (记忆自动注入)

Searches the memory palace on every real user message, injects relevant memory cards into the system prompt (top-3 within budget). After 3 consecutive turns with no hits, suspends searching; probes every 5 turns, resumes on hit.

- Wing whitelist (tools/mistakes/projects/owner/personal/index...), excludes transcripts/games/hermes
- Similarity threshold 0.55
- Per-drawer dedup window: 30 min
- Budget: 160 chars/card, 1200 chars total

## Install

Requires DSH 0.4+ and MemPalace HTTP MCP running (default `http://127.0.0.1:19530/mcp`).

```bash
git clone https://github.com/Acidtc/dsh-memory-nudge.git
# add "dsh-memory-nudge": "file:E:/path/to/dsh-memory-nudge" to profile package.json
# add "dsh-memory-nudge" to bundles
# pnpm install (or sync node_modules manually) + restart DSH
```

### Env switches

| Var | Default | Note |
|---|---|---|
| `NUDGE_DEBT` | on | `off` disables debt |
| `NUDGE_INJECT` | on | `off` disables inject |
| `NUDGE_PALACE_MCP` | `http://127.0.0.1:19530/mcp` | palace MCP address |

## Remove

Delete `node_modules/dsh-memory-nudge` + one line in package.json + one line in bundles + restart.

## Test

```bash
node test/test.mjs
```

## License

MIT
