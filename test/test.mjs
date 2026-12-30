// memory-nudge 单测：欠账 + 注入两模块
import assert from 'node:assert'
import { apply } from '../index.js'
import { detectDebt } from '../lib/debt.mjs'
import { coreUserText, isAckOnly } from '../lib/shared.mjs'

// ── debt：判账（原 palace-debt 用例 + v0.2.1 新增）──
assert.deepEqual(detectDebt('这个先存下 万一复杂任务你可以提醒我用这个插件'), { why: '存下' }, '「存下」命中')
assert.deepEqual(detectDebt('般这种以后你都看简介哈'), { why: '教导/纠正' }, '教导类短句命中')
assert.deepEqual(detectDebt('更新harness以后自己打补丁嘛'), { why: '教导/纠正' }, '「以后自己」命中')
assert.equal(detectDebt('好的 没问题'), null, '应答不挂')
assert.equal(detectDebt('今天天气不错'), null, '闲聊不挂')

// ── shared：真人输入检测 ──
assert.equal(isAckOnly('嗯'), true, '应答词')
assert.equal(isAckOnly('这是一条正常的消息'), false, '正常消息')
assert.equal(coreUserText([{ type: 'text', text: '你好<system-reminder>噪声' }]), '你好', '切合成段')

// ── 装载：两个 context 都注册 ──
const contexts = []
const handlers = {}
const ctx = {
  logger: { info() {}, warn() {} },
  on: (n, f) => { handlers[n] = f },
  tools: { register: () => {} },
  systemPrompt: { context: (c) => contexts.push(c) },
}
apply(ctx)
assert.equal(contexts.length, 2, '两个 context（debt 960 + inject 950）')
const names = contexts.map(c => c.name).sort()
assert.deepEqual(names, ['memory:inject', 'palace:debt'], 'context 名正确')

// 两个 context 空状态都返回空
for (const c of contexts) {
  assert.equal(c.text({ agent: { id: 's1' } }), '', c.name + ' 空状态返回空')
}

// 事件处理不炸（非 user 消息、短消息直接忽略，不触发网络）
handlers['session/event']({ id: 't' }, { type: 'user/message', data: { source: { kind: 'runtime-context' }, content: [] } })
handlers['session/event']({ id: 't' }, { type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: '短' }] } })
handlers['session/event']({ id: 't' }, { type: 'tool/call', data: {} })
handlers['session/event']({ id: 't' }, { type: 'tool/result', data: {} })

console.log('ALL TESTS PASSED')
