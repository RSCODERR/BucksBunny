import React from 'react';

type StatusType = 'online' | 'offline' | 'loading' | 'warning';

interface StatusIndicatorProps {
  status: StatusType;
  label?: string;
  className?: string;
}

const statusColors: Record<StatusType, string> = {
  online: 'bg-[#1B6E4A]',
  offline: 'bg-[#C24141]',
  loading: 'bg-[#C26118] animate-pulse',
  warning: 'bg-[#C26118]',
};

export const StatusIndicator: React.FC<StatusIndicatorProps> = ({
  status,
  label,
  className = '',
}) => {
  const dotColor = statusColors[status];

  return (
    <div className={`inline-flex items-center gap-2 ${className}`}>
      <span className={`inline-block h-2 w-2 rounded-full ${dotColor}`} />
      {label && <span className="text-xs font-medium text-[#556159]">{label}</span>}
    </div>
  );
};
