// lib/shared.mjs —— 两个模块共享：宫殿 MCP 客户端 + 真人输入检测
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const PALACE_MCP = process.env.NUDGE_PALACE_MCP || 'http://127.0.0.1:19530/mcp'

let rpcId = 0
/** 一次 tools/call。永不抛：失败给 { __rpcError } / { __parseError }（两个模块都要跑完所有检查项）。 */
export async function callLoose(name, args = {}, timeoutMs = 20000) {
  try {
    const res = await fetch(PALACE_MCP, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method: 'tools/call', params: { name, arguments: args } }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    const raw = await res.text()
    const txt = raw.trim()
    let env = null
    if (txt[0] === '{') { try { env = JSON.parse(txt) } catch {} }
    if (!env) {
      const sse = txt.split('\n').filter(l => l.startsWith('data: ')).map(l => l.slice(6)).join('')
      if (sse) { try { env = JSON.parse(sse) } catch {} }
    }
    if (!env) return { __parseError: true }
    if (env.error) return { __rpcError: env.error }
    const text = env.result?.content?.[0]?.text
    if (typeof text !== 'string') return { __parseError: true }
    try { return JSON.parse(text) } catch { return { text } }
  } catch (e) { return { __rpcError: String(e && e.message || e) } }
}

/** 从 content 块里取正文（图片、附件块忽略），切掉宿主追加的合成段落，只看真人那一段。 */
const SYNTHETIC_MARKERS = [
  '<skill_content',
  '<system-reminder',
  'MNEMON RUNTIME MEMORY SNAPSHOT',
  'Current runtime context',
  '[Compressed conversation section]',
  '执行任务时维护任务进度文件',
  '[SCHEDULE REMINDER]',
]

export function textOfBlocks(blocks) {
  if (typeof blocks === 'string') return blocks
  if (!Array.isArray(blocks)) return ''
  return blocks.filter(b => b && b.type === 'text').map(b => String(b.text || '')).join('\n')
}

export function coreUserText(blocks) {
  let t = textOfBlocks(blocks)
  for (const m of SYNTHETIC_MARKERS) {
    const i = t.indexOf(m)
    if (i >= 0) t = t.slice(0, i)
  }
  return t.trim()
}

/** 应答词/超短消息：两边都不当真。 */
const ACK_ONLY = /^(嗯+|哦+|好+|行|可以|对|是|收到|ok|6|哈哈+)[。！!？?~]*$/i
export function isAckOnly(text) {
  const t = String(text || '').trim()
  return !t || t.length < 6 || ACK_ONLY.test(t)
}
