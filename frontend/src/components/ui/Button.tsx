import React from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--color-sign-green)] hover:bg-[var(--color-sign-green-hover)] text-white border border-transparent',
  secondary:
    'bg-[var(--color-paper)] hover:bg-[var(--color-road)] text-[var(--color-asphalt)] border border-[var(--color-border)]',
  ghost:
    'bg-transparent hover:bg-[var(--color-road)] text-[var(--color-asphalt)] border border-transparent',
  danger:
    'bg-[var(--color-signal-red)] hover:bg-[var(--color-signal-red-hover)] text-white border border-transparent',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'px-3 py-1.5 text-xs',
  md: 'px-4 py-2 text-sm',
  lg: 'px-5 py-2.5 text-base',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  ...rest
}) => {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-medium rounded-[var(--radius-control)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      {...rest}
    >
      {icon}
      <span>{loading ? 'Working...' : children}</span>
    </button>
  );
};
