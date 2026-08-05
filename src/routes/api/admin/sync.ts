import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/api/admin/sync')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const { syncAllStaticData } = await import('@/lib/sync.server')
          const result = await syncAllStaticData()
          return Response.json({ success: true, result })
        } catch (e) {
          const error = e instanceof Error ? e.message : String(e)
          console.error('Sync failed:', error)
          return Response.json({ success: false, error }, { status: 500 })
        }
      },
    },
  },
})
