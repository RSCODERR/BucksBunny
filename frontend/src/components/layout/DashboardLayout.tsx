import React, { useState, useMemo } from 'react';
import {
  LayoutGrid,
  Receipt,
  ArrowLeftRight,
  Users,
  PieChart,
  TrendingUp,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
  Search,
} from 'lucide-react';
import { AuthUserData } from '../../services/authService';
import { NotificationBell } from '../notifications/NotificationBell';

export type DashboardTab =
  | 'overview'
  | 'transactions'
  | 'debts'
  | 'people'
  | 'budgets'
  | 'insights'
  | 'settings';

interface DashboardLayoutProps {
  currentUser: AuthUserData | null;
  activeTab: DashboardTab;
  onTabChange: (tab: DashboardTab) => void;
  onOpenAddExpense: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  currentUser,
  activeTab,
  onTabChange,
  onOpenAddExpense,
  onSignOut,
  children,
}) => {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: DashboardTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
    badgeColor?: string;
  }> = [
    { id: 'overview', label: 'Dashboard', icon: LayoutGrid },
    { id: 'transactions', label: 'Transactions', icon: Receipt },
    { id: 'debts', label: 'Debts & Dues', icon: ArrowLeftRight },
    { id: 'people', label: 'Friends', icon: Users },
    { id: 'budgets', label: 'Budgets', icon: PieChart },
    { id: 'insights', label: 'Insights', icon: TrendingUp },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const getInitials = (name?: string, email?: string) => {
    if (name && name.trim()) {
      const parts = name.trim().split(' ');
      if (parts.length >= 2) {
        return (parts[0][0] + parts[1][0]).toUpperCase();
      }
      return name.slice(0, 2).toUpperCase();
    }
    if (email && email.trim()) {
      return email.slice(0, 2).toUpperCase();
    }
    return 'BB';
  };

  const displayName = useMemo(() => {
    if (currentUser?.username) {
      const first = currentUser.username.trim().split(' ')[0];
      return first.charAt(0).toUpperCase() + first.slice(1);
    }
    if (currentUser?.email) {
      const prefix = currentUser.email.split('@')[0];
      return prefix.charAt(0).toUpperCase() + prefix.slice(1);
    }
    return 'Friend';
  }, [currentUser]);

  const formattedDate = useMemo(() => {
    const now = new Date();
    return now.toLocaleDateString('en-US', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
  }, []);

  return (
    <div className="min-h-screen bg-[#F6F8F7] flex flex-col md:flex-row text-[#141C17]">
      {/* Mobile Top Navigation */}
      <header className="md:hidden flex items-center justify-between px-4 py-3 bg-white border-b border-[#E2E8E4] sticky top-0 z-30">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#141C17] flex items-center justify-center p-1.5 shadow-2xs">
            <img src="/logo.png" alt="BucksBunny" className="w-full h-full object-contain" />
          </div>
          <span className="font-bold text-base tracking-tight text-[#141C17]">BucksBunny</span>
        </div>
        <div className="flex items-center gap-2">
          <NotificationBell onNavigateToTab={onTabChange} />
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className="p-2 text-[#556159] hover:text-[#141C17] rounded-xl border border-[#E2E8E4] bg-white cursor-pointer"
            aria-label="Toggle menu"
          >
            {isMobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
          <div className="w-8 h-8 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-xs font-bold text-[#1B6E4A]">
            {getInitials(currentUser?.username, currentUser?.email)}
          </div>
        </div>
      </header>

      {/* Mobile Drawer Backdrop Overlay */}
      {isMobileMenuOpen && (
        <div
          role="presentation"
          onClick={() => setIsMobileMenuOpen(false)}
          className="fixed inset-0 bg-black/30 z-40 md:hidden backdrop-blur-[2px] transition-opacity"
        />
      )}

      {/* Sidebar for Desktop & Mobile Drawer */}
      <aside
        className={`fixed md:sticky top-0 left-0 h-screen z-50 md:z-20 w-64 bg-white border-r border-[#E2E8E4] flex flex-col justify-between transition-transform duration-200 ease-in-out md:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex-1 flex flex-col overflow-y-auto">
          {/* Logo & Subtitle */}
          <div className="p-5 border-b border-[#EDF1EF]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#141C17] flex items-center justify-center p-1.5 shadow-xs shrink-0">
                <img
                  src="/logo.png"
                  alt="BucksBunny Logo"
                  className="w-full h-full object-contain"
                />
              </div>
              <div>
                <h1 className="font-extrabold text-base text-[#141C17] leading-tight tracking-tight">
                  BucksBunny
                </h1>
                <p className="text-[11px] text-[#7A867E] font-medium">your money companion</p>
              </div>
            </div>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onTabChange(item.id);
                    setIsMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all cursor-pointer text-left ${
                    isActive
                      ? 'bg-[#18231E] text-white shadow-xs'
                      : 'text-[#556159] hover:bg-[#EFF3F1] hover:text-[#18231E]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-white' : 'text-[#7A867E]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        item.badgeColor || 'bg-[#EAF7EE] text-[#1B6E4A]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Profile and Sign Out Footer */}
        <div className="p-3 border-t border-[#E2E8E4] bg-white">
          <div className="flex items-center justify-between p-2 rounded-xl hover:bg-[#F8FAF9] transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center text-xs font-bold text-[#1B6E4A] shrink-0">
                {getInitials(currentUser?.username, currentUser?.email)}
              </div>
              <div className="min-w-0 truncate">
                <p className="text-xs font-bold text-[#141C17] truncate">
                  {currentUser?.username || 'Personal Ledger'}
                </p>
                <p className="text-[11px] text-[#7A867E] truncate">
                  {currentUser?.email || ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              title="Sign Out"
              className="p-1.5 text-[#7A867E] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded-lg transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0 pb-20 md:pb-6">
        {/* Top Header Bar (Desktop >= md, matches UXpilot reference) */}
        <header className="hidden md:flex h-20 bg-[#F6F8F7] px-6 lg:px-8 items-center justify-between sticky top-0 z-20 border-b border-[#E2E8E4]/60 backdrop-blur-md">
          {/* Greeting Area */}
          <div>
            <p className="text-xs font-medium text-[#7A867E]">
              {formattedDate}
            </p>
            <h2 className="text-lg lg:text-xl font-extrabold text-[#141C17] tracking-tight">
              Hey {displayName}, you're doing well this month! 🐰
            </h2>
          </div>

          {/* Right Header Actions */}
          <div className="flex items-center gap-3">
            {/* Search Pill */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#7A867E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Find in ledger or friends..."
                onClick={() => onTabChange('transactions')}
                readOnly
                className="pl-8 pr-4 py-2 bg-white border border-[#E2E8E4] rounded-xl text-xs text-[#141C17] placeholder-[#8C9890] shadow-2xs hover:border-[#CBD5D0] focus:outline-none transition-colors w-48 lg:w-56 cursor-pointer"
              />
            </div>

            {/* Notification Bell */}
            <NotificationBell onNavigateToTab={onTabChange} />

            {/* Add Expense Button */}
            <button
              type="button"
              onClick={onOpenAddExpense}
              className="px-4 py-2 bg-[#1B6E4A] hover:bg-[#145639] text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Add expense</span>
            </button>

            {/* User Profile Avatar */}
            <div
              title={currentUser?.email || currentUser?.username}
              className="w-9 h-9 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] flex items-center justify-center font-bold text-xs text-[#1B6E4A] cursor-pointer"
            >
              {getInitials(currentUser?.username, currentUser?.email)}
            </div>
          </div>
        </header>

        {/* Mobile Sub-Header Greeting */}
        <div className="md:hidden px-4 pt-4 pb-2">
          <p className="text-[11px] font-medium text-[#7A867E]">
            {formattedDate}
          </p>
          <h2 className="text-base font-extrabold text-[#141C17] tracking-tight">
            Hey {displayName}, you're doing well! 🐰
          </h2>
        </div>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (Matches UXpilot mobile reference media_1793729856189.png) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E2E8E4] h-16 flex items-center justify-around px-3 shadow-[0_-4px_16px_rgba(0,0,0,0.03)]">
        <button
          type="button"
          onClick={() => onTabChange('overview')}
          className={`flex flex-col items-center gap-1 p-1 transition-colors cursor-pointer ${
            activeTab === 'overview' ? 'text-[#1B6E4A]' : 'text-[#7A867E] hover:text-[#141C17]'
          }`}
        >
          <LayoutGrid className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Home</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('debts')}
          className={`flex flex-col items-center gap-1 p-1 transition-colors cursor-pointer ${
            activeTab === 'debts' ? 'text-[#1B6E4A]' : 'text-[#7A867E] hover:text-[#141C17]'
          }`}
        >
          <ArrowLeftRight className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Dues</span>
        </button>

        {/* Prominent Elevated Center Plus Button */}
        <button
          type="button"
          onClick={onOpenAddExpense}
          className="w-12 h-12 -mt-6 rounded-2xl bg-white border border-[#E2E8E4] shadow-[0_6px_20px_rgba(27,110,74,0.18)] flex items-center justify-center text-[#1B6E4A] hover:bg-[#F8FAF9] active:scale-95 transition-all cursor-pointer"
          aria-label="Add Expense"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={() => onTabChange('people')}
          className={`flex flex-col items-center gap-1 p-1 transition-colors cursor-pointer ${
            activeTab === 'people' ? 'text-[#1B6E4A]' : 'text-[#7A867E] hover:text-[#141C17]'
          }`}
        >
          <Users className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Friends</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('settings')}
          className={`flex flex-col items-center gap-1 p-1 transition-colors cursor-pointer ${
            activeTab === 'settings' ? 'text-[#1B6E4A]' : 'text-[#7A867E] hover:text-[#141C17]'
          }`}
        >
          <Settings className="w-5 h-5" />
          <span className="text-[10px] font-semibold">Settings</span>
        </button>
      </nav>
    </div>
  );
};
