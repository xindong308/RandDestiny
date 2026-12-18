/**
 * @file 脚本与提示词编辑
 * @description 保存分镜并发起素材审核与镜头生成，保护未保存编辑免受定向优化覆盖。生成前审核可选：未审核也可直接生成，审核状态仅用于提示与定向优化；失败分镜可在素材列表一键单独重试，其可用性与主生成按钮一致，不依赖生成前审核。
 */
import {
  ScorecardVerdict,
  type VideoClip,
  type VideoGeneration,
  type VideoStudioMeta,
} from '@knowframe/shared'
import { Alert, App, Button, Divider, Flex, Form, Tooltip } from 'antd'
import { useState } from 'react'
import { getErrorMessage } from '@/lib/request'
import { useReferenceImages } from '../api/reference-images.api'
import { useProductionReview, useGenerateClips } from '../api/video-studio.api'
import type { GenerationActions } from '../generation-status'
import { buildRenderRequest, type ScriptDraft, toShotDrafts } from '../shots'
import { canUseFirstFrameMode } from '../reference-images'
import {
  buildClipRenderFields,
  describeClipRun,
  initialClipModes,
  initialClipSpec,
} from '../video-clips'
import { ScriptPromptFields } from './ScriptPromptFields'
import { ShotTable } from './ShotTable'
import { ClipGenerationOptions } from './ClipGenerationOptions'
import { ScriptReviewPanel } from './ScriptReviewPanel'
import { matchesReviewedDraft, matchesSavedDraft } from '../production-review'

function renderBlockedReason(
  viewsConfirmed: boolean,
  available: boolean | undefined,
): string | undefined {
  if (!viewsConfirmed) return '请先确认上方的角色设定图'
  if (available === false) return '服务端未配置 ComfyUI 视频生成服务'
  if (available === undefined) return '正在读取视频生成服务信息'
  return undefined
}

interface GenerationEditorProps {
  generation: VideoGeneration
  actions: GenerationActions
  /** 镜头生成引擎；null 表示服务端未配置，undefined 表示仍在读取 */
  clipEngine: VideoStudioMeta['clipEngine'] | undefined
  /** 模型设置摘要；镜头模型与默认规格来自其中的目录 */
  models: VideoStudioMeta['models'] | undefined
  /** 角色设定图已确认；未确认时不能生成视频 */
  viewsConfirmed: boolean
}

export function GenerationEditor({
  generation,
  actions,
  clipEngine,
  models,
  viewsConfirmed,
}: GenerationEditorProps): React.JSX.Element {
  const [draft, setDraft] = useState<ScriptDraft>(() => ({
    title: generation.title ?? '',
    script: generation.script ?? '',
    videoPrompt: generation.videoPrompt ?? '',
    negativePrompt: generation.negativePrompt ?? '',
  }))
  const [shots, setShots] = useState(() => toShotDrafts(generation.shots, generation.durationSec))
  const { message, modal } = App.useApp()
  const [clipAudio, setClipAudio] = useState(generation.clipAudio)
  const [regenerateClipIds, setRegenerateClipIds] = useState<string[]>([])
  const [clipSpec, setClipSpec] = useState(() => initialClipSpec(generation, models))
  const [clipModes, setClipModes] = useState(() => initialClipModes(generation))
  const { data: references, error: referencesError } = useReferenceImages(generation.id)
  const hasFirstFrame = canUseFirstFrameMode(references)
  const review = useProductionReview()
  const render = useGenerateClips()
  const disabled =
    actions.disabled || review.isPending || render.isPending || generation.scriptReview.running
  const available = clipEngine === undefined ? undefined : clipEngine !== null

  const clipInput = {
    regenerateClipIds,
    spec: clipSpec,
    modes: clipModes,
    audio: clipAudio,
    hasFirstFrame,
  }
  const { regenerateClipIds: redo, ...settings } = buildClipRenderFields(clipInput)
  const result = buildRenderRequest(draft, shots, generation.durationSec)
  const reviewBlocked = !viewsConfirmed
    ? '请先确认上方的角色设定图'
    : referencesError
      ? '读取参考图失败，请刷新后再审核'
      : !references
        ? '正在读取参考图'
        : undefined
  const renderable = !reviewBlocked && result.ok && Boolean(draft.script.trim())
  const current =
    renderable && matchesReviewedDraft(generation, { ...result.value, ...settings })
  const notReviewed = renderable && !current
  const savedSpec = initialClipSpec(generation, models)
  const unsaved =
    !result.ok ||
    !matchesSavedDraft(generation, { ...result.value, ...settings }) ||
    savedSpec.model !== clipSpec.model ||
    savedSpec.resolution !== clipSpec.resolution

  const handleReview = async (): Promise<void> => {
    if (!result.ok) return void message.error(result.error)
    if (!draft.script.trim()) return void message.error('请填写脚本后再审核')
    try {
      await review.mutateAsync({
        id: generation.id,
        body: { ...result.value, ...settings, attempt: generation.attempt },
      })
      message.success('草稿已保存，Bot 正在审核')
    } catch (error) {
      message.error(`提交审核失败：${getErrorMessage(error)}`)
    }
  }

  const handleRender = (retryIds?: string[]): void => {
    if (!renderable || !result.ok) return
    const regenerateIds = retryIds ?? redo ?? []
    const runInput = { ...clipInput, regenerateClipIds: regenerateIds }
    const submit = async (): Promise<void> => {
      try {
        await render.mutateAsync({
          id: generation.id,
          body: { ...result.value, ...settings, regenerateClipIds: regenerateIds },
        })
        message.success('已开始生成镜头素材')
      } catch (error) {
        message.error(`提交失败：${getErrorMessage(error)}`)
      }
    }
    const card = generation.scriptReview.scorecard
    const hasIssues = card && (card.verdict !== ScorecardVerdict.PASS || card.issues.length > 0)
    modal.confirm({
      title: hasIssues
        ? 'Bot 仍有修改建议，确认继续生成？'
        : retryIds
          ? '确认重新生成该镜头素材'
          : '确认生成镜头素材',
      content: describeClipRun(runInput, models?.clipModels),
      okText: '确认生成',
      cancelText: '返回编辑',
      onOk: submit,
    })
  }

  const retryClip = (clip: VideoClip): void => handleRender([clip.id])

  return (
    <div className="video-generation-editor">
      <Form<ScriptDraft>
        layout="vertical"
        disabled={disabled}
        initialValues={draft}
        onValuesChange={(_, values: ScriptDraft) => setDraft(values)}
      >
        {actions.editable && (
          <>
            <ScriptPromptFields />
            <Form.Item label="镜头规划" tooltip="镜头自动首尾相接，最后一段固定到视频结尾。">
              <ShotTable
                shots={shots}
                durationSec={generation.durationSec}
                disabled={disabled}
                onChange={setShots}
              />
            </Form.Item>
          </>
        )}
      </Form>
      <ClipGenerationOptions
        generation={generation}
        available={available}
        models={models}
        disabled={disabled}
        canGenerate={renderable}
        selected={regenerateClipIds}
        spec={clipSpec}
        modes={clipModes}
        audio={clipAudio}
        hasFirstFrame={hasFirstFrame}
        onSpecChange={setClipSpec}
        onModesChange={setClipModes}
        onAudioChange={setClipAudio}
        onSelectionChange={setRegenerateClipIds}
        onRetry={retryClip}
      />
      <Divider />
      <ScriptReviewPanel
        generation={generation}
        production
        current={current}
        reviewing={review.isPending}
        disabled={disabled}
        reviewDisabledReason={reviewBlocked}
        onReview={handleReview}
        revisionDisabledReason={
          unsaved ? '脚本、分镜或生成设置有未保存的修改。请先保存并审核，再按建议优化。' : undefined
        }
      />
      {renderable && (
        <>
          {notReviewed && (
            <Alert
              type="info"
              showIcon
              title={
                generation.productionReviewCurrent
                  ? '当前内容已偏离最近一次审核版本，仍可直接生成'
                  : '当前内容尚未经过 Bot 审核，可直接继续生成'
              }
            />
          )}
          <Flex gap={8} wrap className="video-submit-bar">
            <Tooltip title={renderBlockedReason(viewsConfirmed, available)}>
              <Button
                type="primary"
                loading={render.isPending}
                disabled={disabled || !viewsConfirmed || !available}
                onClick={() => handleRender()}
              >
                {actions.renderLabel}
              </Button>
            </Tooltip>
          </Flex>
        </>
      )}
    </div>
  )
}
