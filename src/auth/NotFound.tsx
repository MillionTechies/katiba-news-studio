import { AuthLayout } from './AuthLayout'
import { publicUrl } from '../publicSite'

/** Any path the studio does not serve, e.g. a reader link opened on the studio by mistake. */
export default function NotFound() {
  return (
    <AuthLayout title="Page not found" subtitle="This page is not part of the Katiba News studio.">
      <p className="auth-subtitle">
        <a href="/">Go to staff sign-in</a> or <a href={publicUrl()}>read Katiba News</a>.
      </p>
    </AuthLayout>
  )
}
