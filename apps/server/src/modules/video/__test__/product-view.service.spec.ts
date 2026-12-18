/**
 * @file 角色设定图服务测试
 * @description 验证设定图的生成与重新生成（只为缺图或指定角色登记待生成记录、提交版本号与图像模型标识、确定性 jobId、不自动重试、执行中返回 409、投递失败标记失败、没有角色时报错、全部角色已有图时拒绝、选用记录未生成成功时仍算缺图）、人工上传的角色校验与存储、切换历史版本、确认与确认后改动自动退回未确认、并发修改冲突、重写脚本后旧角色的收敛，以及供渲染读取已确认的角色设定图；使用内存仓储、假队列与 mock 存储。
 */
import { Logger } from '@nestjs/common'
import {
  ErrorCode,
  ProductViewSource,
  ProductViewStatus,
  VIDEO_MAX_IMAGE_BYTES,
} from '@knowframe/shared'
import { JobName } from '@enums/queue.enum'
import { MockStorageAdapter } from '@integrations/storage/adapters/mock.adapter'
import { sha256 } from '@utils/hash.util'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { INTERRUPTED_MESSAGE } from '../views/product-view.mapper'
import { ProductViewService } from '../views/product-view.service'
import { FakeQueue, InMemoryRepository, PNG_BYTES } from './video-studio.fakes'

const CHARACTER = '林小满'

const generationDefaults: Partial<VideoGenerationEntity> = {
  inputText: '校园悬疑短剧',
  title: '消失的晚自习',
  imageDescription: null,
  imageKey: null,
  characters: [{ name: CHARACTER, persona: '高二插班生', imageUrl: null }],
  productViewIds: {},
  productViewsConfirmedIds: null,
  productViewsConfirmedAt: null,
  productViewRound: 0,
}

const IMAGE = { buffer: PNG_BYTES, size: PNG_BYTES.length }

describe('ProductViewService', () => {
  let generations: InMemoryRepository<VideoGenerationEntity>
  let views: InMemoryRepository<VideoProductViewEntity>
  let queue: FakeQueue
  let storage: MockStorageAdapter
  let service: ProductViewService

  const seedGeneration = (overrides: Partial<VideoGenerationEntity> = {}): VideoGenerationEntity =>
    generations.seed({ ...generationDefaults, ...overrides })

  /** 登记一张已生成成功并写入存储的设定图 */
  const seedSucceeded = async (
    generationId: string,
    characterName: string = CHARACTER,
    view = 'sheet',
    bytes: Buffer = PNG_BYTES,
  ): Promise<VideoProductViewEntity> => {
    const row = views.seed({
      generationId,
      characterName,
      view,
      source: ProductViewSource.GENERATED,
      round: 1,
      status: ProductViewStatus.SUCCEEDED,
      contentType: 'image/png',
      sha256: sha256(bytes),
      note: null,
      engine: 'mock',
      error: null,
    })
    row.storageKey = `video-studio/generations/${generationId}/characters/${row.id}.png`
    await storage.put({ key: row.storageKey, body: bytes, contentType: 'image/png' })
    return row
  }

  /** 已选用设定图（未确认）的生成任务 */
  const seedSelected = async (
    overrides: Partial<VideoGenerationEntity> = {},
  ): Promise<{ generation: VideoGenerationEntity; viewId: string }> => {
    const generation = seedGeneration({ productViewRound: 1, ...overrides })
    const viewId = (await seedSucceeded(generation.id)).id
    generation.productViewIds = { [CHARACTER]: viewId }
    return { generation, viewId }
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation()
    jest.spyOn(Logger.prototype, 'warn').mockImplementation()
    generations = new InMemoryRepository<VideoGenerationEntity>()
    views = new InMemoryRepository<VideoProductViewEntity>()
    queue = new FakeQueue()
    storage = new MockStorageAdapter()
    service = new ProductViewService(
      generations as never,
      views as never,
      queue as never,
      storage,
      {
        productViewModel: async () => ({
          apiFormat: 'openai-images',
          endpoint: 'https://api.openai.com/v1',
          endpointMode: 'base',
          apiKey: 'sk-test',
          id: 'gpt-image-1',
          label: 'GPT Image',
          model: 'gpt-image-1',
          editModel: null,
          supportsReferenceImages: true,
          supportsEdit: true,
        }),
      } as never,
    )
  })

  afterEach(() => jest.restoreAllMocks())

  describe('generate', () => {
    it('为每个角色登记一条待生成记录、版本号加 1，按确定性 jobId 投递且不自动重试', async () => {
      const generation = seedGeneration({
        characters: [
          { name: CHARACTER, persona: '', imageUrl: null },
          { name: '陈默', persona: '', imageUrl: null },
        ],
      })
      const set = await service.generate(generation.id, {})

      expect(generations.rows.get(generation.id)?.productViewRound).toBe(1)
      expect(set.running).toBe(true)
      expect(set.characters.map(character => character.characterName)).toEqual([CHARACTER, '陈默'])
      expect(set.characters[0]?.history).toHaveLength(1)
      expect(set.characters[0]?.history[0]?.status).toBe(ProductViewStatus.PENDING)
      expect(set.characters[0]?.current).toBeNull()
      expect([...views.rows.values()]).toEqual([
        expect.objectContaining({ view: 'sheet', characterName: CHARACTER, round: 1, note: null }),
        expect.objectContaining({ view: 'sheet', characterName: '陈默', round: 1, note: null }),
      ])
      expect(queue.add).toHaveBeenCalledTimes(1)
      expect(queue.add).toHaveBeenCalledWith(
        JobName.PRODUCT_VIEWS_GENERATE,
        { generationId: generation.id, round: 1, modelId: 'gpt-image-1' },
        expect.objectContaining({ jobId: `${generation.id}-views-1`, attempts: 1 }),
      )
    })

    it('脚本还没有产出角色时报错', async () => {
      const generation = seedGeneration({ characters: [] })
      await expect(service.generate(generation.id, {})).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
        message: expect.stringContaining('没有产出角色'),
      })
      expect(queue.add).not.toHaveBeenCalled()
    })

    it('指定角色并附带修改意见重新生成，生成完成前保留当前选用', async () => {
      const { generation, viewId } = await seedSelected()
      await service.generate(generation.id, { note: '发型更利落', characterNames: [CHARACTER] })

      const pending = [...views.rows.values()].filter(
        row => row.status === ProductViewStatus.PENDING,
      )
      expect(pending).toEqual([
        expect.objectContaining({
          view: 'sheet',
          characterName: CHARACTER,
          note: '发型更利落',
          round: 2,
        }),
      ])
      expect(generations.rows.get(generation.id)?.productViewIds).toEqual({ [CHARACTER]: viewId })
      expect(queue.jobs[0]?.opts.jobId).toBe(`${generation.id}-views-2`)
    })

    it('生成执行中再次生成、上传、切换或确认都返回 409 INVALID_STATE', async () => {
      const generation = seedGeneration()
      await service.generate(generation.id, {})
      const conflict = { errorCode: ErrorCode.INVALID_STATE, status: 409 }

      await expect(service.generate(generation.id, {})).rejects.toMatchObject(conflict)
      await expect(service.upload(generation.id, IMAGE, CHARACTER)).rejects.toMatchObject(conflict)
      await expect(service.upload(generation.id, IMAGE, CHARACTER)).rejects.toThrow(
        '本轮设定图正在生成，请稍后再上传',
      )
      await expect(service.select(generation.id, 'x')).rejects.toMatchObject(conflict)
      await expect(service.confirm(generation.id)).rejects.toMatchObject(conflict)
      expect(queue.add).toHaveBeenCalledTimes(1)
    })

    it('队列中已没有任务时未完成的设定图显示为中断，并允许重新生成', async () => {
      const generation = seedGeneration()
      await service.generate(generation.id, {})
      queue.states.clear()

      const set = await service.getSet(generation.id)
      expect(set.running).toBe(false)
      expect(set.characters[0]?.history[0]).toMatchObject({
        status: ProductViewStatus.FAILED,
        error: INTERRUPTED_MESSAGE,
      })

      await service.generate(generation.id, {})
      expect(queue.jobs.map(job => job.opts.jobId)).toEqual([
        `${generation.id}-views-1`,
        `${generation.id}-views-2`,
      ])
    })

    it('投递失败时把本轮登记的设定图标记为失败并抛出错误', async () => {
      const generation = seedGeneration()
      queue.add.mockRejectedValueOnce(new Error('redis down'))

      await expect(service.generate(generation.id, {})).rejects.toThrow('redis down')
      const rows = [...views.rows.values()]
      expect(rows).toHaveLength(1)
      expect(rows[0]).toMatchObject({
        status: ProductViewStatus.FAILED,
        error: '下发任务失败：redis down',
      })
    })

    it('读取后版本号被并发修改时返回 INVALID_STATE 且不登记、不投递', async () => {
      const generation = seedGeneration()
      jest.spyOn(generations, 'update').mockResolvedValueOnce({ affected: 0 })
      await expect(service.generate(generation.id, {})).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
      })
      expect(views.rows.size).toBe(0)
      expect(queue.add).not.toHaveBeenCalled()
    })

    it('不存在的生成任务返回 NOT_FOUND', async () => {
      await expect(service.generate('missing', {})).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
    })
  })

  describe('getSet', () => {
    it('只按当前脚本的角色分组，迁移前没有角色名的旧记录与旧视角键不再展示', async () => {
      const generation = seedGeneration({ productViewRound: 1 })
      // 迁移前的旧行：没有角色名、view 仍是 sheet；productViewIds 里是旧版视角键
      const legacy = await seedSucceeded(generation.id, '')
      const view = await seedSucceeded(generation.id)
      generation.productViewIds = { front: legacy.id } as never

      const set = await service.getSet(generation.id)
      expect(set.characters.map(character => character.characterName)).toEqual([CHARACTER])
      expect(set.characters[0]?.history.map(item => item.id)).toEqual([view.id])
      expect(set.characters[0]?.current).toBeNull()
      expect(set.confirmed).toBe(false)
    })
  })

  describe('generate 只处理缺图或指定角色', () => {
    it('已有设定图的角色不再生成，只为缺图角色登记记录', async () => {
      const generation = seedGeneration({
        characters: [
          { name: CHARACTER, persona: '', imageUrl: null },
          { name: '陈默', persona: '', imageUrl: null },
        ],
      })
      const uploaded = await seedSucceeded(generation.id, CHARACTER)
      generation.productViewIds = { [CHARACTER]: uploaded.id }

      const set = await service.generate(generation.id, {})

      const generated = [...views.rows.values()].filter(
        row => row.status === ProductViewStatus.PENDING,
      )
      expect(generated).toEqual([expect.objectContaining({ characterName: '陈默', round: 1 })])
      expect(set.characters[0]?.current?.id).toBe(uploaded.id)
      expect(queue.add).toHaveBeenCalledTimes(1)
    })

    it('指定角色时只重画这些角色', async () => {
      const generation = seedGeneration({
        characters: [
          { name: CHARACTER, persona: '', imageUrl: null },
          { name: '陈默', persona: '', imageUrl: null },
        ],
      })

      await service.generate(generation.id, { characterNames: ['陈默'] })

      expect([...views.rows.values()]).toEqual([
        expect.objectContaining({ characterName: '陈默', status: ProductViewStatus.PENDING }),
      ])
      expect(queue.add).toHaveBeenCalledTimes(1)
    })

    it('全部角色都已有设定图时返回 VALIDATION_FAILED 且不投递', async () => {
      const { generation } = await seedSelected()
      await expect(service.generate(generation.id, {})).rejects.toMatchObject({
        errorCode: ErrorCode.VALIDATION_FAILED,
        status: 400,
      })
      expect(queue.add).not.toHaveBeenCalled()
    })

    it('指定的角色不在当前脚本中时返回 VALIDATION_FAILED', async () => {
      const generation = seedGeneration()
      await expect(
        service.generate(generation.id, { characterNames: ['路人甲'] }),
      ).rejects.toMatchObject({ errorCode: ErrorCode.VALIDATION_FAILED, status: 400 })
      expect(queue.add).not.toHaveBeenCalled()
    })

    it('选用记录存在但没有生成成功时仍视为缺图，可以重新生成', async () => {
      const generation = seedGeneration({ productViewRound: 1 })
      const broken = views.seed({
        generationId: generation.id,
        characterName: CHARACTER,
        view: 'sheet',
        status: ProductViewStatus.FAILED,
        storageKey: null,
      })
      generation.productViewIds = { [CHARACTER]: broken.id }

      await service.generate(generation.id, {})

      expect(
        [...views.rows.values()].filter(row => row.status === ProductViewStatus.PENDING),
      ).toEqual([expect.objectContaining({ characterName: CHARACTER, round: 2 })])
      expect(queue.add).toHaveBeenCalledTimes(1)
    })

    it('投递的任务数据带提交时定格的图像模型标识', async () => {
      const generation = seedGeneration()
      await service.generate(generation.id, {})

      expect(queue.jobs[0]?.data).toEqual({
        generationId: generation.id,
        round: 1,
        modelId: 'gpt-image-1',
      })
    })
  })

  describe('upload', () => {
    it('缺少图片、缺少角色名、角色不存在、超过上限或格式不支持时返回 VALIDATION_FAILED', async () => {
      const generation = seedGeneration()
      const failed = { errorCode: ErrorCode.VALIDATION_FAILED, status: 400 }
      await expect(service.upload(generation.id, undefined, CHARACTER)).rejects.toMatchObject(
        failed,
      )
      await expect(service.upload(generation.id, IMAGE, '')).rejects.toMatchObject(failed)
      await expect(service.upload(generation.id, IMAGE, '路人甲')).rejects.toMatchObject(failed)
      await expect(
        service.upload(generation.id, { buffer: Buffer.alloc(0), size: 0 }, CHARACTER),
      ).rejects.toMatchObject(failed)
      await expect(
        service.upload(
          generation.id,
          { buffer: PNG_BYTES, size: VIDEO_MAX_IMAGE_BYTES + 1 },
          CHARACTER,
        ),
      ).rejects.toMatchObject(failed)
      await expect(
        service.upload(generation.id, { buffer: Buffer.from('not an image'), size: 12 }, CHARACTER),
      ).rejects.toMatchObject(failed)
      expect(views.rows.size).toBe(0)
      expect(generations.rows.get(generation.id)?.productViewRound).toBe(0)
    })

    it('存储到生成任务的设定图目录并立即选用，版本号加 1', async () => {
      const generation = seedGeneration()
      const set = await service.upload(generation.id, IMAGE, CHARACTER)

      const uploaded = set.characters[0]?.current
      expect(uploaded).toMatchObject({
        characterName: CHARACTER,
        source: ProductViewSource.UPLOADED,
        status: ProductViewStatus.SUCCEEDED,
        imageUrl: expect.stringContaining(`/product-views/items/${uploaded?.id}/image`),
      })
      const key = `video-studio/generations/${generation.id}/characters/${uploaded?.id}.png`
      expect(await storage.get(key)).toEqual(PNG_BYTES)
      expect(views.rows.get(uploaded?.id ?? '')).toMatchObject({
        view: 'sheet',
        characterName: CHARACTER,
        storageKey: key,
        contentType: 'image/png',
        sha256: sha256(PNG_BYTES),
        round: null,
      })
      expect(generations.rows.get(generation.id)).toMatchObject({
        productViewRound: 1,
        productViewIds: { [CHARACTER]: uploaded?.id },
      })
      expect(await service.getImage(generation.id, uploaded?.id ?? '')).toEqual({
        key,
        contentType: 'image/png',
        size: PNG_BYTES.length,
      })
      expect(queue.add).not.toHaveBeenCalled()
    })
  })

  describe('select', () => {
    it('切换为已生成成功的历史版本（按该版本所属角色选用）；已是当前选用时不改变版本号', async () => {
      const { generation } = await seedSelected()
      const older = await seedSucceeded(generation.id)

      const set = await service.select(generation.id, older.id)
      expect(set.characters[0]?.current?.id).toBe(older.id)
      expect(generations.rows.get(generation.id)?.productViewRound).toBe(2)

      await service.select(generation.id, older.id)
      expect(generations.rows.get(generation.id)?.productViewRound).toBe(2)
    })

    it('未生成成功返回 INVALID_STATE，不存在、旧版视角图片或其他任务的图片返回 NOT_FOUND', async () => {
      const { generation, viewId } = await seedSelected()
      const failed = views.seed({
        generationId: generation.id,
        characterName: CHARACTER,
        view: 'sheet',
        status: ProductViewStatus.FAILED,
        storageKey: null,
      })
      const legacy = await seedSucceeded(generation.id, '', 'back')
      await expect(service.select(generation.id, failed.id)).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
      })
      await expect(service.select(generation.id, 'missing')).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
      await expect(service.select(generation.id, legacy.id)).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
      const other = seedGeneration()
      await expect(service.select(other.id, viewId)).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
    })
  })

  describe('confirm', () => {
    it('还有角色没有选用设定图时返回 INVALID_STATE', async () => {
      const generation = seedGeneration({ productViewRound: 1 })
      await expect(service.confirm(generation.id)).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
        message: expect.stringContaining('每个角色'),
      })
    })

    it('确认全部角色的当前选用；之后切换版本自动退回未确认，切回后恢复', async () => {
      const { generation, viewId } = await seedSelected()
      const confirmed = await service.confirm(generation.id)
      expect(confirmed.confirmed).toBe(true)
      expect(confirmed.confirmedAt).not.toBeNull()
      expect(generations.rows.get(generation.id)?.productViewsConfirmedIds).toEqual({
        [CHARACTER]: viewId,
      })

      const replacement = await seedSucceeded(generation.id)
      const changed = await service.select(generation.id, replacement.id)
      expect(changed.confirmed).toBe(false)

      const reverted = await service.select(generation.id, viewId)
      expect(reverted.confirmed).toBe(true)
    })

    it('确认时版本号已被并发修改返回 INVALID_STATE', async () => {
      const { generation } = await seedSelected()
      jest.spyOn(generations, 'update').mockResolvedValueOnce({ affected: 0 })
      await expect(service.confirm(generation.id)).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
      })
      expect(generations.rows.get(generation.id)?.productViewsConfirmedIds).toBeNull()
    })

    it('选用记录不是生成成功时不允许确认', async () => {
      const generation = seedGeneration({ productViewRound: 1 })
      const broken = views.seed({
        generationId: generation.id,
        characterName: CHARACTER,
        view: 'sheet',
        status: ProductViewStatus.FAILED,
        storageKey: null,
      })
      generation.productViewIds = { [CHARACTER]: broken.id }

      await expect(service.confirm(generation.id)).rejects.toMatchObject({
        errorCode: ErrorCode.INVALID_STATE,
      })
      expect(generations.rows.get(generation.id)?.productViewsConfirmedIds).toBeNull()
    })

    it('重写脚本后旧角色不参与缺图判定与确认，也不能再切换为它的版本', async () => {
      const generation = seedGeneration({ productViewRound: 1 })
      const oldView = await seedSucceeded(generation.id, '旧角色')
      const current = await seedSucceeded(generation.id)
      generation.productViewIds = { [CHARACTER]: current.id, 旧角色: oldView.id }

      const confirmed = await service.confirm(generation.id)
      expect(confirmed.confirmed).toBe(true)
      expect(confirmed.characters.map(character => character.characterName)).toEqual([CHARACTER])
      expect(generations.rows.get(generation.id)?.productViewIds).toEqual({
        [CHARACTER]: current.id,
      })

      await expect(service.select(generation.id, oldView.id)).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
      await expect(service.generate(generation.id, {})).rejects.toMatchObject({
        errorCode: ErrorCode.VALIDATION_FAILED,
      })
    })
  })

  describe('getImage', () => {
    it('没有存储 key 或存储中已不存在时返回 NOT_FOUND', async () => {
      const generation = seedGeneration()
      const pending = views.seed({
        generationId: generation.id,
        characterName: CHARACTER,
        storageKey: null,
      })
      await expect(service.getImage(generation.id, pending.id)).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
      const lost = views.seed({
        generationId: generation.id,
        characterName: CHARACTER,
        storageKey: 'gone.png',
        contentType: 'image/png',
      })
      await expect(service.getImage(generation.id, lost.id)).rejects.toMatchObject({
        errorCode: ErrorCode.NOT_FOUND,
      })
    })
  })

  describe('confirmedCharacterViews', () => {
    it('未确认或确认后又改动选用时抛出错误', async () => {
      const { generation, viewId } = await seedSelected()
      await expect(service.confirmedCharacterViews(generation)).rejects.toThrow('尚未确认')
      generation.productViewsConfirmedIds = { [CHARACTER]: 'other' }
      await expect(service.confirmedCharacterViews(generation)).rejects.toThrow('尚未确认')
      expect(viewId).toBeTruthy()
    })

    it('返回确认时选用的各角色设定图的存储位置、内容哈希与扩展名', async () => {
      const generation = seedGeneration({
        characters: [
          { name: CHARACTER, persona: '', imageUrl: null },
          { name: '陈默', persona: '', imageUrl: null },
        ],
        productViewRound: 1,
      })
      const linView = await seedSucceeded(generation.id, CHARACTER)
      const chenView = await seedSucceeded(generation.id, '陈默')
      generation.productViewIds = { [CHARACTER]: linView.id, 陈默: chenView.id }
      generation.productViewsConfirmedIds = { [CHARACTER]: linView.id, 陈默: chenView.id }

      await expect(service.confirmedCharacterViews(generation)).resolves.toEqual({
        [CHARACTER]: {
          key: views.rows.get(linView.id)?.storageKey,
          sha256: sha256(PNG_BYTES),
          extension: 'png',
        },
        陈默: {
          key: views.rows.get(chenView.id)?.storageKey,
          sha256: sha256(PNG_BYTES),
          extension: 'png',
        },
      })
    })

    it('确认的设定图已不存在或缺少哈希时抛出错误', async () => {
      const { generation, viewId } = await seedSelected()
      generation.productViewsConfirmedIds = { [CHARACTER]: viewId }
      views.rows.get(viewId)!.sha256 = null
      await expect(service.confirmedCharacterViews(generation)).rejects.toThrow('信息不完整')
      views.rows.delete(viewId)
      await expect(service.confirmedCharacterViews(generation)).rejects.toThrow('设定图不存在')
    })
  })
})
