/**
 * @file 图像生成能力接口
 * @description 定义角色三视图设定图的生成接口与注入 token；业务模块只依赖此接口与项目自有类型，具体云端协议（DashScope、OpenAI 图像接口）与 mock 由 ImageGenModule 注入。
 */
import type { EngineInfo, ImageAsset } from '../integration.types'

export const IMAGE_GEN_PORT = Symbol('IMAGE_GEN_PORT')

export interface GenerateCharacterSheetInput {
  /** 幂等键：相同键的重复调用复用同一次生成结果 */
  idempotencyKey: string
  /** 提交时定格的图像模型标识；执行期间切换默认模型不改变本轮模型，缺失时退回当前默认模型 */
  modelId?: string
  /** 角色设定说明（角色名、人设与用户文案） */
  productDescription: string
  /** 用户上传的参考图片 */
  productImage?: ImageAsset
  /** 当前选用的设定图；有修改意见时表示在这张图的基础上调整 */
  previousSheet?: ImageAsset
  /** 人工给出的修改意见 */
  note?: string
  timeoutMs: number
}

export interface GenerateCharacterSheetResult {
  /** 同一张横向画布上从左到右画出正面、侧面、背面 */
  image: ImageAsset
  engine: string
  durationMs: number
}

export interface GenerateShotReferenceInput {
  /** 幂等键：相同键的重复调用复用同一次生成结果 */
  idempotencyKey: string
  /** 提交时定格的分镜参考图模型标识；执行期间切换默认模型不改变本轮模型，缺失时退回当前默认模型 */
  modelId?: string
  /** 当前分镜画面与字幕说明 */
  shotDescription: string
  /** 该分镜出场角色的已确认设定图，只用于确定角色长相与服装 */
  characterSheets: ImageAsset[]
  /** 上一个分镜已生成的参考图，用于画面衔接 */
  previousReference?: ImageAsset
  /** 任务级的画面/视频风格提示词 */
  stylePrompt?: string
  timeoutMs: number
}

export interface GenerateShotReferenceResult {
  image: ImageAsset
  engine: string
  durationMs: number
}

export interface ImageGenPort {
  readonly engine: EngineInfo
  generateCharacterSheet(input: GenerateCharacterSheetInput): Promise<GenerateCharacterSheetResult>
  generateShotReference(input: GenerateShotReferenceInput): Promise<GenerateShotReferenceResult>
}