import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export interface SelectOption {
  value: string
  label: string
}

interface Props {
  label: string
  name?: string
  options: SelectOption[]
  value?: string
  defaultValue?: string
  placeholder?: string
  onChange?: (value: string) => void
}

// A native select cannot be rounded while it is open, so dropdowns in the app use this listbox.
// Pass `name` to submit the value with a surrounding <form>, or `value`/`onChange` to control it.
export function Select({ label, name, options, value, defaultValue, placeholder = '', onChange }: Props) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [inner, setInner] = useState(defaultValue ?? value ?? '')
  const rootRef = useRef<HTMLDivElement>(null)
  const current = value ?? inner
  const selected = options.find((option) => option.value === current)

  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointer)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onPointer)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  function pick(next: string) {
    if (value === undefined) setInner(next)
    onChange?.(next)
    setOpen(false)
  }

  return (
    <div className="select" ref={rootRef}>
      <span className="select-label" id={id + '-label'}>
        {label}
      </span>
      {name !== undefined && <input type="hidden" name={name} value={current} />}
      <button
        type="button"
        className="select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={id + '-label ' + id + '-value'}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            setOpen(true)
          }
        }}
      >
        <span id={id + '-value'} className={selected ? 'select-value' : 'select-value muted'}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div className="select-menu" role="listbox" aria-labelledby={id + '-label'}>
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              role="option"
              aria-selected={option.value === current}
              className={'select-option' + (option.value === current ? ' selected' : '')}
              onClick={() => pick(option.value)}
            >
              <span>{option.label}</span>
              {option.value === current && <Check aria-hidden="true" />}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
