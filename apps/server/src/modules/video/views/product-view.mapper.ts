/**
 * @file 角色设定图映射
 * @description 把设定图实体与生成任务上的选用、确认信息显式映射为共享包中的对外结构并拼出图片地址，按角色分组返回当前选用与历史；排队或执行中的设定图若所属任务已不在队列中，显示为已中断的失败。
 */
import {
  PRODUCT_VIEW_HISTORY_LIMIT,
  type ProductViewItem,
  type ProductViewSet,
  ProductViewStatus,
} from '@knowframe/shared'
import { API_PREFIX } from '@configs/app.constants'
import type { VideoGenerationEntity } from '../entities/video-generation.entity'
import type { VideoProductViewEntity } from '../entities/video-product-view.entity'
import { isProductViewsConfirmed } from './product-view.jobs'

export const INTERRUPTED_MESSAGE = '生成已中断，请重新生成'

export function productViewImageUrl(generationId: string, itemId: string): string {
  return `/${API_PREFIX}/video-generations/${generationId}/product-views/items/${itemId}/image`
}

const UNFINISHED = new Set<ProductViewStatus>([
  ProductViewStatus.PENDING,
  ProductViewStatus.RUNNING,
])

/** live：该设定图所属的生成任务仍在队列中排队或执行 */
export function toProductViewItem(entity: VideoProductViewEntity, live: boolean): ProductViewItem {
  const interrupted = UNFINISHED.has(entity.status) && !live
  return {
    id: entity.id,
    generationId: entity.generationId,
    // 迁移前的历史数据没有角色名，展示为通用占位
    characterName: entity.characterName || '角色',
    status: interrupted ? ProductViewStatus.FAILED : entity.status,
    source: entity.source,
    note: entity.note,
    engine: entity.engine,
    error: interrupted ? INTERRUPTED_MESSAGE : entity.error,
    imageUrl: entity.storageKey ? productViewImageUrl(entity.generationId, entity.id) : null,
    createdAt: entity.createdAt.toISOString(),
    updatedAt: entity.updatedAt.toISOString(),
  }
}

/** 视图实体按创建时间倒序的稳定排序 */
const byNewest = (a: ProductViewItem, b: ProductViewItem): number =>
  b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)

/**
 * characters：按任务角色顺序分组（不在角色列表中的历史遗留键排在最后，只保留有记录的角色）；
 * running：当前版本的生成任务仍在队列中；confirmed：全部角色都已确认（无角色任务视为已确认）。
 */
export function toProductViewSet(
  generation: VideoGenerationEntity,
  items: VideoProductViewEntity[],
  running: boolean,
): ProductViewSet {
  const views = items.map(item =>
    toProductViewItem(item, running && item.round === generation.productViewRound),
  )
  const legacyNames = [
    ...new Set(
      views
        .map(item => item.characterName)
        .filter(name => !generation.characters.some(character => character.name === name)),
    ),
  ]
  const names = [...generation.characters.map(character => character.name), ...legacyNames]
  const characters = names.map(characterName => {
    const history = views.filter(item => item.characterName === characterName).sort(byNewest)
    const currentId = generation.productViewIds?.[characterName]
    const current = (currentId && history.find(item => item.id === currentId)) || null
    return {
      characterName,
      current,
      history: history.slice(0, PRODUCT_VIEW_HISTORY_LIMIT),
      confirmed: Boolean(
        currentId && current && generation.productViewsConfirmedIds?.[characterName] === currentId,
      ),
    }
  })
  return {
    generationId: generation.id,
    characters,
    confirmed: isProductViewsConfirmed(
      generation.characters,
      generation.productViewIds,
      generation.productViewsConfirmedIds,
    ),
    confirmedAt: generation.productViewsConfirmedAt?.toISOString() ?? null,
    running,
  }
}
