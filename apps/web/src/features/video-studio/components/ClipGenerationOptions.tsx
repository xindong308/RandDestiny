/**
 * @file 镜头生成选项与进度
 * @description 从模型设置目录选择镜头模型，并按所选模型过滤画质；同时选择生成方式、引导方式与素材原声，展示生成进度、逐镜头分镜参考图（可批量 AI 生成）、付费重做与「确认未生成」入口；「再次计费」与「重新生成」可用性与主生成按钮一致，不依赖生成前审核。
 */
import {
  VideoClipSplitMode,
  type VideoClip,
  type VideoClipResolution,
  type VideoGeneration,
  type VideoStudioMeta,
} from '@knowframe/shared'
import { Alert, App, Button, Flex, Select, Skeleton, Typography } from 'antd'
import { getErrorMessage } from '@/lib/request'
import { useGenerateShotReference, useShotReferences } from '../api/shot-references.api'
import { useAbandonVideoClip, useVideoClips } from '../api/video-studio.api'
import {
  changeClipModel,
  type ClipModes,
  type ClipSpec,
  clipModelOptions,
  clipResolutionOptions,
  describeClipEngine,
} from '../video-clips'
import { ClipAudioSwitch } from './ClipAudioSwitch'
import { ClipModeOptions } from './ClipModeOptions'
import { ClipProgressTable } from './ClipProgressTable'

interface Props {
  generation: VideoGeneration
  /** 视频生成服务是否已配置；undefined 表示仍在读取 */
  available: boolean | undefined
  /** 模型设置摘要；镜头模型与可选画质来自其中的目录 */
  models: VideoStudioMeta['models'] | undefined
  disabled: boolean
  /** 当前内容能否生成（设定图已确认、草稿合法、引擎已配置）；决定再次计费与重新生成入口是否可用 */
  canGenerate: boolean
  selected: string[]
  spec: ClipSpec
  modes: ClipModes
  audio: boolean
  hasFirstFrame: boolean
  onSpecChange: (spec: ClipSpec) => void
  onModesChange: (modes: ClipModes) => void
  onAudioChange: (audio: boolean) => void
  onSelectionChange: (ids: string[]) => void
  onRetry: (clip: VideoClip) => void
}

export function ClipGenerationOptions(props: Props): React.JSX.Element {
  const { generation, available, models, selected, spec, modes, audio, hasFirstFrame, canGenerate } =
    props
  const { onSelectionChange, onSpecChange, onModesChange, onAudioChange, onRetry } = props
  const disabled = props.disabled || !available
  const catalog = models?.clipModels
  const { data, isLoading, error } = useVideoClips(
    generation.id,
    generation.running,
    generation.attempt,
  )
  const { message } = App.useApp()
  const abandon = useAbandonVideoClip(generation.id)
  const shotReferenceQuery = useShotReferences(generation.id)
  const generateShotReference = useGenerateShotReference()
  const perShot = modes.splitMode === VideoClipSplitMode.PER_SHOT

  const handleGenerateAllShotReferences = async (): Promise<void> => {
    try {
      for (let shotIndex = 0; shotIndex < generation.shots.length; shotIndex += 1) {
        await generateShotReference.mutateAsync({ generationId: generation.id, shotIndex })
      }
      message.success('已提交所有分镜参考图生成')
    } catch (failure) {
      message.error(`批量生成失败：${getErrorMessage(failure)}`)
    }
  }

  const handleAbandon = async (clip: VideoClip): Promise<void> => {
    try {
      await abandon.mutateAsync(clip.id)
      message.success('已标记为未生成，可以重新生成这个镜头')
    } catch (failure) {
      message.error(`处置失败：${getErrorMessage(failure)}`)
    }
  }
  const notice = describeClipEngine(audio)
  return (
    <Flex vertical gap={12} style={{ marginBottom: 16 }}>
      <Typography.Text strong>镜头生成</Typography.Text>
      {available === false && (
        <Alert
          type="warning"
          showIcon
          title="视频生成服务未配置"
          description="生成视频需要服务端配置 ComfyUI 视频生成服务（HappyWan 图生视频），配置后刷新页面即可生成。"
        />
      )}
      <Flex gap={16} wrap align="center">
        <Flex gap={8} align="center">
          <Typography.Text>画质</Typography.Text>
          <Select<VideoClipResolution>
            aria-label="镜头画质"
            style={{ width: 150 }}
            value={spec.resolution}
            options={clipResolutionOptions(catalog, spec.model)}
            disabled={disabled}
            onChange={resolution => onSpecChange({ ...spec, resolution })}
          />
        </Flex>
        <Flex gap={8} align="center">
          <Typography.Text>模型</Typography.Text>
          <Select<string>
            aria-label="镜头生成模型"
            style={{ width: 200 }}
            value={spec.model}
            options={catalog ? clipModelOptions(catalog) : []}
            disabled={disabled}
            onChange={model => onSpecChange(changeClipModel(catalog, spec, model))}
          />
        </Flex>
      </Flex>
      <ClipModeOptions
        modes={modes}
        hasFirstFrame={hasFirstFrame}
        disabled={disabled}
        onChange={onModesChange}
      />
      <ClipAudioSwitch
        checked={audio}
        disabled={disabled}
        hint="开启后镜头素材带有与画面匹配的环境音和动作声音。关闭时生成静音素材。更改后会按新设置生成新素材。"
        onChange={onAudioChange}
      />
      <Alert type="info" showIcon title={notice.title} description={notice.description} />
      {perShot && (
        <Flex gap={8} align="center" wrap>
          <Button
            size="small"
            disabled={props.disabled || generateShotReference.isPending}
            loading={generateShotReference.isPending}
            onClick={() => void handleGenerateAllShotReferences()}
          >
            批量 AI 生成参考图
          </Button>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            为当前脚本的每个分镜生成一张参考图/首帧
          </Typography.Text>
        </Flex>
      )}
      {error && (
        <Alert type="error" showIcon title={`读取镜头进度失败：${getErrorMessage(error)}`} />
      )}
      {perShot && shotReferenceQuery.error && (
        <Alert
          type="error"
          showIcon
          title={`读取分镜参考图失败：${getErrorMessage(shotReferenceQuery.error)}`}
        />
      )}
      {isLoading ? (
        <Skeleton active paragraph={{ rows: 2 }} />
      ) : data?.length ? (
        <ClipProgressTable
          clips={data}
          shotReferences={shotReferenceQuery.data ?? []}
          perShot={perShot}
          referenceDisabled={props.disabled}
          models={catalog}
          selected={selected}
          selectionDisabled={disabled || !canGenerate}
          onSelectionChange={onSelectionChange}
          onRetry={onRetry}
          onAbandon={clip => void handleAbandon(clip)}
          abandoningId={abandon.isPending ? abandon.variables : undefined}
        />
      ) : null}
    </Flex>
  )
}
