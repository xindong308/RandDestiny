/**
 * @file 脚本规范化测试
 * @description 验证文本截断、分段时间轴整理（首尾相接、覆盖整条时长、上限与兜底、保留镜头视角、透传短剧的场景/出场角色/台词），脚本角色列表的清洗去重，脚本草稿（含发布文案、Hashtag、创作依据）、脚本修改与发布文案修改的校验，以及修改是否改动了当前脚本的判断。
 */
import {
  VIDEO_MAX_CAPTION,
  VIDEO_MAX_HASHTAGS,
  VIDEO_MAX_PUBLISH_COPY,
  VIDEO_MAX_SHOTS,
  VIDEO_MAX_TITLE,
} from '@knowframe/shared'
import {
  cleanText,
  hasScriptChanges,
  normalizeCharacters,
  normalizeCreativeBasis,
  normalizeHashtags,
  normalizePublishCopyEdits,
  normalizeScriptDraft,
  normalizeScriptEdits,
  normalizeShots,
  ScriptDraftError,
  UNTITLED_VIDEO,
} from '../studio/script-normalize'

describe('cleanText', () => {
  it('统一换行并去掉首尾空白，非字符串返回空字符串', () => {
    expect(cleanText('  a\r\nb\rc  ', 100)).toBe('a\nb\nc')
    expect(cleanText(42, 10)).toBe('')
  })

  it('超长时截断；trimToWord 时在最后一个空白处截断', () => {
    expect(cleanText('abcdef', 3)).toBe('abc')
    expect(cleanText('hello brave world', 13, { trimToWord: true })).toBe('hello brave')
    expect(cleanText('hello world', 5, { trimToWord: true })).toBe('hello')
    expect(cleanText('abcdefgh', 4, { trimToWord: true })).toBe('abcd')
  })
})

describe('normalizeShots', () => {
  it('整理为从 0 开始、首尾相接并以设定时长结束的时间轴', () => {
    const shots = normalizeShots(
      [
        { startSec: 4, endSec: 9, visual: 'B', caption: 'b' },
        { startSec: 0.5, endSec: 4.04, visual: 'A', caption: 'a' },
        { startSec: 9, endSec: 12, visual: 'C', caption: 'c' },
      ],
      10,
    )
    expect(shots).toEqual([
      { startSec: 0, endSec: 4, visual: 'A', caption: 'a' },
      { startSec: 4, endSec: 9, visual: 'B', caption: 'b' },
      { startSec: 9, endSec: 10, visual: 'C', caption: 'c' },
    ])
  })

  it('丢弃非法分段（非对象、时间非数字、空内容、零时长），并限制段数', () => {
    const many = Array.from({ length: VIDEO_MAX_SHOTS + 5 }, (_, i) => ({
      startSec: i,
      endSec: i + 1,
      visual: `v${i}`,
      caption: '',
    }))
    const shots = normalizeShots(
      ['x', { startSec: 'a', endSec: 1, visual: 'v', caption: '' }, ...many],
      60,
    )
    expect(shots).toHaveLength(VIDEO_MAX_SHOTS)
    expect(shots.at(-1)?.endSec).toBe(60)
    expect(normalizeShots([{ startSec: 1, endSec: 1, visual: 'v', caption: 'c' }], 5)).toEqual([
      { startSec: 0, endSec: 5, visual: '', caption: '' },
    ])
  })

  it('没有可用分段时用兜底字幕生成一整段', () => {
    expect(normalizeShots(undefined, 8, '标题')).toEqual([
      { startSec: 0, endSec: 8, visual: '', caption: '标题' },
    ])
  })

  it('字幕超长时截断到上限', () => {
    const [shot] = normalizeShots(
      [{ startSec: 0, endSec: 3, visual: 'v', caption: 'x'.repeat(200) }],
      3,
    )
    expect(shot?.caption).toHaveLength(VIDEO_MAX_CAPTION)
  })

  it('透传短剧的场景、出场角色与台词：清洗截断、去重去空，全部为空时不写字段', () => {
    const [shot] = normalizeShots(
      [
        {
          startSec: 0,
          endSec: 3,
          visual: 'v',
          caption: 'c',
          scene: ' 教室走廊，傍晚 ',
          characterNames: ['林小满', 3, '', ' 林小满 ', 'x'.repeat(50), '陈默', '路人', '多余'],
          dialogue: ' 你有没有觉得不对劲？ ',
        },
        { startSec: 3, endSec: 5, visual: '空镜', caption: '' },
      ],
      5,
    )
    expect(shot).toMatchObject({
      scene: '教室走廊，傍晚',
      dialogue: '你有没有觉得不对劲？',
    })
    // 非字符串与空名丢弃、重复名按首次出现去重、超长截断到 40 字
    expect(shot?.characterNames).toEqual(['林小满', 'x'.repeat(40), '陈默', '路人', '多余'])
    expect(shot?.scene).toBeDefined()
    expect(shot?.dialogue).toBeDefined()
    const [empty] = normalizeShots(
      [{ startSec: 0, endSec: 2, visual: '空镜', caption: '', scene: ' ', characterNames: [] }],
      2,
    )
    expect(empty?.scene).toBeUndefined()
    expect(empty?.characterNames).toBeUndefined()
    expect(empty?.dialogue).toBeUndefined()
  })
})

describe('normalizeScriptDraft', () => {
  const draft = {
    title: '  新品  ',
    imageDescription: 7,
    script: '脚本',
    shots: [{ startSec: 0, endSec: 2, visual: 'v', caption: 'c' }],
    videoPrompt: 'prompt',
  }

  it('规整字段，缺失或类型错误的可选字段视为空', () => {
    expect(normalizeScriptDraft(draft, 6)).toEqual({
      title: '新品',
      imageDescription: '',
      script: '脚本',
      shots: [{ startSec: 0, endSec: 6, visual: 'v', caption: 'c' }],
      videoPrompt: 'prompt',
      negativePrompt: '',
      characters: [],
      publishCopy: null,
      hashtags: [],
      creativeBasis: null,
    })
  })

  it('规整角色列表：名称去空去重、人设截断、上限 6 个，非法项丢弃', () => {
    const result = normalizeScriptDraft(
      {
        ...draft,
        characters: [
          { name: ' 林小满 ', persona: ' 高二插班生 ' },
          { name: '林小满', persona: '重复' },
          { name: '', persona: '无名' },
          7,
          { name: 'x'.repeat(60), persona: 'p'.repeat(1000) },
          { name: '陈默' },
          { name: '路人甲' },
          { name: '路人乙' },
          { name: '路人丙' },
          { name: '路人丁' },
          { name: '路人戊' },
        ],
      },
      6,
    )
    expect(result.characters).toEqual([
      { name: '林小满', persona: '高二插班生', imageUrl: null },
      { name: 'x'.repeat(40), persona: 'p'.repeat(600), imageUrl: null },
      { name: '陈默', persona: '', imageUrl: null },
      { name: '路人甲', persona: '', imageUrl: null },
      { name: '路人乙', persona: '', imageUrl: null },
      { name: '路人丙', persona: '', imageUrl: null },
    ])
    expect(normalizeCharacters('nope')).toEqual([])
  })

  it('规整发布文案、Hashtag 与创作依据，创作依据只保留钩子模式与创作思路', () => {
    const result = normalizeScriptDraft(
      {
        ...draft,
        publishCopy: `  ${'c'.repeat(VIDEO_MAX_PUBLISH_COPY + 10)}  `,
        hashtags: ['earbuds', '#Earbuds', 'bad tag', 3, '＃降噪'],
        creativeBasis: {
          hookPattern: ' 痛点提问 ',
          rationale: '借鉴规律',
          refs: ['t1', '[K1]', 'K9', 'X1'],
        },
      },
      6,
    )
    expect(result.publishCopy).toHaveLength(VIDEO_MAX_PUBLISH_COPY)
    expect(result.hashtags).toEqual(['#earbuds', '#降噪'])
    expect(result.creativeBasis).toEqual({
      hookPattern: '痛点提问',
      rationale: '借鉴规律',
    })
  })

  it('标题为空时使用默认标题，标题超长时截断', () => {
    expect(normalizeScriptDraft({ ...draft, title: '' }, 6).title).toBe(UNTITLED_VIDEO)
    expect(normalizeScriptDraft({ ...draft, title: 'y'.repeat(100) }, 6).title).toHaveLength(
      VIDEO_MAX_TITLE,
    )
  })

  it('缺少脚本或视频提示词、或不是对象时抛出 ScriptDraftError', () => {
    expect(() => normalizeScriptDraft({ ...draft, script: ' ' }, 6)).toThrow(ScriptDraftError)
    expect(() => normalizeScriptDraft({ ...draft, videoPrompt: undefined }, 6)).toThrow(
      'videoPrompt',
    )
    expect(() => normalizeScriptDraft('oops', 6)).toThrow(ScriptDraftError)
  })
})

describe('normalizeHashtags', () => {
  it('不是数组时返回空数组，超过上限时截断', () => {
    expect(normalizeHashtags('nope')).toEqual([])
    const many = Array.from({ length: VIDEO_MAX_HASHTAGS + 5 }, (_, i) => `tag${i}`)
    expect(normalizeHashtags(many)).toHaveLength(VIDEO_MAX_HASHTAGS)
  })
})

describe('normalizeCreativeBasis', () => {
  it('不是对象或钩子模式与创作思路都为空时返回 null；多余的编号字段被忽略', () => {
    expect(normalizeCreativeBasis('x')).toBeNull()
    expect(normalizeCreativeBasis({ hookPattern: ' ', rationale: '', refs: ['bad'] })).toBeNull()
    expect(
      normalizeCreativeBasis({ hookPattern: '', rationale: '借鉴规律', refs: ['P1', 'P1', 'K12'] }),
    ).toEqual({ hookPattern: '', rationale: '借鉴规律' })
  })
})

describe('normalizePublishCopyEdits', () => {
  it('只返回提交了的字段，清空的发布文案存为 null', () => {
    expect(normalizePublishCopyEdits({ publishCopy: '  新文案 ' })).toEqual({
      publishCopy: '新文案',
    })
    expect(normalizePublishCopyEdits({ publishCopy: '' })).toEqual({ publishCopy: null })
    expect(normalizePublishCopyEdits({ hashtags: ['#a'] })).toEqual({ hashtags: ['#a'] })
  })
})

describe('normalizeScriptEdits', () => {
  it('只返回提交了的字段，分段按时长整理并以新标题兜底', () => {
    expect(normalizeScriptEdits({ title: '新标题', shots: [] }, 5)).toEqual({
      title: '新标题',
      shots: [{ startSec: 0, endSec: 5, visual: '', caption: '新标题' }],
    })
    expect(normalizeScriptEdits({}, 5)).toEqual({})
    expect(normalizeScriptEdits({ negativePrompt: '' }, 5)).toEqual({ negativePrompt: '' })
  })

  it('必填字段被清空时抛出 ScriptDraftError', () => {
    expect(() => normalizeScriptEdits({ script: '   ' }, 5)).toThrow('脚本不能为空')
    expect(() => normalizeScriptEdits({ videoPrompt: '' }, 5)).toThrow('视频提示词不能为空')
  })
})

describe('hasScriptChanges', () => {
  const current = {
    title: '标题',
    script: '脚本',
    shots: [{ startSec: 0, endSec: 5, visual: 'v', caption: 'c' }],
    videoPrompt: 'prompt',
    negativePrompt: null,
  }

  it('没有提交字段或提交的值与当前一致时视为未改动；负面提示词为空与空字符串等价', () => {
    expect(hasScriptChanges({}, current)).toBe(false)
    expect(
      hasScriptChanges(
        { title: '标题', script: '脚本', shots: [...current.shots], negativePrompt: '' },
        current,
      ),
    ).toBe(false)
  })

  it('标题、脚本、分段或提示词任一改动时视为改动', () => {
    expect(hasScriptChanges({ title: '新标题' }, current)).toBe(true)
    expect(hasScriptChanges({ videoPrompt: 'new' }, current)).toBe(true)
    expect(hasScriptChanges({ negativePrompt: 'blurry' }, current)).toBe(true)
    expect(
      hasScriptChanges(
        { shots: [{ startSec: 0, endSec: 5, visual: 'v2', caption: 'c' }] },
        current,
      ),
    ).toBe(true)
  })
})

describe('normalizeShots 的视角字段', () => {
  it('草稿中的视角字段被忽略，规整结果不含 view', () => {
    const shots = normalizeShots(
      [
        { startSec: 0, endSec: 2, visual: 'A', caption: 'a', view: 'side' },
        { startSec: 2, endSec: 4, visual: 'B', caption: 'b' },
      ],
      6,
    )
    expect(shots).toEqual([
      { startSec: 0, endSec: 2, visual: 'A', caption: 'a' },
      { startSec: 2, endSec: 6, visual: 'B', caption: 'b' },
    ])
  })

  it('脚本草稿中的镜头视角不随规整结果保留', () => {
    const draft = normalizeScriptDraft(
      {
        title: '新品',
        script: '脚本',
        shots: [{ startSec: 0, endSec: 2, visual: 'v', caption: 'c', view: 'back' }],
        videoPrompt: 'prompt',
      },
      6,
    )
    expect(draft.shots).toEqual([{ startSec: 0, endSec: 6, visual: 'v', caption: 'c' }])
  })
})
