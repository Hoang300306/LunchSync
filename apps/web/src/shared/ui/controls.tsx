import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, Check, Copy, ExternalLink, LoaderCircle, X } from 'lucide-react'

const formatter = new Intl.NumberFormat('vi-VN')
export const money = (value: string | bigint) => formatter.format(BigInt(value)) + ' ₫'
export const localDate = (date: string) =>
  new Intl.DateTimeFormat('vi-VN', { timeStyle: 'short', dateStyle: 'short' }).format(new Date(date))

export function localInput(date: string | number) {
  const time = new Date(date)
  return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function countdown(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60]
    .map((unit) => String(unit).padStart(2, '0'))
    .join(':')
}

export function ErrorNote({ error, retry }: { error?: string; retry?: () => void }) {
  if (!error) return null
  return (
    <div className="error" role="alert">
      <AlertCircle size={19} /> <span>{error}</span>
      {retry && (
        <button className="text-link" type="button" onClick={retry}>
          Thử lại
        </button>
      )}
    </div>
  )
}

export function Pending({ error, refresh }: { error?: string; refresh: () => void }) {
  if (error) return <ErrorNote error={error} retry={refresh} />
  return (
    <div role="status" className="pending">
      <LoaderCircle className="animate-spin" size={20} /> Đang tải…
    </div>
  )
}

export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
    >
      <div className="stack">
        <div className="spread">
          <h2 id={id}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Đóng hộp thoại" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function CurrencyInput({
  label,
  name,
  initial = '',
  required = true,
}: {
  label: string
  name: string
  initial?: string
  required?: boolean
}) {
  const [raw, setRaw] = useState(initial)
  return (
    <label>
      {label}
      <span className="currency">
        <input
          inputMode="numeric"
          placeholder="0"
          autoComplete="off"
          required={required}
          maxLength={25}
          value={raw && formatter.format(BigInt(raw))}
          onChange={(e) => setRaw(e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, ''))}
        />
        <span>₫</span>
      </span>
      <input type="hidden" name={name} value={raw || '0'} />
    </label>
  )
}

export function CopyButton({
  value,
  label = 'Sao chép',
  className = 'button soft',
}: {
  value: string
  label?: string
  className?: string
}) {
  const [copied, setCopied] = useState(false)
  const [manual, setManual] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(true)
    } catch {
      setManual(true)
    }
  }
  return (
    <>
      <button type="button" className={className} onClick={copy}>
        {copied ? (
          <>
            <Check /> Đã sao chép
          </>
        ) : (
          <>
            <Copy /> {label}
          </>
        )}
      </button>
      {manual && (
        <Dialog title="Sao chép thủ công" close={() => setManual(false)}>
          <textarea
            aria-label="Nội dung cần sao chép"
            rows={5}
            readOnly
            value={value}
            onFocus={(e) => e.target.select()}
          />
        </Dialog>
      )}
    </>
  )
}

export function MenuLink({ href }: { href?: string | null }) {
  if (!href || !/^https?:\/\//i.test(href)) return null
  return (
    <a className="text-link" href={href} target="_blank" rel="noopener noreferrer">
      Xem thực đơn <ExternalLink size={15} />
    </a>
  )
}
