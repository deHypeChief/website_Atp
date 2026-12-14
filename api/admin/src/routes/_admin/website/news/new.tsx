import { PageHeader } from '@/components/page/page'
import NewsArticleForm from '@/components/newsArticleForm'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

export const Route = createFileRoute('/_admin/website/news/new')({
  component: NewArticle,
})

function NewArticle() {
  const navigate = useNavigate()
  const back = () => navigate({ to: '/website/news' })
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        back={{ to: '/website/news', label: 'News' }}
        title="New article"
        description="Create a story for the ATP website"
      />
      <div className="rounded-lg border bg-card p-5 md:p-8">
        <NewsArticleForm onSaved={back} onCancel={back} />
      </div>
    </div>
  )
}
