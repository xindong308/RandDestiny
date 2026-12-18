/**
 * @file 分镜视频存储 key 测试
 * @description 验证分镜视频按生成任务与镜头序号分目录，镜头序号两位零填充，保证不同镜头隔离且目录可读。
 */
import { clipVideoStorageKey } from '../clips/video-clip-job.service'

describe('clipVideoStorageKey', () => {
  it('按生成任务与镜头序号分目录，序号两位零填充', () => {
    expect(clipVideoStorageKey('gen-1', 0, 'clip-a')).toBe(
      'video-studio/generations/gen-1/clips/shot-01/clip-a.mp4',
    )
    expect(clipVideoStorageKey('gen-1', 9, 'clip-b')).toBe(
      'video-studio/generations/gen-1/clips/shot-10/clip-b.mp4',
    )
  })
})