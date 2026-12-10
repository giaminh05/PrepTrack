import type { ReactNode } from 'react'

export default function PageHeading({ title, detail, actions, className = '' }: {
  title: string
  detail?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return <div className={'page-heading ' + className}>
    <div className="page-title">
      <h1>{title}</h1>
      {detail && <p className="page-detail">{detail}</p>}
    </div>
    {actions && <div className="page-actions">{actions}</div>}
  </div>
}
