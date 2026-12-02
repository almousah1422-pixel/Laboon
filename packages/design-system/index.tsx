import { createContext, useContext, useEffect, useId, useRef, type ComponentPropsWithRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';
import { brand } from './brand';
export type Tone = 'neutral' | 'success' | 'error' | 'info';
export type ButtonVariant = 'primary' | 'secondary' | 'quiet';
export function Wordmark() {
  return brand.logoUrl ? <img className="ds-logo" src={brand.logoUrl} alt={brand.logoAlt}/> : <span className="ds-wordmark">{brand.name}</span>;
}
export function BrandSymbol({ className = '' }: { className?: string }) {
  return <img className={`ds-brand-symbol ${className}`} src="/brand/laboon-symbol.png" alt="" aria-hidden="true" decoding="async"/>;
}
export const LoadingLogoContext=createContext<string|null>(null);
function LoadingMark({ className = '' }: { className?: string }) {
  const platformLogo=useContext(LoadingLogoContext);
  return <img className={`ds-loading-mark ${className}`} src={platformLogo||"/brand/laboon-symbol.png"} alt="" aria-hidden="true" decoding="async"/>;
}
export type BrandIconName = 'add';
export function BrandIcon({ name, className = '' }: { name: BrandIconName; className?: string }) {
  return <img className={`ds-brand-icon ${className}`} src={`/brand/icon-${name}.png`} alt="" aria-hidden="true" decoding="async"/>;
}
export function Button({ children, variant = 'primary', busy = false, className = '', disabled, type = 'button', ...props }: ComponentPropsWithRef<'button'> & { variant?: ButtonVariant; busy?: boolean }) {
  return <button {...props} type={type} className={`ds-button ds-button--${variant} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined}>{busy && <LoadingMark className="ds-button__loading-mark"/>}{children}</button>;
}
export function LinkButton({ children, variant = 'primary', className = '', ...props }: LinkProps & { variant?: ButtonVariant }) {
  return <Link {...props} className={`ds-button ds-button--${variant} ${className}`}>{children}</Link>;
}
export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: Tone }) {
  return <span className={`ds-badge ds-badge--${tone}`}>{children}</span>;
}
export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`ds-card ${className}`}>{children}</div>;
}
export function TextField({ label, hint, error, id, className = '', ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const generatedId = useId();
  const fieldId = id || generatedId;
  const description = [hint && `${fieldId}-hint`, error && `${fieldId}-error`, props['aria-describedby']].filter(Boolean).join(' ') || undefined;
  return <div className={`ds-field ${className}`}><label htmlFor={fieldId}>{label}{props.required && <span className="ds-required"> (مطلوب)</span>}</label><input {...props} id={fieldId} aria-invalid={error ? true : props['aria-invalid']} aria-describedby={description}/>{hint && <p id={`${fieldId}-hint`} className="ds-field__hint">{hint}</p>}{error && <p id={`${fieldId}-error`} className="ds-field__error" role="alert">{error}</p>}</div>;
}
export function Alert({ children, title, tone = 'info' }: { children: ReactNode; title?: string; tone?: Tone }) {
  return <div className={`ds-alert ds-alert--${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{title && <strong>{title}</strong>}<div>{children}</div></div>;
}
export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="ds-empty"><BrandIcon name="add" className="ds-empty__symbol"/><h2>{title}</h2><p>{children}</p>{action}</div>;
}
export function LoadingState({ label = 'جارٍ التحميل…' }: { label?: string }) {
  const platformLogo=useContext(LoadingLogoContext);
  return <div className={`ds-loading${platformLogo?' ds-loading--platform':''}`} role="status"><LoadingMark/>{!platformLogo&&<span>{label}</span>}</div>;
}
export function Dialog({ open, title, children, onClose }: { open: boolean; title: string; children: ReactNode; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && dialog && !dialog.open) {
      const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
      return () => { dialog.close(); opener?.focus(); };
    }
    if (!open && dialog?.open) dialog.close();
  }, [open]);
  return <dialog ref={dialogRef} className="ds-dialog" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}><div className="ds-dialog__header"><h2 id={titleId}>{title}</h2><Button variant="quiet" onClick={onClose} aria-label="إغلاق النافذة">×</Button></div><div>{children}</div></dialog>;
}
