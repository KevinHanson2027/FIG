import { isArchived } from '@/lib/archive'
import type { TaskKind, TaskStatus, TaskTeam } from '@/lib/types'

export const TASK_KINDS: Record<TaskKind, string> = {
  earnings_report: 'Earnings report',
  one_pager: 'One-pager',
  stock_pitch: 'Stock pitch',
  research: 'Research',
  presentation: 'Presentation',
  ppg_report: 'PPG report',
  other: 'Task',
}

/** The teams whose assignments are shown, and the kinds a new one can be. */
export const TASK_TEAMS: TaskTeam[] = isArchived('ppg') ? ['sector', 'general'] : ['sector', 'general', 'ppg']
export const NEW_TASK_KINDS = (Object.keys(TASK_KINDS) as TaskKind[]).filter(k => k !== 'ppg_report' || !isArchived('ppg'))

export const TASK_STATUS: Record<TaskStatus, { label: string; tone: 'gray' | 'blue' | 'amber' | 'green' }> = {
  todo: { label: 'To do', tone: 'gray' },
  in_progress: { label: 'In progress', tone: 'blue' },
  submitted: { label: 'Submitted', tone: 'amber' },
  done: { label: 'Done', tone: 'green' },
}
