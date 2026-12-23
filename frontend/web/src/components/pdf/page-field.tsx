'use client';

import type { Field } from '@/lib/pdf-fields';

const box =
  'rounded-none border border-accent/40 bg-white/80 text-gray-900 focus:border-accent focus:outline-hidden focus:ring-2 focus:ring-accent/30 disabled:border-transparent disabled:bg-white disabled:opacity-100';

/** A field of the PDF's own form, as an input over the page. */
export function PageField({
  field,
  scale,
  value,
  disabled,
  onChange,
  onFocus,
}: {
  field: Field;
  /** Pixels for each point. */
  scale: number;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
}) {
  const { kind, name, label, option = '' } = field;
  const place = { left: field.left * scale, top: field.top * scale };
  const shared = {
    'aria-label': label,
    disabled: disabled || field.isReadOnly,
    onFocus,
  };

  if (kind === 'check' || kind === 'radio') {
    return (
      <input
        {...shared}
        checked={value !== '' && value === option}
        className="absolute accent-gray-900"
        name={kind === 'radio' ? `field-${name}` : undefined}
        style={{
          ...place,
          width: field.width * scale,
          height: field.height * scale,
        }}
        type={kind === 'radio' ? 'radio' : 'checkbox'}
        onChange={(event) => onChange(event.target.checked ? option : '')}
      />
    );
  }

  // Drawn at 16px and then made smaller: an iPhone zooms in on smaller text
  const letters = Math.min(12, field.height * 0.7) * scale;
  const shrink = letters / 16;
  const style = {
    ...place,
    width: (field.width * scale) / shrink,
    height: (field.height * scale) / shrink,
    transform: `scale(${shrink})`,
  };
  const className = `absolute origin-top-left px-1 text-base ${box}`;

  if (kind === 'choice') {
    return (
      <select
        {...shared}
        className={className}
        style={style}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" />
        {field.value &&
          !field.options?.some((item) => item.value === field.value) && (
            <option value={field.value}>{field.value}</option>
          )}
        {field.options?.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </select>
    );
  }

  const Tag = field.isMultiline ? 'textarea' : 'input';

  return (
    <Tag
      {...shared}
      autoComplete="off"
      className={`resize-none ${className}`}
      maxLength={field.maxLength}
      style={style}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
