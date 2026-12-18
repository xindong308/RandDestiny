/**
 * @file “素材与脚本”标签页
 * @description 新建时展示完整创作表单，有任务时按双栏展示：任务信息在左侧辅助栏，脚本与提示词在右侧主栏；生成记录可切换当前任务。
 */
import { useRef } from 'react'
import { GenerationBrief } from './GenerationBrief'
import { GenerationForm } from './GenerationForm'
import { GenerationHistory } from './GenerationHistory'
import { GenerationPanel } from './GenerationPanel'

interface GenerateTabProps {
  generationId: string | undefined
  onOpenGeneration: (id: string) => void
  onNewGeneration: () => void
  onViewPublications: (renderId: string) => void
  onProduce: (generationId: string) => void
}

export function GenerateTab({
  generationId,
  onOpenGeneration,
  onNewGeneration,
  onViewPublications,
  onProduce,
}: GenerateTabProps): React.JSX.Element {
  const topRef = useRef<HTMLDivElement>(null)

  const openFromHistory = (id: string): void => {
    onOpenGeneration(id)
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="page-stack">
      <div ref={topRef} className="video-brief-start">
        {generationId ? (
          <div className="page-two-col">
            <aside className="page-col-aside">
              <GenerationBrief generationId={generationId} onNew={onNewGeneration} />
            </aside>
            <div>
              <GenerationPanel
                generationId={generationId}
                onViewPublications={onViewPublications}
                onProduce={onProduce}
              />
            </div>
          </div>
        ) : (
          <GenerationForm onCreated={generation => openFromHistory(generation.id)} />
        )}
      </div>
      <GenerationHistory selectedId={generationId} onOpen={openFromHistory} />
    </div>
  )
}
