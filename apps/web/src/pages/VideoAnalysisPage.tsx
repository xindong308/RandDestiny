/**
 * @file 视频分析页
 * @description 主从布局：左栏分析记录，右栏选中记录的详情（视频、分析结果与 bot 评分表）；“新建分析”在抽屉中上传视频或填写链接，创建后关闭抽屉并打开新记录。选中的记录保存在 URL 参数 analysis 中，没有参数时默认打开最新一条；没有任何记录时整页引导新建。
 */
import { PlusOutlined } from '@ant-design/icons'
import { Button, Card, Drawer } from 'antd'
import { useEffect, useState } from 'react'
import { PageEmpty } from '@/components/PageEmpty'
import { PageHeader } from '@/components/PageHeader'
import { useVideoAnalyses } from '@/features/video-analysis/api/video-analysis.api'
import { AnalysisCreateForms } from '@/features/video-analysis/components/AnalysisCreateForms'
import { AnalysisDetail } from '@/features/video-analysis/components/AnalysisDetail'
import {
  ANALYSIS_LIST_PAGE_SIZE,
  AnalysisList,
} from '@/features/video-analysis/components/AnalysisList'
import { useSelectedAnalysis } from '@/features/video-analysis/hooks/useSelectedAnalysis'

export function VideoAnalysisPage(): React.JSX.Element {
  const [analysisId, selectAnalysis] = useSelectedAnalysis()
  const [creating, setCreating] = useState(false)
  // 与左栏第一页是同一个查询，不会多发请求
  const firstPage = useVideoAnalyses({ page: 1, pageSize: ANALYSIS_LIST_PAGE_SIZE })
  const latestId = firstPage.data?.items[0]?.id
  const empty = firstPage.data?.total === 0 && !analysisId

  useEffect(() => {
    if (!analysisId && latestId) selectAnalysis(latestId, { replace: true })
  }, [analysisId, latestId, selectAnalysis])

  const openCreate = (): void => setCreating(true)

  return (
    <>
      <PageHeader
        title="视频分析"
        description="上传参考或竞品视频，Agent 拆解剧本、运镜与产品呈现，bot 校验后给出评分与问题清单。"
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建分析
          </Button>
        }
      />
      {empty ? (
        <Card size="small">
          <PageEmpty
            title="还没有分析记录"
            description="上传一个参考视频或粘贴视频链接，Agent 拆解剧本、运镜与产品呈现，结果会出现在这里。"
            actionLabel="新建分析"
            onAction={openCreate}
            hint="已有成片时也可以直接在短剧工作室里发布后再回来复盘。"
          />
        </Card>
      ) : (
        <div className="page-two-col">
          <aside className="page-col-aside">
            <AnalysisList selectedId={analysisId} onOpen={selectAnalysis} onCreate={openCreate} />
          </aside>
          <div>
            <AnalysisDetail key={analysisId ?? 'none'} analysisId={analysisId} />
          </div>
        </div>
      )}
      <Drawer title="新建分析" size={560} open={creating} onClose={() => setCreating(false)}>
        <AnalysisCreateForms
          onCreated={analysis => {
            setCreating(false)
            selectAnalysis(analysis.id)
          }}
        />
      </Drawer>
    </>
  )
}
