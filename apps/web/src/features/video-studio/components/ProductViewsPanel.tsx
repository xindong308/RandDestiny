/**
 * @file 角色设定图面板
 * @description 生成视频页的“1. 角色设定图”：按剧情角色逐个展示当前选用的设定图与生成进度（含已等待时长），支持附修改意见为全部角色重新生成、按角色上传替换、查看并选用历史版本，并由人工确认全部角色；确认后才能在下方生成视频，换成其他版本会退回未确认。生成中由 hook 自动轮询。
 */
import { CheckOutlined, HistoryOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons'
import { VIDEO_IMAGE_MIME_TYPES, type VideoGeneration } from '@knowframe/shared'
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Flex,
  Result,
  Row,
  Skeleton,
  Tag,
  Tooltip,
  Upload,
} from 'antd'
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
  checkConfirmable,
  formatWaited,
  runningSince,
  selectableVersions,
  validateViewImage,
} from '../product-views'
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
  const [regenerating, setRegenerating] = useState(false)
  const [historyCharacter, setHistoryCharacter] = useState<string | null>(null)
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
  const history = set.characters.find(character => character.characterName === historyCharacter)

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
      await generate.mutateAsync({ generationId: generation.id, body: note ? { note } : {} })
      setRegenerating(false)
    }, '已开始生成全部角色的设定图，完成后自动刷新')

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
        title={generation.running ? '脚本生成后会自动生成本次剧情角色的设定图' : '还没有剧情角色'}
        subTitle="每个出场角色一张外观设定图，用于保持各镜头中角色长相与服装一致。"
        extra={
          <Button
            type="primary"
            loading={generate.isPending}
            disabled={generation.running || busy}
            onClick={() => submitGenerate('')}
          >
            生成角色设定图
          </Button>
        }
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
          title={`正在由本机 Agent 逐个生成角色设定图，已等待 ${formatWaited(waited)}。通常每个角色需要几分钟，可以先离开本页。`}
        />
      )}
      {!set.running && confirmable.ok && (
        <Alert
          type="warning"
          showIcon
          title="请检查每个角色的设定图外观是否一致、是否与角色人设相符，确认后才能生成视频。"
        />
      )}
      <Row gutter={[12, 12]}>
        {set.characters.map(character => (
          <Col key={character.characterName} xs={24} md={12} xl={8}>
            <Card
              size="small"
              title={`角色「${character.characterName}」`}
              extra={uploadButton(character.characterName)}
              styles={{ body: { paddingBottom: 12 } }}
            >
              <ProductViewCard set={set} character={character} />
              <Flex gap={8} style={{ marginTop: 8 }}>
                <Button
                  icon={<HistoryOutlined />}
                  size="small"
                  disabled={busy || selectableVersions(character).length === 0}
                  onClick={() => setHistoryCharacter(character.characterName)}
                >
                  历史版本
                </Button>
                {character.confirmed && (
                  <Tag color="success" style={{ marginInlineStart: 'auto' }}>
                    已确认
                  </Tag>
                )}
              </Flex>
            </Card>
          </Col>
        ))}
      </Row>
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
        <Button icon={<ReloadOutlined />} disabled={busy} onClick={() => setRegenerating(true)}>
          全部重新生成
        </Button>
      </Flex>
      <RegenerateViewsModal
        open={regenerating}
        submitting={generate.isPending}
        onSubmit={submitGenerate}
        onClose={() => setRegenerating(false)}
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
    </Flex>,
    status,
  )
}
