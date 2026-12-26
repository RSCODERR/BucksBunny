import React, { useState } from 'react';
import {
  X,
  Bell,
  CheckCheck,
  Receipt,
  UserPlus,
  UserCheck,
  RefreshCw,
  Trash2,
  ArrowDownLeft,
  ChevronRight,
  Clock,
  AlertTriangle,
  PieChart,
} from 'lucide-react';
import { NotificationItem } from '../../services/notificationService';
import { useEscapeKey } from '../../utils/useEscapeKey';
import { NotificationDetailsModal } from './NotificationDetailsModal';

interface NotificationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  unreadCount: number;
  onMarkAsRead: (id: string) => Promise<void>;
  onMarkAllAsRead: () => Promise<void>;
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people' | 'budgets') => void;
}

export const NotificationsModal: React.FC<NotificationsModalProps> = ({
  isOpen,
  onClose,
  notifications,
  unreadCount,
  onMarkAsRead,
  onMarkAllAsRead,
  onNavigateToTab,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [isMarkingAll, setIsMarkingAll] = useState<boolean>(false);
  const [selectedNotificationForDetails, setSelectedNotificationForDetails] = useState<NotificationItem | null>(null);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const filteredList = notifications.filter((n) => {
    if (filter === 'unread') return !n.isRead;
    return true;
  });

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'expense_created':
        return <Receipt className="w-4 h-4 text-[#064E3B]" />;
      case 'expense_updated':
        return <RefreshCw className="w-4 h-4 text-[#2563EB]" />;
      case 'expense_deleted':
        return <Trash2 className="w-4 h-4 text-[#DC2626]" />;
      case 'repayment_recorded':
        return <ArrowDownLeft className="w-4 h-4 text-[#059669]" />;
      case 'friend_request_received':
        return <UserPlus className="w-4 h-4 text-[#064E3B]" />;
      case 'friend_request_accepted':
        return <UserCheck className="w-4 h-4 text-[#059669]" />;
      case 'budget_warning':
        return <PieChart className="w-4 h-4 text-[#C26118]" />;
      case 'budget_exceeded':
        return <AlertTriangle className="w-4 h-4 text-[#C24141]" />;
      default:
        return <Bell className="w-4 h-4 text-[#4B5563]" />;
    }
  };

  const formatRelativeTime = (isoString: string) => {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const handleNotificationClick = async (notif: NotificationItem) => {
    if (!notif.isRead) {
      await onMarkAsRead(notif.id);
    }
    setSelectedNotificationForDetails(notif);
  };

  const handleMarkAll = async () => {
    try {
      setIsMarkingAll(true);
      await onMarkAllAsRead();
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl border border-[#E2E8E4] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden animate-fade-in text-[#141C17]">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[#E2E8E4] bg-[#F8FAFC] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EAF7EE] flex items-center justify-center text-[#1B6E4A]">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#141C17]">Notifications</h3>
              <p className="text-xs text-[#556159]">
                Activity and updates from the last 24 hours
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAll}
                disabled={isMarkingAll}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1B6E4A] hover:bg-[#EAF7EE] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
            <button aria-label="Close"
              type="button"
              onClick={onClose}
              className="p-1.5 text-[#8A958E] hover:text-[#141C17] rounded-xl hover:bg-[#EFF3F1] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Filter bar */}
        <div className="px-5 py-2.5 bg-[#F8FAFC] border-b border-[#E2E8E4] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'bg-white border border-[#E2E8E4] text-[#556159] hover:bg-[#EFF3F1]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                filter === 'unread'
                  ? 'bg-[#18231E] text-white shadow-xs'
                  : 'bg-white border border-[#E2E8E4] text-[#556159] hover:bg-[#EFF3F1]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
          <span className="text-xs text-[#556159]">Auto-clears after 24h</span>
        </div>

        {/* Feed List */}
        <div className="flex-1 overflow-y-auto divide-y divide-[#EFF3F1] p-2">
          {filteredList.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-full bg-[#F8FAFC] border border-[#E2E8E4] flex items-center justify-center text-[#8A958E]">
                <Bell className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[#141C17]">
                {filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
              </p>
              <p className="text-xs text-[#556159] max-w-sm mx-auto">
                {filter === 'unread'
                  ? 'You are all caught up on your shared expenses and requests.'
                  : 'Relevant updates involving shared expenses, settlements, and friend requests appear here.'}
              </p>
            </div>
          ) : (
            filteredList.map((notif) => (
              <div
                key={notif.id}
                onClick={() => handleNotificationClick(notif)}
                className={`p-3.5 sm:p-4 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                  notif.isRead
                    ? 'hover:bg-[#F8FAFC]'
                    : 'bg-[#F8FAFC]/60 hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="w-8 h-8 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center shrink-0 mt-0.5 shadow-2xs">
                  {getNotificationIcon(notif.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs sm:text-sm font-bold text-[#141C17] truncate">
                      {notif.title}
                    </h4>
                    <span className="text-xs text-[#8A958E] whitespace-nowrap flex items-center gap-1 shrink-0">
                      <Clock className="w-3 h-3" />
                      {formatRelativeTime(notif.createdAt)}
                    </span>
                  </div>

                  <p className="text-xs text-[#556159] mt-1 leading-relaxed">
                    {notif.message}
                  </p>

                  <div className="flex items-center gap-2 mt-2">
                    {!notif.isRead && (
                      <span className="inline-block w-2 h-2 rounded-full bg-[#1B6E4A]" />
                    )}
                    <span className="tap-target text-xs font-semibold text-[#1B6E4A] flex items-center gap-0.5 hover:underline">
                      <span>View details</span>
                      <ChevronRight className="w-3 h-3" />
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Detail Preview Modal */}
      <NotificationDetailsModal
        isOpen={Boolean(selectedNotificationForDetails)}
        notification={selectedNotificationForDetails}
        onClose={() => setSelectedNotificationForDetails(null)}
        onNavigateToTab={(tab) => {
          setSelectedNotificationForDetails(null);
          onClose();
          onNavigateToTab?.(tab);
        }}
      />
    </div>
  );
};
