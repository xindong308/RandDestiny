/**
 * @file Agent mock 适配器
 * @description 不调用外部服务：按提示词哈希生成确定性的短剧脚本定向修改和完整草稿（含剧情角色、镜头的场景/出场角色/台词、发布文案与 Hashtag）、视频分析（产品、剧本、运镜、分镜，按 JSON Schema 中的 enum 输出所选补充维度，11 个内容标签）与角色设定图占位 PNG。用于本地开发与测试。
 */
import { createHash } from 'crypto'
import { AspectProminence } from '@knowframe/shared'
import { encodeSolidPng } from '@utils/image.util'
import type { EngineInfo, ImageAsset } from '../../integration.types'
import type {
  AgentCapability,
  AgentPort,
  AnalyzeVideoInput,
  DraftVideoScriptInput,
  DraftVideoScriptResult,
  GenerateProductViewsInput,
  GenerateProductViewsResult,
  StructuredOutputResult,
} from '../agent.port'

const digestOf = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 8)

const MOCK_ANALYSIS_TAGS = [
  '日用好物',
  '痛点引入',
  '提问式开场',
  '大字幕',
  '真人演示',
  '产品特写',
  '快节奏剪辑',
  '竖屏',
  '年轻用户',
  '一键操作',
  '行动引导',
]

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** 读取 JSON Schema 中某个属性路径上的 enum 取值 */
function schemaNodeAt(schema: unknown, path: readonly string[]): Record<string, unknown> | null {
  let node: unknown = schema
  for (const key of path) node = isRecord(node) ? node[key] : undefined
  return isRecord(node) ? node : null
}

export function schemaEnumAt(schema: unknown, path: readonly string[]): string[] {
  const values = schemaNodeAt(schema, path)?.enum
  return Array.isArray(values) ? values.filter((v): v is string => typeof v === 'string') : []
}

export class MockAgentAdapter implements AgentPort {
  readonly engine: EngineInfo = { id: 'mock', label: '本地模拟 Agent（确定性输出）' }

  engineOf(_capability: AgentCapability): EngineInfo {
    return this.engine
  }

  async draftVideoScript(input: DraftVideoScriptInput): Promise<DraftVideoScriptResult> {
    const digest = digestOf(input.prompt)
    // 定向任务只模拟被选中的镜头，其他全局字段用 null 指示沿用原稿。
    for (const field of ['captions', 'visuals'] as const) {
      const selected = schemaNodeAt(input.outputSchema, ['properties', field, 'properties'])
      if (!selected) continue
      const script = field === 'captions'
      const changes = Object.fromEntries(
        Object.keys(selected).map(ref => [
          ref,
          script
            ? `模拟字幕 ${ref}（${digest}）`
            : `模拟运镜 ${ref}：从中景慢推至特写（${digest}）`,
        ]),
      )
      return {
        draft: script
          ? { title: null, script: null, publishCopy: null, captions: changes }
          : { videoPrompt: null, negativePrompt: null, visuals: changes },
        engine: this.engine.id,
        durationMs: 0,
      }
    }
    // 分段时长由调用方按设定时长规范化，这里只给出相对顺序
    return {
      draft: {
        title: `模拟脚本 ${digest}`,
        imageDescription: input.image ? `参考图片（${input.image.extension}）` : '',
        script: `0–1 秒：开场钩子\n1–2 秒：核心卖点\n2–3 秒：行动引导（${digest}）`,
        characters: [
          { name: '林小满', persona: '高二插班生，好奇心重，主角' },
          { name: '陈默', persona: '物理老师，沉稳，知情人' },
        ],
        shots: [
          {
            startSec: 0,
            endSec: 1,
            visual: '主体特写，镜头缓慢推进',
            caption: '开场钩子',
            scene: '教室走廊，傍晚',
            characterNames: ['林小满'],
            dialogue: '你有没有觉得，晚自习后这里不太对劲？',
          },
          {
            startSec: 1,
            endSec: 2,
            visual: '展示核心卖点',
            caption: '核心卖点',
            scene: '教室，夜',
            characterNames: ['林小满', '陈默'],
            dialogue: '',
          },
          { startSec: 2, endSec: 3, visual: '品牌收尾画面', caption: '立即了解' },
        ],
        videoPrompt: `Close-up product shot, slow push-in, soft light, mock ${digest}`,
        negativePrompt: 'blurry, watermark',
        publishCopy: `模拟发布文案：开场钩子、核心卖点、行动引导（${digest}）`,
        hashtags: ['#mock', `#mock${digest}`],
        creativeBasis: {
          hookPattern: '痛点提问',
          rationale: `模拟创作依据（${digest}）`,
        },
      },
      engine: this.engine.id,
      durationMs: 0,
    }
  }

  /** 补充维度取自 schema 中 aspect 的 enum（即分析时选择的维度），突出程度按顺序轮换 */
  async analyzeVideo(input: AnalyzeVideoInput): Promise<StructuredOutputResult> {
    const digest = digestOf(input.prompt)
    const aspectPath = ['properties', 'aspects', 'items', 'properties', 'aspect']
    const prominences = [AspectProminence.HIGH, AspectProminence.MEDIUM, AspectProminence.LOW]
    const aspects = schemaEnumAt(input.outputSchema, aspectPath).map((aspect, index) => ({
      aspect,
      prominence: prominences[index % prominences.length],
      summary: `模拟 ${aspect} 维度分析（${digest}）`,
      points: [`${aspect} 要点一`, `${aspect} 要点二`],
    }))
    return {
      output: {
        summary: `模拟分析 ${digest}：共查看 ${input.frames.length} 张关键帧`,
        product: {
          present: true,
          name: '模拟产品',
          category: '日用小家电',
          sellingPoints: ['一键操作', '小巧便携'],
          presentation: '第 3 秒起真人手持演示核心功能',
          scenarios: '居家与办公桌面',
          audience: '短视频平台的年轻用户',
        },
        script: {
          theme: '用一个日常痛点引出产品',
          hook: { description: '开场直接抛出问题', techniques: ['提问式开场', '大字幕'] },
          structure: [
            { startSec: 0, endSec: 3, purpose: '开场钩子', description: '提出痛点' },
            { startSec: 3, endSec: 8, purpose: '卖点', description: '展示核心功能' },
            { startSec: 8, endSec: 10, purpose: '行动引导', description: '引导关注' },
          ],
          copywriting: '短句口播，先问后答（根据字幕推断）',
          callToAction: '关注账号了解更多',
        },
        cameraWork: {
          summary: '以固定机位为主，卖点段落用缓推特写强调产品',
          shooting: '手机竖屏拍摄，固定机位配合手持特写',
          techniques: [
            { name: '固定机位', usage: '开场与结尾的人物镜头，保证口播稳定' },
            { name: '推镜', usage: '卖点段落从中景推到产品特写，引导视线' },
          ],
        },
        aspects,
        storyboard: {
          shots: [
            {
              startSec: 0,
              endSec: 3,
              shotSize: '近景',
              camera: '固定',
              visual: '人物皱眉面对问题',
              caption: '你是不是也遇到过？',
              transition: '硬切',
            },
            {
              startSec: 3,
              endSec: 8,
              shotSize: '特写',
              camera: '推',
              visual: '手持产品演示功能',
              caption: '一键搞定',
              transition: '硬切',
            },
            {
              startSec: 8,
              endSec: 10,
              shotSize: '中景',
              camera: '固定',
              visual: '人物面对镜头微笑',
              caption: '关注我',
              transition: null,
            },
          ],
          style: '竖屏、主体居中、字幕在上方安全区',
          audio: '轻快背景音乐配口播',
          pacing: '平均 2–3 秒一个镜头',
        },
        tags: MOCK_ANALYSIS_TAGS,
        takeaways: ['前 3 秒抛出问题', '字幕放在安全区'],
        risks: [],
      },
      engine: this.engine.id,
      durationMs: 0,
    }
  }

  /** 一张横向的纯色占位 PNG（模拟三视图设定图），颜色由角色说明与修改意见的哈希决定 */
  async generateProductViews(
    input: GenerateProductViewsInput,
  ): Promise<GenerateProductViewsResult> {
    const digest = digestOf(`${input.productDescription}|${input.note ?? ''}`)
    const rgb = [0, 2, 4].map(offset => parseInt(digest.slice(offset, offset + 2), 16)) as [
      number,
      number,
      number,
    ]
    const image: ImageAsset = { bytes: encodeSolidPng(192, 64, rgb), extension: 'png' }
    return { image, engine: this.engine.id, durationMs: 0 }
  }
}
