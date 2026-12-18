import { useSyncExternalStore, type ComponentProps } from 'react'
import { ChevronLeft } from 'lucide-react'

function subscribe(change: () => void) {
  window.addEventListener('popstate', change)
  return () => window.removeEventListener('popstate', change)
}
export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname)

export function navigate(path: string, replace = false) {
  if (replace) window.history.replaceState(null, '', path)
  else window.history.pushState(null, '', path)
  window.dispatchEvent(new Event('popstate'))
  window.scrollTo(0, 0)
}

export function Link({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  return (
    <a
      {...props}
      href={href}
      onClick={(e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return
        e.preventDefault()
        navigate(href)
      }}
    />
  )
}

export function Back({ href = '/', children = 'Trang chủ' }: { href?: string; children?: string }) {
  return (
    <Link className="back" href={href}>
      <ChevronLeft size={18} /> {children}
    </Link>
  )
}
