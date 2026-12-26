import React from 'react';
import { formatRupees } from '../../utils/money';
import { useEscapeKey } from '../../utils/useEscapeKey';
import {
  X,
  Receipt,
  UserPlus,
  UserCheck,
  RefreshCw,
  Trash2,
  ArrowDownLeft,
  Bell,
  Clock,
  User,
  ArrowRight,
  Info,
  AlertTriangle,
  PieChart,
} from 'lucide-react';
import { NotificationItem } from '../../services/notificationService';

interface NotificationDetailsModalProps {
  isOpen: boolean;
  notification: NotificationItem | null;
  onClose: () => void;
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people' | 'budgets') => void;
}

export const NotificationDetailsModal: React.FC<NotificationDetailsModalProps> = ({
  isOpen,
  notification,
  onClose,
  onNavigateToTab,
}) => {
  useEscapeKey(isOpen, onClose);

  if (!isOpen || !notification) return null;

  const notif = notification;

  const getTypeBadge = (type: string) => {
    switch (type) {
      case 'expense_created':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E8F3EE] text-[#064E3B] text-xs font-bold border border-[#A7D7B9]">
            <Receipt className="w-3.5 h-3.5 text-[#064E3B]" />
            <span>Shared Expense</span>
          </span>
        );
      case 'expense_updated':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-xs font-bold border border-[#BFDBFE]">
            <RefreshCw className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>Expense Updated</span>
          </span>
        );
      case 'expense_deleted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FDF2F2] text-[#DC2626] text-xs font-bold border border-[#FECACA]">
            <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
            <span>Expense Removed</span>
          </span>
        );
      case 'repayment_recorded':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ECFDF5] text-[#059669] text-xs font-bold border border-[#A7F3D0]">
            <ArrowDownLeft className="w-3.5 h-3.5 text-[#059669]" />
            <span>Repayment Recorded</span>
          </span>
        );
      case 'friend_request_received':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#E8F3EE] text-[#064E3B] text-xs font-bold border border-[#A7D7B9]">
            <UserPlus className="w-3.5 h-3.5 text-[#064E3B]" />
            <span>Incoming Friend Request</span>
          </span>
        );
      case 'friend_request_accepted':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#ECFDF5] text-[#059669] text-xs font-bold border border-[#A7F3D0]">
            <UserCheck className="w-3.5 h-3.5 text-[#059669]" />
            <span>Friend Request Accepted</span>
          </span>
        );
      case 'budget_warning':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF6EE] text-[#C26118] text-xs font-bold border border-[#FDE68A]">
            <PieChart className="w-3.5 h-3.5 text-[#C26118]" />
            <span>Budget Approaching Limit</span>
          </span>
        );
      case 'budget_exceeded':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FDF2F2] text-[#C24141] text-xs font-bold border border-[#F9D2D2]">
            <AlertTriangle className="w-3.5 h-3.5 text-[#C24141]" />
            <span>Budget Limit Exceeded</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#F1F5F9] text-[#475569] text-xs font-bold border border-[#CBD5E1]">
            <Bell className="w-3.5 h-3.5 text-[#475569]" />
            <span>Notification</span>
          </span>
        );
    }
  };

  const formattedDate = new Date(notif.createdAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });

  const actorDisplayName = notif.actor ? notif.actor.name || notif.actor.username : null;
  const shareInPaise = notif.data?.shareInPaise || notif.data?.previousShareInPaise;
  const shareFormatted = typeof shareInPaise === 'number' ? `${formatRupees(shareInPaise / 100)}` : null;

  const handleAction = () => {
    onClose();
    if (notif.type === 'friend_request_received' || notif.type === 'friend_request_accepted') {
      onNavigateToTab?.('people');
    } else if (notif.type === 'budget_warning' || notif.type === 'budget_exceeded') {
      onNavigateToTab?.('budgets');
    }
  };

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl border border-[#E2E8E4] w-full max-w-lg overflow-hidden animate-fade-in flex flex-col text-[#141C17]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-between">
          <div className="flex items-center gap-2">
            {getTypeBadge(notif.type)}
          </div>
          <button aria-label="Close"
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#8A958E] hover:text-[#141C17] hover:bg-[#EFF3F1] rounded-xl transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-[#141C17]">
              {notif.title}
            </h3>
            <p className="text-xs text-[#556159] flex items-center gap-1.5 mt-1">
              <Clock className="w-3.5 h-3.5 text-[#8A958E]" />
              <span>Received {formattedDate}</span>
            </p>
          </div>

          {/* Description Card */}
          <div className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl text-xs sm:text-sm text-[#141C17] leading-relaxed">
            {notif.message}
          </div>

          {/* Contextual Details Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {actorDisplayName && (
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-1">
                <span className="text-xs font-semibold text-[#556159] flex items-center gap-1">
                  <User className="w-3 h-3 text-[#8A958E]" />
                  <span>Initiated by</span>
                </span>
                <p className="font-bold text-[#141C17]">
                  {actorDisplayName} {notif.actor?.username ? `(@${notif.actor.username})` : ''}
                </p>
              </div>
            )}

            {shareFormatted && (
              <div className="p-3 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl space-y-1">
                <span className="text-xs font-semibold text-[#556159] flex items-center gap-1">
                  <Receipt className="w-3 h-3 text-[#8A958E]" />
                  <span>Your Share</span>
                </span>
                <p className="font-bold font-mono text-[#1B6E4A] text-sm">
                  {shareFormatted}
                </p>
              </div>
            )}
          </div>

          {/* Deleted Item Notice */}
          {notif.type === 'expense_deleted' && (
            <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#C24141] flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 text-[#C24141] mt-0.5" />
              <span>
                This shared expense was removed by the creator.
              </span>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 border-t border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-[#EFF3F1] text-[#556159] hover:text-[#141C17] border border-[#E2E8E4] text-xs font-semibold rounded-xl transition-colors cursor-pointer shadow-xs"
          >
            Close
          </button>

          {(notif.type === 'friend_request_received' || notif.type === 'friend_request_accepted') && (
            <button
              type="button"
              onClick={handleAction}
              className="px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <span>Go to Friend Requests</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}

          {(notif.type === 'budget_warning' || notif.type === 'budget_exceeded') && (
            <button
              type="button"
              onClick={handleAction}
              className="px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
            >
              <span>Review Budgets</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
