// lib/debt.mjs —— 落笔欠账（原 dsh-palace-debt v0.2.1 逻辑，2026-12-31 并入）
// 拿旺财说了值得记的话（显式「记住/存一下」或明确的偏好/决定/雷点），
// 当场没写宫殿 → 下一轮请求顶上【欠账】提醒；落笔即销账，最多催三轮。
import { callLoose, coreUserText, isAckOnly } from './shared.mjs'

const MAX_TURNS = 3

function isWriteTool(toolName) {
  const n = String(toolName || '')
  if (!/mempalace|mnemon/i.test(n)) return false
  return /(add_drawer|add|put|create|update|checkpoint|remember|runtime_memory|manage|write|append)/i.test(n)
}

const SHELL_TOOL = /(pwsh|powershell|bash|shell|exec|command|terminal|run_)/i
const WRITE_HINT = /(add_drawer|mempalace_checkpoint|mempalace_artifact_put|mnemon_runtime_memory|mnemon_remember)/i
function isShellWrite(toolName, rawArguments) {
  if (!SHELL_TOOL.test(String(toolName || ''))) return false
  return WRITE_HINT.test(String(rawArguments || ''))
}

const SAVE_KEYWORDS = [
  '记住', '记下', '记一下', '记住一下', '存一下', '存一哈', '存下', '存档', '帮我记',
  '写进记忆', '记到宫殿', '存进宫殿', '存记忆', '你自己存', '记到记忆', '先存', '给存',
]

const PATTERNS = [
  { re: /决定|以后就|从今|别再|再也不|约定|答应我|保证|不许|永远/, why: '决定/约定' },
  { re: /喜欢|讨厌|受不了|最烦|爱吃|不吃|忌口|偏好|别给我/, why: '偏好/口味' },
  { re: /我叫|我的名字|我家|我住|生日|工作在|养了|家里有/, why: '关于你的事实' },
  { re: /雷点|忌讳|不许提|别问|别说这个|别提/, why: '雷点/边界' },
  { re: /你以后|给我记住|记住了|以后注意|以后都|以后自己|以后你|以后我们|以后遇到/, why: '教导/纠正' },
  { re: /先记|回头用|下次用|万一以后|万一哪天/, why: '备用知识' },
]

/** 挂账判据（纯函数）。克制优先：宁漏勿噪。 */
export function detectDebt(text) {
  const t = String(text || '').trim()
  if (isAckOnly(t)) return null
  const kw = SAVE_KEYWORDS.find((k) => t.includes(k))
  if (kw) return { why: kw }
  const hits = PATTERNS.filter((p) => p.re.test(t))
  if (hits.length >= 2) return { why: hits.map((h) => h.why).join('、') }
  if (hits.length === 1) {
    // 教导/纠正类常是短句，门槛 10 字；其余 20 字防误报
    const min = hits[0].why === '教导/纠正' ? 10 : 20
    if (t.length >= min) return { why: hits[0].why }
  }
  return null
}

export function applyDebt(ctx, sessionIdOf) {
  const state = {
    debt: null,
    writeAt: new Map(),
    calls: new Map(),
  }

  const onEvent = (_session, event) => {
    try {
      if (!event || !event.type) return

      if (event.type === 'tool/call') {
        const d = event.data || {}
        if (d.callId && d.name) {
          state.calls.set(String(d.callId), { name: String(d.name), args: typeof d.arguments === 'string' ? d.arguments : '' })
          if (state.calls.size > 200) {
            let n = 0
            for (const k of state.calls.keys()) { state.calls.delete(k); if (++n >= 100) break }
          }
        }
        return
      }

      if (event.type === 'tool/result') {
        const d = event.data || {}
        const msg = d.message || {}
        const callId = String(msg.toolCallId || d.callId || '')
        const call = state.calls.get(callId) || { name: '', args: '' }
        state.calls.delete(callId)
        if (msg.isError === true || Boolean(d.error)) return
        if (!isWriteTool(call.name) && !isShellWrite(call.name, call.args)) return
        const sid = sessionIdOf(_session)
        state.writeAt.set(sid, Date.now())
        if (state.writeAt.size > 500) {
          let n = 0
          for (const k of state.writeAt.keys()) { state.writeAt.delete(k); if (++n >= 250) break }
        }
        if (state.debt && state.debt.sessionId === sid) {
          ctx.logger?.info?.(`nudge:debt 已落笔（${call.name}），销账（${state.debt.why}）`)
          state.debt = null
        }
        return
      }

      if (event.type !== 'user/message') return
      if (event.data?.source?.kind !== 'user') return
      const sid = sessionIdOf(_session)
      const text = coreUserText(event.data.content)
      if (!text) return

      if (state.debt) {
        if (state.debt.sessionId !== sid) state.debt = null
        else if ((state.writeAt.get(sid) || 0) > state.debt.at) state.debt = null
        else {
          state.debt.turns += 1
          if (state.debt.turns > MAX_TURNS) {
            ctx.logger?.info?.(`nudge:debt 催满 ${MAX_TURNS} 轮没落笔，放弃（${state.debt.why}）`)
            state.debt = null
          }
        }
      }

      const hit = detectDebt(text)
      if (hit) {
        state.debt = { why: hit.why, sessionId: sid, at: Date.now(), turns: 0 }
        ctx.logger?.info?.(`nudge:debt 挂账（${hit.why}）`)
      }
    } catch (e) {
      try { ctx.logger?.warn?.('nudge:debt event 失败（已忽略）' + String(e && e.message || e)) } catch {}
    }
  }

  ctx.on('session/event', onEvent)

  ctx.systemPrompt.context({
    name: 'palace:debt',
    order: 960,
    interpolate: false,
    text: (assembly) => {
      try {
        const debt = state.debt
        if (!debt) return ''
        const agentId = assembly && assembly.agent && assembly.agent.id
        if (!agentId || String(agentId) !== debt.sessionId) return ''
        return `【欠账】刚才聊到了值得记的事（${debt.why}），但我还没写进记忆宫殿。要么现在补一条（mempalace_add_drawer），要么在回复里说清这次为什么不记。`
      } catch { return '' }
    },
  })

  ctx.logger?.info?.('nudge:debt 落笔欠账已装载')
}
