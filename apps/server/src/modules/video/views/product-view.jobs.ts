/**
 * @file 角色设定图任务与纯函数
 * @description 定义 video-product-views 队列的任务数据、确定性 jobId 与图片存储 key，以及设定图是否已确认、角色说明拼接与从存储读取图片的工具；确认以“每个剧情角色都已选用设定图，且选用与确认时一致”为准。
 */
import type { ImageAsset } from '@integrations/integration.types'
import type { StoragePort } from '@integrations/storage/storage.port'
import { sniffImage } from '@utils/image.util'
import type { CharacterViewIds } from '../entities/video-generation.entity'

/** 设定图在 video_product_views.view 列中的取值；front/side/back 只出现在历史遗留数据中 */
export const PRODUCT_SHEET_VIEW = 'sheet'

export type { CharacterViewIds as ProductViewIds }

export interface ProductViewJobData {
  generationId: string
  /** 提交时的设定图版本号；与生成任务当前版本号不一致的任务已过期 */
  round: number
  /** 提交时定格的图像模型标识；执行期间切换默认模型不影响本轮 */
  modelId?: string
}

export interface ProductViewJobResult {
  generationId: string
  skipped: boolean
  /** 本轮成功生成并选用的设定图数量 */
  sheetCount: number
}

export function productViewJobId(generationId: string, round: number): string {
  return `${generationId}-views-${round}`
}

export function productViewStorageKey(generationId: string, itemId: string, ext: string): string {
  return `video-studio/generations/${generationId}/characters/${itemId}.${ext}`
}

/** 剧情角色列表只需要名字，避免依赖完整实体 */
export interface CharacterNameOnly {
  name: string
}

/** 剧情的每个角色都已选用设定图，且选用与确认时一致；没有角色的任务不需要设定图，视为已确认 */
export function isProductViewsConfirmed(
  characters: readonly CharacterNameOnly[],
  current: CharacterViewIds | null | undefined,
  confirmed: CharacterViewIds | null | undefined,
): boolean {
  return characters.every(character => {
    const id = current?.[character.name]
    return Boolean(id) && id === confirmed?.[character.name]
  })
}

/** 交给 Agent 的角色设定说明：角色名与脚本给出的人设、用户文案与写脚本时 Agent 对参考图片的描述 */
export function characterDescriptionOf(
  generation: {
    characters: readonly { name: string; persona: string }[]
    inputText: string | null
    imageDescription: string | null
    title: string | null
  },
  characterName: string,
): string {
  const character = generation.characters.find(item => item.name === characterName)
  return [
    `角色名：${characterName}`,
    character?.persona ? `角色人设：${character.persona}` : '',
    generation.title ? `短剧标题：${generation.title}` : '',
    generation.inputText ? `用户文案：${generation.inputText}` : '',
    generation.imageDescription ? `参考图片描述：${generation.imageDescription}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}

export async function readStoredImage(storage: StoragePort, key: string): Promise<ImageAsset> {
  const bytes = await storage.get(key)
  if (!bytes) throw new Error(`图片不存在：${key}`)
  const sniffed = sniffImage(bytes)
  if (!sniffed) throw new Error(`图片格式无法识别：${key}`)
  return { bytes, extension: sniffed.extension }
}
