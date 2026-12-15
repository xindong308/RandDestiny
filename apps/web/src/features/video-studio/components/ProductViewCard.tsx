/**
 * @file 角色设定图预览
 * @description 展示一个角色当前选用的设定图（保持原始比例并可点击放大）、来源与修改意见，以及该角色最新一个版本的生成进度与失败原因；不负责任何操作按钮。
 */
import {
  type ProductViewCharacter,
  type ProductViewSet,
  ProductViewSource,
  ProductViewStatus,
} from '@knowframe/shared'
import { Alert, Empty, Flex, Image, Spin, Typography } from 'antd'
import { isCharacterGenerating, latestAttempt } from '../product-views'

export function ProductViewCard({
  set,
  character,
}: {
  set: ProductViewSet
  character: ProductViewCharacter
}): React.JSX.Element {
  const { current } = character
  const latest = latestAttempt(character)
  const unfinished = isCharacterGenerating(set, character)
  const failed = latest?.status === ProductViewStatus.FAILED ? latest : null

  return (
    <Flex vertical gap={8}>
      <Spin spinning={unfinished} tip={current ? '正在生成新版本…' : '生成中…'}>
        <Flex
          align="center"
          justify="center"
          style={{
            minHeight: 200,
            padding: 8,
            borderRadius: 8,
            background: 'var(--ant-color-fill-quaternary)',
          }}
        >
          {current?.imageUrl ? (
            <Image
              src={current.imageUrl}
              alt={`${character.characterName} 设定图`}
              style={{ maxWidth: '100%', maxHeight: 360, objectFit: 'contain' }}
            />
          ) : (
            !unfinished && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无设定图" />
          )}
        </Flex>
      </Spin>
      {current && (
        <Typography.Text type="secondary">
          {current.source === ProductViewSource.UPLOADED
            ? '人工上传'
            : `Agent 生成${current.engine ? ` · ${current.engine}` : ''}`}
          {current.note ? ` · 意见：${current.note}` : ''}
        </Typography.Text>
      )}
      {failed?.error && (
        <Alert
          type="error"
          showIcon
          title={current ? `最近一次重新生成失败：${failed.error}` : `生成失败：${failed.error}`}
        />
      )}
    </Flex>
  )
}
