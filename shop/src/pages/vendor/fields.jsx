import { Children, cloneElement, isValidElement, useEffect, useId, useRef, useState } from 'react'
import { Icon } from '@iconify/react'

/**
 * One form field: the label on top, the input, then any hint, all tied together for screen readers.
 * `wide` makes it span both columns of a VdGrid2; `optional` adds "(optional)" to the label.
 */
export function Field({ label, hint, optional, wide, children }) {
  const id = useId()
  const hintId = hint ? `${id}-hint` : undefined
  const child = Children.only(children)
  const control = isValidElement(child) ? cloneElement(child, { id, 'aria-describedby': hintId }) : child
  return <div className={`VdField${wide ? ' wide' : ''}`}>
    <label htmlFor={id}>{label}{optional && <small> (optional)</small>}</label>
    {control}
    {hint && <small className="VdHint" id={hintId}>{hint}</small>}
  </div>
}

/** A password box with an eye button that shows or hides what was typed. */
export function PasswordInput({ id, 'aria-describedby': describedBy, ...props }) {
  const [shown, setShown] = useState(false)
  const ref = useRef(null)
  // Hide it again when the form is sent, so browsers still offer to save the password.
  useEffect(() => {
    const form = ref.current?.form
    if (!form) return
    const hide = () => setShown(false)
    form.addEventListener('submit', hide)
    return () => form.removeEventListener('submit', hide)
  }, [])
  return <div className="VdPw">
    <input ref={ref} id={id} aria-describedby={describedBy} {...props} type={shown ? 'text' : 'password'} autoCapitalize="off" autoCorrect="off" spellCheck={false} />
    <button type="button" onClick={() => setShown(s => !s)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} aria-controls={id}>
      <Icon icon={shown ? 'solar:eye-closed-linear' : 'solar:eye-linear'} aria-hidden="true" />
    </button>
  </div>
}

/** A titled group of fields. */
export function Group({ title, note, children }) {
  return <fieldset className="VdGroup">
    <legend>{title}</legend>
    {note && <p className="VdMuted">{note}</p>}
    <div className="VdGrid2">{children}</div>
  </fieldset>
}
