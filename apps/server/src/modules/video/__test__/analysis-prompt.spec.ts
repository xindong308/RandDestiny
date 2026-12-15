/**
 * @file 视频分析提示词与校验材料测试
 * @description 验证分析提示词（视频信息、关注点、镜头划分与各关键帧所在镜头、剧本/运镜/产品三个主维度与所选补充维度、标签要求、不编造与声音推断要求）、按补充维度生成的输出 JSON Schema，以及 bot 校验材料（主维度顺序、补充维度按突出程度排列、早期结果没有运镜、分镜表格、时间码格式与标签取舍），以及上传文件名还原与默认标题。
 */
import { VideoAnalysisAspect, VideoAnalysisResultSchema } from '@knowframe/shared'
import { buildAnalysisReviewMaterial } from '../analysis/analysis-material'
import { analysisJsonSchema, buildAnalysisPrompt } from '../analysis/analysis-prompt'
import { decodeUploadFileName, resolveAnalysisTitle } from '../analysis/analysis-upload'
import { analysisResultSample } from './video-analysis.fixtures'

const result = analysisResultSample()

const baseInput = {
  title: '竞品 A',
  sourceUrl: 'https://example.com/v',
  note: '重点看开头',
  probe: { durationSec: 10, width: 720, height: 1280 },
  shots: [
    { startSec: 0, endSec: 3 },
    { startSec: 3, endSec: 10 },
  ],
  frames: [
    { timeSec: 1.25, shot: 0, role: 'middle' as const },
    { timeSec: 3.2, shot: 1, role: 'start' as const },
    { timeSec: 9.6, shot: 1, role: 'end' as const },
  ],
  aspects: [VideoAnalysisAspect.PACING, VideoAnalysisAspect.VIRALITY],
}

describe('buildAnalysisPrompt', () => {
  it('包含视频信息、关注点、镜头划分、各关键帧所在镜头与三个主维度的要求', () => {
    const prompt = buildAnalysisPrompt(baseInput)
    expect(prompt).toContain('标题：竞品 A')
    expect(prompt).toContain('时长：10 秒')
    expect(prompt).toContain('分辨率：720×1280')
    expect(prompt).toContain('<关注点>\n重点看开头\n</关注点>')
    expect(prompt).toContain('划分为 2 个镜头')
    expect(prompt).toContain('镜头 2：0:03.0–0:10.0')
    expect(prompt).toContain('第 1 张：0:01.3（镜头 1中段）')
    expect(prompt).toContain('第 2 张：0:03.2（镜头 2开头）')
    expect(prompt).toContain('对比同一镜头首尾两帧')
    expect(prompt).toContain('必须在 0 到 10 秒之内')
    expect(prompt).toContain('听不到声音')
    expect(prompt).toContain('不要编造')
    expect(prompt).toContain('script（剧本维度）')
    expect(prompt).toContain('cameraWork（运镜维度）')
    expect(prompt).toContain('product（产品维度）')
    expect(prompt).toContain('storyboard（分镜明细）')
    expect(prompt).toContain('tags：10–20 个简体中文短标签')
  })

  it('只列出所选补充维度并要求标注突出程度；不选时输出空数组', () => {
    const prompt = buildAnalysisPrompt(baseInput)
    expect(prompt).toContain('  - pacing（节奏剪辑）')
    expect(prompt).toContain('  - virality（爆款因素）')
    expect(prompt).not.toContain('audiovisual（视听包装）')
    expect(prompt).toContain('prominence')
    expect(buildAnalysisPrompt({ ...baseInput, aspects: [] })).toContain(
      '本次不分析补充维度，输出空数组',
    )
  })

  it('时长未知、没有镜头划分且没有关注点时如实说明', () => {
    const prompt = buildAnalysisPrompt({
      ...baseInput,
      sourceUrl: null,
      note: null,
      probe: { durationSec: null, width: null, height: null },
      shots: [],
      frames: [{ timeSec: 0, shot: null, role: 'middle' }],
    })
    expect(prompt).toContain('时长：未知')
    expect(prompt).toContain('第 1 张：0:00.0\n')
    expect(prompt).not.toContain('镜头切换检测')
    expect(prompt).not.toContain('<关注点>\n')
  })
})

describe('analysisJsonSchema', () => {
  type JsonSchema = {
    required: string[]
    properties: {
      tags: { minItems: number; maxItems: number }
      aspects: { maxItems: number; items: { properties: { aspect: { enum: string[] } } } }
    }
  }

  it('由共享 schema 生成，运镜必填，补充维度只允许所选维度', () => {
    const schema = analysisJsonSchema([VideoAnalysisAspect.PACING]) as unknown as JsonSchema
    expect(schema.required).toEqual(
      expect.arrayContaining(['summary', 'product', 'script', 'cameraWork', 'storyboard', 'tags']),
    )
    expect(schema.properties.tags).toMatchObject({ minItems: 10, maxItems: 20 })
    expect(schema.properties.aspects.maxItems).toBe(1)
    expect(schema.properties.aspects.items.properties.aspect.enum).toEqual(['pacing'])
  })

  it('不选补充维度时 aspects 最多 0 条', () => {
    const schema = analysisJsonSchema([]) as unknown as JsonSchema
    expect(schema.properties.aspects.maxItems).toBe(0)
  })
})

describe('分析校验材料', () => {
  const document = {
    title: '竞品 A',
    sourceUrl: null,
    note: '重点看开头',
    durationSec: 10,
    width: 720,
    height: 1280,
    result,
  }

  it('校验材料按剧本、运镜、产品、分镜排列，段落与镜头带 [T] 时间码，附标签，并说明关键帧时间点与声音为推断', () => {
    const material = buildAnalysisReviewMaterial({ ...document, frameTimes: [1.25, 3.75] })
    const order = ['### 剧本', '### 运镜', '### 产品', '### 分镜', '### 可复刻要点'].map(heading =>
      material.indexOf(heading),
    )
    expect(order.every(index => index > 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
    expect(material).toContain('### 产品\n- 产品：某品牌风扇；品类：小家电\n- 卖点：\n  1. 静音')
    expect(material).toContain('### 运镜\n- 整体：固定机位开场，卖点段推镜到特写')
    expect(material).toContain('  - 推镜：0:03 起推到风扇特写')
    expect(material).toContain('  - [T0:00–0:03] 钩子：提出痛点')
    expect(material).toContain('| [T0:00–0:03] | 近景 | 固定 | 人物流汗 | 热到不想上班？ | 硬切 |')
    expect(material).toContain('### 内容标签\n痛点引入、提问式开场')
    expect(material).toContain('- 行动引导：点击购物车')
    expect(material).toContain('2 张关键帧（时间点：0:01.3、0:03.8）')
    expect(material).toContain('声音部分为推断')
    expect(material).toContain('用户关注点：重点看开头')
  })

  it('补充维度按突出程度从高到低排列并标注，放在分镜之后', () => {
    const material = buildAnalysisReviewMaterial({ ...document, frameTimes: [1.25] })
    const virality = material.indexOf('### 爆款因素（突出）')
    const audiovisual = material.indexOf('### 视听包装（一般）')
    expect(virality).toBeGreaterThan(material.indexOf('### 分镜'))
    expect(audiovisual).toBeGreaterThan(virality)
    expect(material).toContain(
      '### 爆款因素（突出）\n痛点共鸣强，评论区讨论多\n1. 开头提问引发评论',
    )
  })

  it('早期结果没有运镜维度时注明', () => {
    const legacy = VideoAnalysisResultSchema.parse({
      ...result,
      cameraWork: undefined,
      aspects: undefined,
    })
    const material = buildAnalysisReviewMaterial({ ...document, result: legacy, frameTimes: [1] })
    expect(material).toContain('### 运镜\n- 无（早期分析没有运镜维度，逐镜头运镜见分镜）')
  })

  it('未出现产品时说明没有产品，表格单元格中的竖线与换行被转义', () => {
    const shot = { ...result.storyboard.shots[0]!, visual: '左|右\n两栏' }
    const material = buildAnalysisReviewMaterial({
      ...document,
      frameTimes: [0.6],
      result: {
        ...result,
        product: {
          ...result.product,
          present: false,
          name: null,
          category: null,
          sellingPoints: [],
        },
        storyboard: { ...result.storyboard, shots: [shot] },
      },
    })
    expect(material).toContain('### 产品\n- 视频中没有出现明确的产品\n- 呈现方式：')
    expect(material).toContain('| 左\\|右 两栏 |')
  })

  it('段落与镜头有小数秒时时间码精确到 0.1 秒', () => {
    const segment = { ...result.script.structure[0]!, endSec: 1.3 }
    const material = buildAnalysisReviewMaterial({
      ...document,
      frameTimes: [0.6],
      result: { ...result, script: { ...result.script, structure: [segment] } },
    })
    expect(material).toContain('  - [T0:00.0–0:01.3] 钩子：提出痛点')
  })
})

describe('上传工具', () => {
  it('把 multer 按 latin1 解出的中文文件名还原为 UTF-8，无法还原时保留原值', () => {
    const latin1 = Buffer.from('竞品视频.mp4', 'utf8').toString('latin1')
    expect(decodeUploadFileName(latin1)).toBe('竞品视频.mp4')
    expect(decodeUploadFileName('clip.mp4')).toBe('clip.mp4')
    expect(decodeUploadFileName('caf\u00e9.mp4')).toBe('caf\u00e9.mp4')
    expect(decodeUploadFileName(undefined)).toBeUndefined()
  })

  it('标题优先用填写值，其次去掉扩展名的文件名，最后用日期', () => {
    const now = new Date('2026-03-04T10:00:00Z')
    expect(resolveAnalysisTitle(' 我的\n标题 ', 'a.mp4', now)).toBe('我的 标题')
    expect(resolveAnalysisTitle(undefined, 'demo clip.mov', now)).toBe('demo clip')
    expect(resolveAnalysisTitle(undefined, undefined, now)).toBe('参考视频 2026-03-04')
    expect(resolveAnalysisTitle(undefined, '.mp4', now)).toBe('参考视频 2026-03-04')
    expect(resolveAnalysisTitle('x'.repeat(200), undefined, now)).toHaveLength(120)
  })
})
