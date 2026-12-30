// lib/inject.mjs —— 记忆自动注入 + 低相关挂起（原 dsh-memory-inject 逻辑，2026-12-31 并入）
// 每轮真人发言自动搜宫殿，相关记忆卡注入系统提示；连续无命中挂起，按周期试探。
import { callLoose, coreUserText, isAckOnly } from './shared.mjs'

const WING_WHITELIST = new Set([
  '工具', '错题本', '项目', '拿旺财', '个人', '索引',
  'tools', 'technical', 'reference', 'insight', 'personal', 'wing_user',
])
const WING_BLOCKLIST = new Set(['存档', 'games', 'hermes', 'wing_hanako', '星栖', '星烬'])

const SIM_THRESHOLD = 0.55
const MAX_CARDS = 3
const CARD_MAX_CHARS = 160
const BUDGET_CHARS = 1200
const DEDUP_MS = 30 * 60 * 1000
const SUSPEND_AFTER = 3
const PROBE_EVERY = 5

function worthSearching(text) {
  const t = String(text || '').trim()
  if (isAckOnly(t)) return false
  if (t.length < 8) return false
  return true
}

/** 从 chunk 正文提取可读标题：优先【】标题行，跳过 JSON/配置/元数据行。 */
function extractTitle(text) {
  const lines = String(text || '').split('\n').map(l => l.trim()).filter(Boolean)
  for (const l of lines.slice(0, 5)) {
    if (l.startsWith('{') || l.startsWith('[') || l.startsWith('"')) continue
    if (l.startsWith('insert') || l.startsWith('- id:')) continue
    const m = l.match(/^【([^】]+)】(.*)/)
    if (m) return (m[1] + ' ' + m[2]).slice(0, CARD_MAX_CHARS).trim()
    if (/^(时效|出处|可信度|适用性|备注|PS)[:：]/.test(l)) continue
    if (l.length >= 8 && !l.slice(0, 20).includes(';') && !l.slice(0, 20).includes('{')) return l.slice(0, CARD_MAX_CHARS)
  }
  return ''
}

async function searchPalace(text, timeoutMs = 15000) {
  const r = await callLoose('mempalace_search', { query: text.slice(0, 200), limit: 8 }, timeoutMs)
  if (!r || r.__rpcError || r.__parseError) return []
  return (r.results || []).filter(r => {
    if (!r || !r.drawer_id) return false
    if (WING_BLOCKLIST.has(r.wing)) return false
    if (!WING_WHITELIST.has(r.wing)) return false
    return Number(r.similarity || 0) >= SIM_THRESHOLD
  })
}

export function applyInject(ctx, sessionIdOf) {
  const state = {
    cards: [],
    suspendTurns: 0,
    suspended: false,
    probeCount: 0,
    recent: new Map(),
  }

  const onEvent = (_session, event) => {
    try {
      if (!event || event.type !== 'user/message') return
      if (event.data?.source?.kind !== 'user') return
      const text = coreUserText(event.data.content)
      if (!worthSearching(text)) return

      if (state.suspended) {
        state.probeCount++
        if (state.probeCount < PROBE_EVERY) return
        state.probeCount = 0
      }

      searchPalace(text).then(hits => {
        const now = Date.now()
        const fresh = hits.filter(h => {
          const last = state.recent.get(h.drawer_id) || 0
          return now - last > DEDUP_MS
        })
        if (fresh.length) {
          state.cards = fresh.slice(0, MAX_CARDS).map(h => ({
            drawerId: h.drawer_id,
            title: extractTitle(h.text || ''),
            sim: Number(h.similarity || 0).toFixed(2),
          })).filter(c => c.title)
          for (const c of state.cards) state.recent.set(c.drawerId, now)
          if (state.recent.size > 300) {
            let n = 0
            for (const k of state.recent.keys()) { state.recent.delete(k); if (++n >= 150) break }
          }
          state.suspendTurns = 0
          state.suspended = false
          ctx.logger?.info?.(`nudge:inject 注入 ${state.cards.length} 条（${state.cards.map(c => c.sim).join(',')}）`)
        } else {
          state.cards = []
          state.suspendTurns++
          if (!state.suspended && state.suspendTurns >= SUSPEND_AFTER) {
            state.suspended = true
            state.probeCount = 0
            ctx.logger?.info?.(`nudge:inject 连续 ${SUSPEND_AFTER} 轮无命中，挂起（每 ${PROBE_EVERY} 轮试探）`)
          }
        }
      }).catch(() => {})
    } catch (e) {
      try { ctx.logger?.warn?.('nudge:inject event 失败（已忽略）' + String(e && e.message || e)) } catch {}
    }
  }

  ctx.on('session/event', onEvent)

  ctx.systemPrompt.context({
    name: 'memory:inject',
    order: 950,
    interpolate: false,
    text: (assembly) => {
      try {
        if (!state.cards.length) return ''
        const agentId = assembly && assembly.agent && assembly.agent.id
        if (!agentId) return ''
        const lines = ['【宫殿相关记忆】（自动召回，仅供参照，细节用 mempalace_get_drawer 读原文）']
        let budget = BUDGET_CHARS
        for (const c of state.cards) {
          const line = `- [${c.sim}] ${c.title}`
          if (line.length > budget) break
          budget -= line.length
          lines.push(line)
        }
        return lines.length > 1 ? lines.join('\n') : ''
      } catch { return '' }
    },
  })

  ctx.logger?.info?.('nudge:inject 自动注入已装载')
}
