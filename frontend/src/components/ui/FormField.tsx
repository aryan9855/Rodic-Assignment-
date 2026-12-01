import React from 'react';

interface FieldWrapperProps {
  label: string;
  htmlFor?: string;
  helper?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

export const FieldWrapper: React.FC<FieldWrapperProps> = ({
  label,
  htmlFor,
  helper,
  error,
  required,
  children,
}) => (
  <div className="space-y-1.5">
    <label htmlFor={htmlFor} className="block text-sm font-medium text-[var(--color-asphalt)]">
      {label}
      {required && <span className="text-[var(--color-signal-red)] ml-1" aria-hidden="true">*</span>}
    </label>
    {children}
    {error ? (
      <p className="text-xs text-[var(--color-signal-red)] font-medium" role="alert">
        {error}
      </p>
    ) : helper ? (
      <p className="text-xs text-[var(--color-muted)]">{helper}</p>
    ) : null}
  </div>
);

const controlBase =
  'w-full px-3 py-2 text-sm bg-[var(--color-paper)] text-[var(--color-asphalt)] border rounded-[var(--radius-control)] transition-colors placeholder:text-[var(--color-muted)] disabled:bg-[var(--color-road)] disabled:cursor-not-allowed';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helper?: string;
  error?: string;
}

export const Input: React.FC<InputProps> = ({ label, helper, error, id, required, className = '', ...rest }) => {
  const fieldId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
  const borderClass = error ? 'border-[var(--color-signal-red)]' : 'border-[var(--color-border)]';
  const el = (
    <input
      id={fieldId}
      required={required}
      aria-invalid={!!error}
      className={`${controlBase} ${borderClass} ${className}`}
      {...rest}
    />
  );
  if (!label) return el;
  return (
    <FieldWrapper label={label} htmlFor={fieldId} helper={helper} error={error} required={required}>
      {el}
    </FieldWrapper>
  );
};

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  helper?: string;
  error?: string;
}

export const Select: React.FC<SelectProps> = ({ label, helper, error, id, required, className = '', children, ...rest }) => {
  const fieldId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
  const borderClass = error ? 'border-[var(--color-signal-red)]' : 'border-[var(--color-border)]';
  const el = (
    <select
      id={fieldId}
      required={required}
      aria-invalid={!!error}
      className={`${controlBase} ${borderClass} ${className}`}
      {...rest}
    >
      {children}
    </select>
  );
  if (!label) return el;
  return (
    <FieldWrapper label={label} htmlFor={fieldId} helper={helper} error={error} required={required}>
      {el}
    </FieldWrapper>
  );
};

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  helper?: string;
  error?: string;
}

export const Textarea: React.FC<TextareaProps> = ({ label, helper, error, id, required, className = '', ...rest }) => {
  const fieldId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);
  const borderClass = error ? 'border-[var(--color-signal-red)]' : 'border-[var(--color-border)]';
  const el = (
    <textarea
      id={fieldId}
      required={required}
      aria-invalid={!!error}
      className={`${controlBase} ${borderClass} ${className}`}
      {...rest}
    />
  );
  if (!label) return el;
  return (
    <FieldWrapper label={label} htmlFor={fieldId} helper={helper} error={error} required={required}>
      {el}
    </FieldWrapper>
  );
};
