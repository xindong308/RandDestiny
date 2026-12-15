/**
 * @file mock 适配器测试
 * @description 验证 Agent mock 适配器的确定性与关键约束（脚本草稿确定性、镜头不带视角与角色设定图生成确定的 PNG 等）。
 */
import { sniffImage } from '@utils/image.util'
import { MockAgentAdapter } from '../agent/adapters/mock.adapter'

describe('MockAgentAdapter', () => {
  const scriptInput = (prompt: string) => ({
    idempotencyKey: 'k',
    prompt,
    outputSchema: { type: 'object' },
    timeoutMs: 1_000,
  })

  it('相同提示词得到相同的脚本草稿，不同提示词结果不同', async () => {
    const agent = new MockAgentAdapter()
    const a = await agent.draftVideoScript(scriptInput('新品手表'))
    const b = await agent.draftVideoScript(scriptInput('新品手表'))
    const c = await agent.draftVideoScript(scriptInput('咖啡机'))
    expect(a).toEqual(b)
    expect(a.draft).not.toEqual(c.draft)
    expect(a.engine).toBe('mock')
    expect(Array.isArray(a.draft.shots)).toBe(true)
  })

  it('脚本草稿的镜头不再指定视角', async () => {
    const { draft } = await new MockAgentAdapter().draftVideoScript(scriptInput('设定图'))
    const shots = draft.shots as Array<Record<string, unknown>>
    expect(shots.length).toBeGreaterThan(0)
    expect(shots.every(shot => !('view' in shot))).toBe(true)
  })

  it('generateProductViews 生成一张确定性的纯色 PNG 设定图，随产品说明与修改意见变化', async () => {
    const agent = new MockAgentAdapter()
    const input = { idempotencyKey: 'k', productDescription: '耳机', timeoutMs: 1_000 }
    const a = await agent.generateProductViews(input)
    const b = await agent.generateProductViews(input)
    expect(a).toEqual(b)
    expect(a.engine).toBe('mock')
    expect(a.image.extension).toBe('png')
    expect(sniffImage(a.image.bytes)?.extension).toBe('png')
    const other = await agent.generateProductViews({ ...input, productDescription: '音箱' })
    expect(other.image.bytes.equals(a.image.bytes)).toBe(false)
    const noted = await agent.generateProductViews({ ...input, note: '更亮' })
    expect(noted.image.bytes.equals(a.image.bytes)).toBe(false)
  })
})
