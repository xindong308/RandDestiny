/**
 * @file 短剧题材字段
 * @description 选择短剧题材并展示该题材的剧情节拍、最低素材要求与建议时长区间，帮助用户在写创作想法前对齐题材结构。登记在同一表单内，交由外层表单处理联动。
 */
import { findVideoDramaGenre, type DramaGenreId, VIDEO_DRAMA_GENRES } from '@knowframe/shared'
import { Form, Select, Tag } from 'antd'

const GENRE_OPTIONS = VIDEO_DRAMA_GENRES.map(genre => ({
  value: genre.id,
  label: `${genre.label}（${genre.purpose}）`,
}))

function GenreInfo({ genreId }: { genreId: DramaGenreId | undefined }): React.JSX.Element | null {
  if (!genreId) return null
  const genre = findVideoDramaGenre(genreId)
  if (!genre) return null
  return (
    <div style={{ marginBottom: 16 }}>
      <div>
        {genre.structure.map((step, index) => (
          <Tag key={step} bordered={false} color={index === 0 ? 'orange' : 'default'}>
            {step}
          </Tag>
        ))}
      </div>
      <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ant-color-text-tertiary, #999)' }}>
        素材要求：{genre.materials}；建议成片时长 {genre.durationRange[0]}–{genre.durationRange[1]}{' '}
        秒。
      </div>
    </div>
  )
}

export function DramaModeFields(): React.JSX.Element {
  const genreId = Form.useWatch<DramaGenreId | undefined>('genreId')

  return (
    <>
      <Form.Item
        name="genreId"
        label="短剧题材"
        tooltip="题材决定剧情节拍结构；选好后可在下方调整情绪、人称与节奏"
      >
        <Select options={GENRE_OPTIONS} showSearch={{ optionFilterProp: 'label' }} />
      </Form.Item>
      <GenreInfo genreId={genreId} />
    </>
  )
}
