import { PageHeader } from '@/components/page/page'
import NewsArticleForm from '@/components/newsArticleForm'
import { Button } from '@/components/ui/button'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

export const Route = createFileRoute('/_admin/website/news/new')({
  component: NewArticle,
})

function NewArticle() {
  const navigate = useNavigate()
  const back = () => navigate({ to: '/website/news' })
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Button variant="ghost" asChild className="mb-6 -ml-3">
        <Link to="/website/news">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to news
        </Link>
      </Button>
      <PageHeader
        title="New article"
        description="Create a story for the ATP website"
      />
      <div className="mt-8 rounded-xl border bg-card p-5 shadow-sm md:p-8">
        <NewsArticleForm onSaved={back} onCancel={back} />
      </div>
    </div>
  )
}
