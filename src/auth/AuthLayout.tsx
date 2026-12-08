import { useId, useState } from 'react'
import type { InputHTMLAttributes, ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import Brand from '../brand/Brand'
import './auth.css'
import { publicUrl } from '../publicSite'

/** Split screen shared by sign-in, sign-up and password recovery. */
export function AuthLayout({ title, subtitle, children, footer, wide = false }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return (
    <main className="auth">
      <aside className="auth-aside">
        <a className="auth-brand" href={publicUrl()}><Brand /></a>
        <div className="auth-pitch">
          <p className="auth-kicker">The newsroom</p>
          <p className="auth-headline">Civic, political and court reporting for Kenya.</p>
        </div>
        <a className="auth-back" href={publicUrl()}>← Back to Katiba News</a>
      </aside>
      <section className="auth-main">
        <div className={`auth-panel${wide ? ' auth-panel-wide' : ''}`}>
          <h1>{title}</h1>
          {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          {children}
          {footer && <div className="auth-footer">{footer}</div>}
        </div>
      </section>
    </main>
  )
}

/** Writer / Editor switch. Each option is a real page, so it works as plain links. */
export function RoleSwitch({ current, hrefs }: { current: 'Writer' | 'Editor'; hrefs: { Writer: string; Editor: string } }) {
  return (
    <nav className="auth-switch" aria-label="Account type">
      {(['Writer', 'Editor'] as const).map(role => (
        <a key={role} href={hrefs[role]} aria-current={role === current ? 'page' : undefined}>{role}</a>
      ))}
    </nav>
  )
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }

export function Field({ label, hint, ...input }: FieldProps) {
  const id = useId()
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  )
}

export function PasswordField({ label, hint, ...input }: FieldProps) {
  const id = useId()
  const [visible, setVisible] = useState(false)
  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-password">
        <input id={id} type={visible ? 'text' : 'password'} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        <button type="button" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}>
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  )
}

export function FormError({ message }: { message: string }) {
  return message ? <p className="auth-error" role="alert">{message}</p> : null
}
