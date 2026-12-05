'use client';

import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export type PasswordInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>;

/**
 * Reusable password input with an accessible Show/Hide eye toggle button.
 */
export function PasswordInput({ className = '', style, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="kpp-password-wrap">
      <input
        {...props}
        type={visible ? 'text' : 'password'}
        className={`kpp-input kpp-password-input ${className}`.trim()}
        style={style}
      />
      <button
        type="button"
        className="kpp-password-toggle"
        onClick={() => setVisible((prev) => !prev)}
        onMouseDown={(e) => e.preventDefault()}
        aria-label={visible ? 'Hide password' : 'Show password'}
        aria-pressed={visible}
        title={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
