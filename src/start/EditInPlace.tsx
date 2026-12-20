import { useState } from 'react';
import type { ComponentPropsWithoutRef } from 'react';
import { cx, Icon } from '../ui';

type EditInPlaceProps = {
  /** What is being edited, spoken: "Your name". */
  label: string;
  value: string;
  onChange(value: string): void;
  /** The control's hook; the field it turns into is `<hook>-input`. */
  hook: string;
  /** Where a tutorial points, as text or as a field. */
  tour?: string;
  className?: string;
  input?: Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'onChange'>;
};

/** Printed words with a pencil: a click turns them into a field, Enter or leaving it keeps what you typed. */
function EditInPlace({ label, value, onChange, hook, tour, className, input }: EditInPlaceProps) {
  const [editing, setEditing] = useState(false);
  // Enter hands the focus back to the words; leaving the field does not take it.
  const [refocus, setRefocus] = useState(false);
  if (editing) {
    return (
      <input
        aria-label={label}
        autoFocus
        {...input}
        data-tour={tour}
        data-wt={`${hook}-input`}
        className={cx('st-edit-i wt-on-paper', className)}
        value={value}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(event.currentTarget.value)}
        onBlur={() => setEditing(false)}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          // or the same key press would click the words it hands the focus to
          event.preventDefault();
          setRefocus(true);
          setEditing(false);
        }}
      />
    );
  }
  return (
    <button
      type="button"
      data-tour={tour}
      data-wt={hook}
      className={cx('st-edit', className)}
      aria-label={`${label}: ${value || '…'} (edit)`}
      autoFocus={refocus}
      onClick={() => {
        setRefocus(false);
        setEditing(true);
      }}
    >
      <span className="st-edit-t">{value || '…'}</span>
      <Icon name="pencil" size={14} />
    </button>
  );
}

export { EditInPlace };
