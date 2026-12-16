/**
 * @file 发布登记对话框
 * @description 用户把成片手动发布到平台后，在这里登记：单选一个投放位置（按平台分组，已登记的位置不能再选）、填写平台视频链接与实际发布时间，编辑发布文案与 Hashtag（默认取生成任务的发布文案与推荐 Hashtag）后提交登记；可跳转到“发布与数据”页填报播放数据。同一成片要登记多个平台需分别登记。
 */
import { VIDEO_MAX_PUBLISH_COPY, type VideoGeneration } from '@knowframe/shared'
import {
  Alert,
  App,
  Button,
  DatePicker,
  Flex,
  Form,
  Input,
  Modal,
  Radio,
  Select,
  Spin,
  Tag,
  Typography,
} from 'antd'
import type { Dayjs } from 'dayjs'
import { getErrorMessage } from '@/lib/request'
import { useRegisterVideoPublication, useRenderPublications } from '../api/video-publication.api'
import { useVideoGeneration } from '../api/video-studio.api'
import {
  buildPlacementChoices,
  buildPublishRequest,
  type PlacementChoiceGroup,
  publicationStatusBadge,
  type PublishFormValues,
} from '../video-publication'

export interface PublishTarget {
  renderId: string
  title: string
  generationId: string | null
}

interface PublishRenderModalProps {
  target: PublishTarget | undefined
  onClose: () => void
  onViewPublications: (renderId: string) => void
}

function initialValues(
  generation: VideoGeneration | undefined,
  groups: PlacementChoiceGroup[],
): PublishFormValues & { publishedAtDate?: Dayjs } {
  const selectable = groups.flatMap(group => group.choices).filter(choice => !choice.disabled)
  return {
    placement: selectable[0]?.value as PublishFormValues['placement'],
    externalUrl: '',
    publishedAt: '',
    publishedAtDate: undefined,
    caption: generation?.publishCopy ?? '',
    hashtags: generation?.hashtags ?? [],
  }
}

function PublishForm({
  target,
  generation,
  groups,
  onSubmitted,
}: {
  target: PublishTarget
  generation: VideoGeneration | undefined
  groups: PlacementChoiceGroup[]
  onSubmitted: () => void
}): React.JSX.Element {
  const { message } = App.useApp()
  const [form] = Form.useForm<PublishFormValues & { publishedAtDate?: Dayjs }>()
  const register = useRegisterVideoPublication()

  const handleFinish = async (
    values: PublishFormValues & { publishedAtDate?: Dayjs },
  ): Promise<void> => {
    const built = buildPublishRequest(target.renderId, {
      ...values,
      publishedAt: values.publishedAtDate ? values.publishedAtDate.toISOString() : '',
    })
    if (!built.ok) {
      message.warning(built.error)
      return
    }
    try {
      const publication = await register.mutateAsync(built.value)
      message.success(`已登记发布到 ${publication.placement}`)
      form.resetFields()
      onSubmitted()
    } catch (error) {
      message.error(`登记失败：${getErrorMessage(error)}`)
    }
  }

  return (
    <Form<PublishFormValues & { publishedAtDate?: Dayjs }>
      id="publish-render-form"
      form={form}
      layout="vertical"
      initialValues={initialValues(generation, groups)}
      onFinish={handleFinish}
    >
      {groups.every(group => group.choices.every(choice => choice.disabled)) && (
        <Alert
          type="info"
          showIcon
          title="该成片的全部投放位置都已登记过发布；如需补充播放数据，请到“发布与数据”页填报。"
          style={{ marginBottom: 12 }}
        />
      )}
      <Form.Item
        name="placement"
        label="投放位置"
        rules={[{ required: true, message: '请选择投放位置' }]}
      >
        <Radio.Group style={{ width: '100%' }}>
          <Flex vertical gap={8} style={{ width: '100%' }}>
            {groups.map(group => (
              <Flex key={group.platform} gap={12} wrap align="center">
                <Typography.Text strong style={{ width: 80 }}>
                  {group.platform}
                </Typography.Text>
                {group.choices.map(choice => {
                  const badge = choice.existing
                    ? publicationStatusBadge(choice.existing)
                    : undefined
                  return (
                    <Radio key={choice.value} value={choice.value} disabled={choice.disabled}>
                      {choice.label}
                      {badge && (
                        <Tag color={badge.color} style={{ marginInlineStart: 6 }}>
                          {badge.label}
                        </Tag>
                      )}
                    </Radio>
                  )
                })}
              </Flex>
            ))}
          </Flex>
        </Radio.Group>
      </Form.Item>
      <Form.Item
        name="externalUrl"
        label="平台视频链接"
        rules={[
          { required: true, message: '请填写发布后在平台拿到的视频链接' },
          { type: 'url', message: '请填写合法的链接' },
        ]}
      >
        <Input allowClear placeholder="例如 https://www.douyin.com/video/1234567890123456789" />
      </Form.Item>
      <Form.Item name="publishedAtDate" label="实际发布时间（不填按登记时间）">
        <DatePicker showTime style={{ width: '100%' }} />
      </Form.Item>
      <Form.Item name="caption" label="发布文案">
        <Input.TextArea
          autoSize={{ minRows: 3, maxRows: 8 }}
          showCount
          maxLength={VIDEO_MAX_PUBLISH_COPY}
        />
      </Form.Item>
      <Form.Item name="hashtags" label="Hashtag" extra="输入后按回车、空格或逗号添加，自动补 #">
        <Select mode="tags" open={false} tokenSeparators={[' ', ',', '，']} placeholder="#tag" />
      </Form.Item>
      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
        请先在平台完成发布并复制视频链接再登记；同一投放位置只能登记一次，登记后可在“发布与数据”页填报播放与互动数据。
      </Typography.Text>
    </Form>
  )
}

export function PublishRenderModal({
  target,
  onClose,
  onViewPublications,
}: PublishRenderModalProps): React.JSX.Element {
  const generation = useVideoGeneration(target?.generationId ?? undefined)
  const publications = useRenderPublications(target?.renderId)
  const groups = buildPlacementChoices(publications.data?.items ?? [])
  const loading =
    Boolean(target) &&
    (publications.isLoading || (Boolean(target?.generationId) && generation.isLoading))

  return (
    <Modal
      title={target ? `登记发布：${target.title}` : ''}
      open={Boolean(target)}
      width={760}
      destroyOnHidden
      onCancel={onClose}
      footer={
        target && (
          <Flex justify="space-between">
            <Button onClick={() => onViewPublications(target.renderId)}>查看发布与数据</Button>
            <Flex gap={8}>
              <Button onClick={onClose}>关闭</Button>
              <Button
                type="primary"
                htmlType="submit"
                form="publish-render-form"
                disabled={loading}
              >
                登记发布
              </Button>
            </Flex>
          </Flex>
        )
      }
    >
      <Flex vertical gap={12}>
        <Alert
          type="info"
          showIcon
          title="成片不会由系统自动发布：请先下载成片并手动发布到抖音，再把发布后的视频链接登记进来。"
        />
        {publications.error && (
          <Alert
            type="error"
            showIcon
            title={`读取已有登记记录失败：${getErrorMessage(publications.error)}`}
          />
        )}
        {target &&
          (loading ? (
            <Spin />
          ) : (
            <PublishForm
              key={target.renderId}
              target={target}
              generation={generation.data}
              groups={groups}
              onSubmitted={() => void publications.refetch()}
            />
          ))}
      </Flex>
    </Modal>
  )
}
