/**
 * dsh-memory-nudge — 记忆轻推：落笔欠账 + 记忆自动注入（两模块合一）
 *
 * 2026-12-31 由 dsh-palace-debt（v0.2.1）与 dsh-memory-inject（v0.1.0）合并。
 * 两个模块都是「记忆主动找上门」：
 *   - debt（欠账）：拿旺财说了值得记的话没落笔 → 下一轮顶上【欠账】催办
 *   - inject（注入）：每轮自动搜宫殿，相关记忆卡注入系统提示；连续无命中挂起
 *
 * 思想来源：欠账机制借自 dsh-xiaoyu-wake（2026-11-25 评估，只取思想）；
 * 注入与挂起借自 FrogMoo/SuperMemory（2026-12-31 评估，只取思想）。
 *
 * 安全设计（照 palace-debt 标准）：
 *   - 两个 systemPrompt context 全程 try/catch：装配抛错等于每个请求都炸
 *   - 网络失败静默，不影响主流程
 *   - 零存储，状态只在进程内存，重启即清
 *   - 开关：NUDGE_DEBT=off 关欠账，NUDGE_INJECT=off 关注入
 *
 * 摘除 = 删 node_modules 里的目录 + 删 package.json 一行依赖 + 重启。
 */

import { applyDebt } from './lib/debt.mjs'
import { applyInject } from './lib/inject.mjs'

const name = 'memory-nudge'
const inject = ['systemPrompt']

function sessionIdOf(session) {
  try {
    const id = session && session.id
    return id ? String(id) : ''
  } catch { return '' }
}

export function apply(ctx) {
  const debtOn = (process.env.NUDGE_DEBT || '').toLowerCase() !== 'off'
  const injectOn = (process.env.NUDGE_INJECT || '').toLowerCase() !== 'off'
  if (debtOn) applyDebt(ctx, sessionIdOf)
  if (injectOn) applyInject(ctx, sessionIdOf)
  ctx.logger?.info?.(`memory-nudge: 已装载（debt=${debtOn ? 'on' : 'off'} inject=${injectOn ? 'on' : 'off'}）`)
}

export { name, inject }
