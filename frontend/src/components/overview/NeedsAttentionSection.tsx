import React, { useState, useEffect, useCallback } from 'react';
import {
  UserPlus,
  Bell,
  ChevronRight,
  Clock,
  ArrowRight,
} from 'lucide-react';
import {
  notificationService,
  AttentionItem,
} from '../../services/notificationService';

interface NeedsAttentionSectionProps {
  onNavigateToTab?: (tab: 'overview' | 'transactions' | 'debts' | 'people') => void;
  refreshTrigger?: number;
}

export const NeedsAttentionSection: React.FC<NeedsAttentionSectionProps> = ({
  onNavigateToTab,
  refreshTrigger = 0,
}) => {
  const [items, setItems] = useState<AttentionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchAttentionItems = useCallback(async () => {
    try {
      const res = await notificationService.getAttentionItems();
      if (res.data?.items) {
        setItems(res.data.items);
      }
    } catch {
      // Quiet failure, section will remain hidden if data cannot be fetched
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAttentionItems();
  }, [fetchAttentionItems, refreshTrigger]);

  // Hide the section entirely if loading or no actionable items exist
  if (isLoading || items.length === 0) {
    return null;
  }

  const handleAction = (item: AttentionItem) => {
    if (item.type === 'friend_request') {
      onNavigateToTab?.('people');
    }
  };

  const formatRelativeTime = (isoString: string) => {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMins = Math.floor(diffMs / (1000 * 60));
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${Math.floor(diffHours / 24)}d ago`;
  };

  return (
    <div className="bg-white border border-[#E2E8E4] rounded-2xl p-5 shadow-xs space-y-3.5 hover:border-[#CBD5D0] transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-[#1B6E4A] animate-pulse" />
          <h3 className="text-xs sm:text-sm font-bold text-[#141C17] uppercase tracking-wider">
            Needs Your Attention
          </h3>
          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-[#EAF7EE] text-[#1B6E4A] border border-[#CDEED6]">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
        </div>

        {items.length > 2 && (
          <button
            type="button"
            onClick={() => onNavigateToTab?.('people')}
            className="text-xs font-semibold text-[#1B6E4A] hover:underline flex items-center gap-0.5 cursor-pointer"
          >
            <span>View all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Compact List of Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        {items.slice(0, 4).map((item) => (
          <div
            key={item.id}
            className="p-3.5 bg-[#F8FAFC] border border-[#E2E8E4] rounded-xl flex items-start justify-between gap-3 hover:border-[#CBD5D0] transition-colors"
          >
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-white border border-[#E2E8E4] flex items-center justify-center shrink-0 shadow-2xs">
                {item.type === 'friend_request' ? (
                  <UserPlus className="w-4 h-4 text-[#1B6E4A]" />
                ) : (
                  <Bell className="w-4 h-4 text-[#D97706]" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#141C17] truncate">
                  {item.title}
                </p>
                <p className="text-[11px] text-[#556159] mt-0.5 line-clamp-2">
                  {item.message}
                </p>
                <div className="flex items-center gap-1 mt-1 text-[10px] text-[#8C9890]">
                  <Clock className="w-3 h-3" />
                  <span>{formatRelativeTime(item.date)}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleAction(item)}
              className="px-2.5 py-1.5 bg-white hover:bg-[#EFF3F1] border border-[#E2E8E4] text-[#1B6E4A] text-[11px] font-semibold rounded-lg shrink-0 transition-colors cursor-pointer flex items-center gap-1 shadow-2xs"
            >
              <span>{item.actionLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
