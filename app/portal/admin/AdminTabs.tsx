import { SubNav } from '@/components/portal/ui'

export function AdminTabs({ active, inbox, feedback }: {
  active: 'inbox' | 'members' | 'feedback' | 'settings' | 'activity'; inbox?: number; feedback?: number
}) {
  return (
    <SubNav label="Control Panel" items={[
      { href: '/portal/admin', label: 'Inbox', active: active === 'inbox', count: inbox },
      { href: '/portal/admin/members', label: 'Members & roles', active: active === 'members' },
      { href: '/portal/admin/feedback', label: 'Website feedback', active: active === 'feedback', count: feedback },
      { href: '/portal/admin/settings', label: 'Settings', active: active === 'settings' },
      { href: '/portal/admin/activity', label: 'Activity', active: active === 'activity' },
    ]} />
  )
}
