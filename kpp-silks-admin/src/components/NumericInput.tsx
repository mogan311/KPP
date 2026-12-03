'use client';

import { useEffect, useRef, useState } from 'react';

type NumericInputProps = {
  value: number;
  onChange: (value: number) => void;
  allowDecimal?: boolean;
  min?: number;
  max?: number;
  placeholder?: string;
  required?: boolean;
  className?: string;
  style?: React.CSSProperties;
  id?: string;
  name?: string;
  disabled?: boolean;
};

/**
 * Text-backed numeric input so users can freely clear/type numbers
 * without browser spinner arrows or leading-zero snap-back.
 */
export function NumericInput({
  value,
  onChange,
  allowDecimal = false,
  min,
  max,
  placeholder = '0',
  required = false,
  className = 'kpp-input',
  style,
  id,
  name,
  disabled = false
}: NumericInputProps) {
  const [text, setText] = useState<string>(() => (Number.isFinite(value) ? String(value) : ''));
  const lastEmitted = useRef<number>(value);

  useEffect(() => {
    if (value !== lastEmitted.current) {
      lastEmitted.current = value;
      setText(Number.isFinite(value) ? String(value) : '');
    }
  }, [value]);

  const sanitize = (raw: string): string => {
    const cleaned = raw.replace(allowDecimal ? /[^0-9.]/g : /[^0-9]/g, '');
    if (!allowDecimal) return cleaned;
    const dotIdx = cleaned.indexOf('.');
    if (dotIdx === -1) return cleaned;
    return cleaned.slice(0, dotIdx + 1) + cleaned.slice(dotIdx + 1).replace(/\./g, '');
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let next = sanitize(e.target.value);
    if (next === '' || next === '.') {
      lastEmitted.current = 0;
      setText(next);
      onChange(0);
      return;
    }

    let num = Number(next);
    if (!Number.isFinite(num)) return;

    if (max !== undefined && num > max) {
      num = max;
      next = String(max);
    }

    lastEmitted.current = num;
    setText(next);
    onChange(num);
  };

  const handleBlur = () => {
    if (text === '' || text === '.') {
      if (required) {
        setText('');
        return;
      }
      const fallback = min !== undefined && min > 0 ? min : 0;
      lastEmitted.current = fallback;
      setText(String(fallback));
      onChange(fallback);
      return;
    }

    let num = Number(text);
    if (!Number.isFinite(num)) num = 0;
    if (min !== undefined && num < min) num = min;
    if (max !== undefined && num > max) num = max;
    lastEmitted.current = num;
    setText(String(num));
    onChange(num);
  };

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      className={className}
      style={style}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      value={text}
      onFocus={(e) => {
        if (e.currentTarget.value === '0') {
          e.currentTarget.select();
        }
      }}
      onChange={handleChange}
      onBlur={handleBlur}
    />
  );
}
