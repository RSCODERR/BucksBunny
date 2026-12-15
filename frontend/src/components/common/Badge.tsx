import React from 'react';

type BadgeVariant = 'success' | 'warning' | 'error' | 'info' | 'neutral';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}

const variantStyles: Record<BadgeVariant, string> = {
  success: 'bg-[#EAF5EF] text-[#1B6E4A] border-[#D0E7DA]',
  warning: 'bg-[#FEF6EE] text-[#C26118] border-[#FDE68A]',
  error: 'bg-[#FDF2F2] text-[#C24141] border-[#F9D2D2]',
  info: 'bg-[#F0F4FA] text-[#2563EB] border-[#D4E2F5]',
  neutral: 'bg-[#EFF3F1] text-[#556159] border-[#E2E8E4]',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  children,
  className = '',
  icon,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border ${variantStyles[variant]} ${className}`}
    >
      {icon && <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">{icon}</span>}
      {children}
    </span>
  );
};
