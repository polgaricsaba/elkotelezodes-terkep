'use client'
import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

/** Jelszómező mutatás/elrejtés kapcsolóval. */
export function PasswordInput({
  value,
  onChange,
  placeholder = '••••••••',
  autoFocus,
  autoComplete = 'current-password',
  id,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  autoFocus?: boolean
  autoComplete?: string
  id?: string
}) {
  const [shown, setShown] = useState(false)

  return (
    <div className="relative">
      <input
        id={id}
        type={shown ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus={autoFocus}
        autoComplete={autoComplete}
        required
        className="w-full rounded-lg border border-line bg-surface pl-3.5 pr-11 py-3 text-[15px] text-ink outline-none focus:border-wheat"
      />
      <button
        type="button"
        onClick={() => setShown((s) => !s)}
        // A gomb nem submitel, és nem is fókuszcsapda: tabbal átugorható,
        // de képernyőolvasó számára is egyértelmű, mit csinál.
        aria-label={shown ? 'Jelszó elrejtése' : 'Jelszó mutatása'}
        className="absolute right-1 top-1/2 -translate-y-1/2 p-2.5 text-muted hover:text-wheat transition-colors"
      >
        {shown ? <EyeOff size={17} /> : <Eye size={17} />}
      </button>
    </div>
  )
}
