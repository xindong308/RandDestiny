/**
 * @file 角色设定图面板
 * @description 生成视频页的“1. 角色设定图”：按剧情角色逐个展示当前选用的设定图与生成进度（含已等待时长），每个角色可上传自己的图片或让图像模型生成，支持附修改意见只为缺图角色生成、单独重画某个角色、查看并选用历史版本，最后由人工确认全部角色；确认后才能在下方生成视频，换成其他版本会退回未确认。生成中由 hook 自动轮询。
 */
import {
  CheckOutlined,
  FileTextOutlined,
  HistoryOutlined,
  ReloadOutlined,
  UploadOutlined,
} from '@ant-design/icons'
import { VIDEO_IMAGE_MIME_TYPES, type VideoGeneration } from '@knowframe/shared'
import { Alert, App, Button, Card, Flex, Result, Skeleton, Tag, Tooltip, Upload } from 'antd'
import { useState } from 'react'
import { formatDateTime } from '@/lib/format'
import { getErrorMessage } from '@/lib/request'
import {
  useConfirmProductViews,
  useGenerateProductViews,
  useProductViews,
  useSelectProductView,
  useUploadProductView,
} from '../api/product-views.api'
import { useElapsedSeconds } from '../hooks/useElapsedSeconds'
import {
  buildViewUploadForm,
  characterPersona,
  checkConfirmable,
  formatWaited,
  missingCharacters,
  runningSince,
  selectableVersions,
  validateViewImage,
} from '../product-views'
import { CharacterDescriptionModal } from './CharacterDescriptionModal'
import { ProductViewCard } from './ProductViewCard'
import { ProductViewHistoryModal } from './ProductViewHistoryModal'
import { RegenerateViewsModal } from './RegenerateViewsModal'

export function ProductViewsPanel({
  generation,
}: {
  generation: VideoGeneration
}): React.JSX.Element {
  const { message } = App.useApp()
  const { data: set, isLoading, error } = useProductViews(generation.id, generation.running)
  const generate = useGenerateProductViews()
  const upload = useUploadProductView()
  const select = useSelectProductView()
  const confirm = useConfirmProductViews()
  const [generateTargets, setGenerateTargets] = useState<string[] | null>(null)
  const [historyCharacter, setHistoryCharacter] = useState<string | null>(null)
  const [descriptionCharacter, setDescriptionCharacter] = useState<string | null>(null)
  const waited = useElapsedSeconds(runningSince(set), Boolean(set?.running))

  const wrap = (body: React.ReactNode, extra?: React.ReactNode): React.JSX.Element => (
    <Card title="1. 角色设定图" size="small" extra={extra}>
      {body}
    </Card>
  )

  if (isLoading) return wrap(<Skeleton active paragraph={{ rows: 6 }} />)
  if (!set) return wrap(<Result status="error" title={getErrorMessage(error)} />)

  const busy =
    set.running || generate.isPending || upload.isPending || select.isPending || confirm.isPending
  const confirmable = checkConfirmable(set)
  const missing = missingCharacters(set)
  const history = set.characters.find(character => character.characterName === historyCharacter)
  const descriptionPersona = descriptionCharacter
    ? (characterPersona(generation.characters, descriptionCharacter) ?? '')
    : ''

  const run = async (action: () => Promise<unknown>, success: string): Promise<void> => {
    try {
      await action()
      message.success(success)
    } catch (err) {
      message.error(getErrorMessage(err))
    }
  }

  const submitGenerate = (note: string): void =>
    void run(async () => {
      await generate.mutateAsync({
        generationId: generation.id,
        body: {
          ...(note ? { note } : {}),
          ...(generateTargets?.length ? { characterNames: generateTargets } : {}),
        },
      })
      setGenerateTargets(null)
    }, '已开始生成角色设定图，完成后自动刷新')

  const uploadButton = (characterName: string): React.JSX.Element => (
    <Upload
      accept={VIDEO_IMAGE_MIME_TYPES.join(',')}
      showUploadList={false}
      disabled={busy}
      beforeUpload={file => {
        const invalid = validateViewImage(file)
        if (invalid) message.error(invalid)
        else {
          void run(
            () =>
              upload.mutateAsync({
                generationId: generation.id,
                form: buildViewUploadForm(file, characterName),
              }),
            '已上传并选用，请重新确认设定图',
          )
        }
        return false
      }}
    >
      <Button icon={<UploadOutlined />} disabled={busy} loading={upload.isPending} size="small">
        上传
      </Button>
    </Upload>
  )

  const status = set.confirmed ? (
    <Tag color="success" icon={<CheckOutlined />}>
      <Tooltip title={set.confirmedAt ? formatDateTime(set.confirmedAt) : undefined}>
        已确认
      </Tooltip>
    </Tag>
  ) : (
    <Tag color="warning">待确认</Tag>
  )

  if (set.characters.length === 0) {
    return wrap(
      <Result
        status="info"
        title={generation.running ? '脚本生成后可以在这里准备角色设定图' : '还没有剧情角色'}
        subTitle="脚本完成后，每个出场角色需要一张外观设定图：可以自己上传，也可以让图像模型生成，用于保持各镜头中角色长相与服装一致。"
      />,
      status,
    )
  }

  return wrap(
    <Flex vertical gap={12}>
      {set.running && (
        <Alert
          type="info"
          showIcon
          title={`正在由图像模型逐个生成角色设定图，已等待 ${formatWaited(waited)}。通常每个角色需要几分钟，可以先离开本页。`}
        />
      )}
      {!set.running && confirmable.ok && (
        <Alert
          type="warning"
          showIcon
          title="请检查每个角色的设定图外观是否一致、是否与角色人设相符，确认后才能生成视频。"
        />
      )}
      {!set.running && missing.length > 0 && (
        <Alert
          type="info"
          showIcon
          title={`还有 ${missing.length} 个角色没有设定图：可以为每个角色上传自己的图片，或点「生成缺图角色」交给图像模型。`}
        />
      )}
      <div className="product-view-grid">
        {set.characters.map(character => (
          <Card
            key={character.characterName}
            size="small"
            title={
              <Tooltip title={`角色「${character.characterName}」`}>
                <span className="product-view-card-title">角色「{character.characterName}」</span>
              </Tooltip>
            }
            extra={
              <Flex gap={8}>
                {uploadButton(character.characterName)}
                <Button
                  icon={<FileTextOutlined />}
                  size="small"
                  onClick={() => setDescriptionCharacter(character.characterName)}
                >
                  形象描述
                </Button>
              </Flex>
            }
            styles={{ body: { paddingBottom: 12 } }}
          >
            <ProductViewCard set={set} character={character} />
            <Flex gap={8} wrap style={{ marginTop: 8, rowGap: 8 }}>
              <Button
                icon={<ReloadOutlined />}
                size="small"
                disabled={busy}
                onClick={() => setGenerateTargets([character.characterName])}
              >
                生成
              </Button>
              <Button
                icon={<HistoryOutlined />}
                size="small"
                disabled={busy || selectableVersions(character).length === 0}
                onClick={() => setHistoryCharacter(character.characterName)}
              >
                历史版本
              </Button>
              {character.confirmed && (
                <Tag color="success" style={{ marginInlineStart: 'auto', marginInlineEnd: 0 }}>
                  已确认
                </Tag>
              )}
            </Flex>
          </Card>
        ))}
      </div>
      <Flex gap={8} wrap>
        <Tooltip title={confirmable.ok ? undefined : confirmable.reason}>
          <Button
            type="primary"
            icon={<CheckOutlined />}
            disabled={!confirmable.ok || busy}
            loading={confirm.isPending}
            onClick={() =>
              void run(
                () => confirm.mutateAsync(generation.id),
                '已确认全部角色设定图，可以生成视频了',
              )
            }
          >
            确认全部角色设定图
          </Button>
        </Tooltip>
        <Tooltip title={missing.length === 0 ? '每个角色都已有设定图' : undefined}>
          <Button
            icon={<ReloadOutlined />}
            disabled={busy || missing.length === 0}
            onClick={() => setGenerateTargets(missing)}
          >
            生成缺图角色
          </Button>
        </Tooltip>
        <Button
          disabled={busy}
          onClick={() =>
            setGenerateTargets(set.characters.map(character => character.characterName))
          }
        >
          全部重新生成
        </Button>
      </Flex>
      <RegenerateViewsModal
        open={generateTargets !== null}
        title={
          generateTargets?.length === 1
            ? `生成角色「${generateTargets[0]}」的设定图`
            : `生成 ${generateTargets?.length ?? 0} 个角色的设定图`
        }
        submitting={generate.isPending}
        onSubmit={submitGenerate}
        onClose={() => setGenerateTargets(null)}
      />
      {history && (
        <ProductViewHistoryModal
          character={history}
          open={Boolean(historyCharacter)}
          disabled={busy}
          selectingId={select.isPending ? select.variables?.viewId : undefined}
          onSelect={viewId =>
            void run(
              () => select.mutateAsync({ generationId: generation.id, viewId }),
              '已切换，请重新确认设定图',
            )
          }
          onClose={() => setHistoryCharacter(null)}
        />
      )}
      {descriptionCharacter && (
        <CharacterDescriptionModal
          characterName={descriptionCharacter}
          persona={descriptionPersona}
          open={Boolean(descriptionCharacter)}
          onClose={() => setDescriptionCharacter(null)}
        />
      )}
    </Flex>,
    status,
  )
}
