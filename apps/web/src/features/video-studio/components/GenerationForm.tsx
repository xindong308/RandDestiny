/**
 * @file 生成素材表单
 * @description 组织两种剧本来源：“AI 生成剧本”填创作想法并可配置短剧题材，“我上传剧本”只填剧本与画面风格；右侧为画面风格与成片设置（输出语言、视频时长、画幅）。两种模式的字段互斥，画幅必选，提交后由服务端异步生成脚本。
 */
import { VIDEO_MAX_INPUT_TEXT, type VideoGeneration } from '@knowframe/shared'
import { App, Button, Card, Col, Flex, Form, Input, Row, Segmented, Select } from 'antd'
import { getErrorMessage } from '@/lib/request'
import { useCreateVideoGeneration } from '../api/video-studio.api'
import {
  buildGenerationFormData,
  GENERATION_MODE_OPTIONS,
  type GenerationFormValues,
  type GenerationMode,
  getModeSwitchValues,
  INITIAL_GENERATION_VALUES,
  validateGenerationValues,
} from '../generation-form'
import { usePreparedImage } from '../hooks/usePreparedImage'
import { getDramaPresetDefaults } from '../drama-preset-form'
import { ASPECT_RATIO_OPTIONS, buildDurationOptions, LANGUAGE_OPTIONS } from '../publish-options'
import { DramaModeFields } from './DramaModeFields'
import { DramaOptionFields } from './DramaOptionFields'
import { EngineHint } from './EngineHint'
import { GenerationStyleFields } from './GenerationStyleFields'
import { ImagePicker } from './ImagePicker'
import { UserScriptField } from './UserScriptField'

export function GenerationForm({
  onCreated,
}: {
  onCreated: (generation: VideoGeneration) => void
}): React.JSX.Element {
  const [form] = Form.useForm<GenerationFormValues>()
  const durationSec = Form.useWatch('durationSec', form)
  const mode = Form.useWatch('mode', form) ?? INITIAL_GENERATION_VALUES.mode
  const { message } = App.useApp()
  const image = usePreparedImage()
  const createGeneration = useCreateVideoGeneration()
  const isIdea = mode === 'idea'

  const handleValuesChange = (changed: Partial<GenerationFormValues>): void => {
    if (changed.mode) {
      form.setFieldsValue(getModeSwitchValues(changed.mode))
      return
    }
    if (changed.genreId) form.setFieldsValue(getDramaPresetDefaults(changed.genreId))
  }

  const handleFinish = async (values: GenerationFormValues): Promise<void> => {
    const invalid = validateGenerationValues(values, Boolean(image.image))
    if (invalid) {
      message.warning(invalid)
      return
    }
    try {
      const generation = await createGeneration.mutateAsync(
        buildGenerationFormData(values, image.image),
      )
      message.success(
        values.mode === 'script' ? '已提交，正在按你的剧本拆分镜' : '已提交，正在生成脚本与提示词',
      )
      onCreated(generation)
    } catch (error) {
      message.error(`提交失败：${getErrorMessage(error)}`)
    }
  }

  return (
    <Form
      className="video-brief-form"
      form={form}
      layout="vertical"
      initialValues={INITIAL_GENERATION_VALUES}
      onValuesChange={handleValuesChange}
      onFinish={handleFinish}
    >
      <div className="video-brief-grid">
        <Card title="创作素材" size="small">
          <Form.Item name="mode" label="剧本来源">
            <Segmented<GenerationMode> block options={GENERATION_MODE_OPTIONS} />
          </Form.Item>
          {isIdea ? (
            <Form.Item
              name="inputText"
              label="创作想法"
              extra="创作想法、剧本和参考图片至少提供一项。"
            >
              <Input.TextArea
                rows={5}
                showCount
                maxLength={VIDEO_MAX_INPUT_TEXT}
                placeholder="写下你想拍的故事：人物、场景、发生了什么，以及你想要的氛围"
              />
            </Form.Item>
          ) : (
            <UserScriptField />
          )}
          <Form.Item label="参考图片" tooltip="可用于理解画面，也可作为首帧参考">
            <ImagePicker state={image} />
          </Form.Item>
          {isIdea && <DramaOptionFields />}
        </Card>
        <Flex vertical gap={16}>
          <Card size="small" title={isIdea ? '短剧题材与风格' : '画面风格'}>
            {isIdea && <DramaModeFields />}
            <GenerationStyleFields />
          </Card>
          <Card size="small" title="成片设置">
            <Form.Item name="outputLanguage" label="输出语言" tooltip="脚本和标题使用的语言">
              <Select options={LANGUAGE_OPTIONS} />
            </Form.Item>
            <Row gutter={12}>
              <Col span={12}>
                <Form.Item name="durationSec" label="视频时长">
                  <Select options={buildDurationOptions(durationSec)} />
                </Form.Item>
              </Col>
              <Col span={12}>
                <Form.Item
                  name="aspectRatio"
                  label="画幅"
                  rules={[{ required: true, message: '请选择画幅' }]}
                >
                  <Select options={ASPECT_RATIO_OPTIONS} placeholder="请选择画幅" />
                </Form.Item>
              </Col>
            </Row>
          </Card>
        </Flex>
      </div>
      <Flex className="video-submit-bar" justify="space-between" align="center" wrap gap={10}>
        <EngineHint />
        <Button
          type="primary"
          htmlType="submit"
          loading={createGeneration.isPending}
          disabled={image.preparing}
        >
          {isIdea ? '生成脚本与提示词' : '按剧本拆分镜'}
        </Button>
      </Flex>
    </Form>
  )
}
