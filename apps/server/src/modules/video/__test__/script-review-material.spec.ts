/**
 * @file 视频脚本校验材料测试
 * @description 验证交给 bot 的脚本校验材料包含制作要求（含内容风格、画面风格与不烧录字幕时的说明和校验要求）、用户素材、分段（含场景、出场角色与台词）、提示词、发布文案、Hashtag 与创作依据，短剧任务的题材节拍、结尾引导、核心冲突、角色列表与对应的校验要求（自由创作不出现），以及没有文案与创作依据时的说明。
 */
import {
  buildScriptReviewGuidance,
  buildScriptReviewMaterial,
  type ScriptReviewMaterialInput,
} from '../studio/script-review-material'
import { dramaOptions } from './video-drama.fixtures'

const input: ScriptReviewMaterialInput = {
  inputText: '校园悬疑短剧：消失的晚自习',
  hasImage: true,
  imageDescription: '教学楼走廊黄昏',
  durationSec: 90,
  aspectRatio: '9:16',
  outputLanguage: 'zh-CN',
  title: '消失的晚自习',
  script: '0-3s hook',
  shots: [
    {
      startSec: 0,
      endSec: 3.04,
      visual: '空教室俯拍',
      caption: '谁动了座位',
      scene: '教学楼三层教室 · 黄昏',
      characterNames: ['林小满'],
      dialogue: '座位又空了一个……',
    },
    { startSec: 3.04, endSec: 90, visual: '', caption: '关注看下集' },
  ],
  videoPrompt: 'empty classroom at dusk',
  negativePrompt: null,
  publishCopy: '晚自习结束后，教室里少了一个座位。',
  hashtags: ['#短剧', '#校园悬疑'],
  creativeBasis: {
    hookPattern: '悬念提问',
    rationale: '前 3 秒冲突直入，制造悬念',
  },
}

describe('buildScriptReviewMaterial', () => {
  it('包含制作要求、素材与分段 [S1]…（含场景、出场与台词）', () => {
    const material = buildScriptReviewMaterial(input)
    expect(material).toContain('简体中文（zh-CN）')
    expect(material).toContain('时长：90 秒；画幅：9:16')
    expect(material).toContain('校园悬疑短剧：消失的晚自习')
    expect(material).toContain('参考图片描述：教学楼走廊黄昏')
    expect(material).toContain(
      '- [S1] 0–3s 画面：空教室俯拍／场景：教学楼三层教室 · 黄昏／出场：林小满／台词：座位又空了一个……／字幕：谁动了座位',
    )
    expect(material).toContain('- [S2] 3–90s 画面：（空）／字幕：关注看下集')
    expect(material).toContain('empty classroom at dusk')
  })

  it('包含发布文案、Hashtag 与创作依据', () => {
    const material = buildScriptReviewMaterial(input)
    expect(material).toContain('## 发布文案\n晚自习结束后，教室里少了一个座位。')
    expect(material).toContain('## 推荐 Hashtag\n#短剧 #校园悬疑')
    expect(material).toContain('- 开场钩子模式：悬念提问')
    expect(material).toContain('- 创作思路：前 3 秒冲突直入，制造悬念')
    expect(buildScriptReviewGuidance(input)).toContain('评分维度')
    expect(material).not.toContain('## 校验要求')
  })

  it('制作要求中包含画面风格，未指定时标注未指定', () => {
    expect(buildScriptReviewMaterial(input)).toContain('- 画面风格：未指定')
    expect(buildScriptReviewMaterial({ ...input, visualStyle: '电影感' })).toContain(
      '- 画面风格：电影感',
    )
  })

  it('标注剧本来源：用户自备剧本时附上原文并要求核对改动', () => {
    const material = buildScriptReviewMaterial({
      ...input,
      userScript: '林小满：你还在等我？',
    })
    expect(material).toContain('- 剧本来源：用户自备剧本（只做分镜化，不得改动剧情）')
    expect(material).toContain('## 用户剧本原文')
    expect(material).toContain('林小满：你还在等我？')
    expect(buildScriptReviewGuidance({})).toContain('重点核对分镜是否忠实于原文')
    expect(buildScriptReviewMaterial(input)).toContain('- 剧本来源：由 Agent 按创作想法生成')
  })

  it('不烧录字幕时提示 bot 不按字幕扣分、重点检查画面是否自明；开启或未提供时不出现', () => {
    const off = buildScriptReviewMaterial({ ...input, captionsEnabled: false })
    expect(off).toContain('- 字幕：成片不烧录字幕，分段字幕只供审核参考')
    expect(buildScriptReviewGuidance({ captionsEnabled: false })).toContain(
      '不要因字幕可读性、长度或位置扣分，重点检查每个分段的画面是否自明',
    )
    for (const material of [
      buildScriptReviewGuidance(input),
      buildScriptReviewGuidance({ captionsEnabled: true }),
      buildScriptReviewMaterial(input),
      buildScriptReviewMaterial({ ...input, captionsEnabled: true }),
    ]) {
      expect(material).not.toContain('不烧录字幕')
    }
  })

  it('短剧任务附上题材节拍、结尾引导、核心冲突与角色列表，并要求检查节拍、人物一致性与待补充占位', () => {
    const drama = dramaOptions({
      genreId: 'suspense_twist',
      coreConflict: '每晚都会消失一个同学',
    })
    const characters = [
      { name: '林小满', persona: '高二插班生，观察力强', imageUrl: null },
      { name: '陈默', persona: '同桌，知情但沉默', imageUrl: null },
    ]
    const material = buildScriptReviewMaterial({ ...input, drama, characters })
    expect(material).toContain('## 短剧题材\n- 题材：悬疑反转')
    expect(material).toContain(
      '- 剧情节拍：3 秒钩子（异常现象） → 线索铺陈 → 误导方向 → 关键反转 → 真相揭示',
    )
    expect(material).toContain('- 结尾引导：引导评论')
    expect(material).toContain('- 核心冲突：每晚都会消失一个同学')
    expect(material).toContain(
      '- 角色列表：林小满（高二插班生，观察力强）；陈默（同桌，知情但沉默）',
    )
    const guidance = buildScriptReviewGuidance({ drama })
    expect(guidance).toContain('3 秒内的钩子')
    expect(guidance).toContain('人物一致性')
    expect(guidance).toContain('[待补充：')
    expect(guidance).not.toContain('每晚都会消失一个同学')
    expect(buildScriptReviewGuidance(input)).not.toContain('剧情节拍')

    const free = buildScriptReviewMaterial(input)
    expect(free).not.toContain('## 短剧题材')
    expect(free).not.toContain('结尾引导')
  })

  it('没有文案与创作依据时给出说明', () => {
    const material = buildScriptReviewMaterial({
      ...input,
      inputText: null,
      hasImage: false,
      publishCopy: null,
      hashtags: [],
      creativeBasis: null,
    })
    expect(material).toContain('## 发布文案\n（无）')
    expect(material).toContain('## 创作依据\n（无）')
    expect(material).toContain('（没有文案，只提供了参考图片）')
    expect(material).not.toContain('参考图片描述')
  })
})
