export type UiState =
  | 'loading'
  | 'ready'
  | 'empty'
  | 'filtered-empty'
  | 'stale'
  | 'partial'
  | 'error'
  | 'offline'
  | 'denied'
  | 'not-found'
  | 'unsupported'

export interface UiStateCopy {
  label: string
  message: string
  role: 'status' | 'alert'
}

export const UI_STATE_COPY: Record<UiState, UiStateCopy> = {
  loading: { label: '加载中', message: '正在取数据，稍等。', role: 'status' },
  ready: { label: '就绪', message: '内容已就绪。', role: 'status' },
  empty: { label: '还没有内容', message: '这一轮没有形成可展示的内容。', role: 'status' },
  'filtered-empty': {
    label: '筛选后为空',
    message: '当前筛选条件下没有结果，试试放宽条件。',
    role: 'status',
  },
  stale: {
    label: '数据过期',
    message: '最近一次成功抓取已经超过预期周期，内容可能不是最新的。',
    role: 'alert',
  },
  partial: {
    label: '部分可用',
    message: '部分来源失败，下面只展示已经拿到的内容。',
    role: 'status',
  },
  error: { label: '加载失败', message: '数据没能加载，请稍后重试。', role: 'alert' },
  offline: {
    label: '离线',
    message: '当前处于离线状态，展示的是上次缓存的内容。',
    role: 'status',
  },
  denied: {
    label: '无权限',
    message: '这个操作需要权限，当前没有。',
    role: 'alert',
  },
  'not-found': { label: '不存在', message: '要找的内容不存在或已经删除。', role: 'alert' },
  unsupported: {
    label: '不支持',
    message: '这个能力在当前部署里不可用。',
    role: 'status',
  },
}

export function isBlockingState(state: UiState): boolean {
  return state === 'error' || state === 'denied' || state === 'not-found'
}
