import React from 'react';

interface HeaderProps {
  currentPage?: string;
  currentUser?: { username?: string; email?: string } | null;
  onNavigate?: (page: string) => void;
  onSignOut?: () => void;
  onOpenAddExpenseModal?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentPage = 'signin',
  currentUser = null,
  onNavigate,
  onSignOut,
  onOpenAddExpenseModal,
}) => {

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E2E8E4] bg-[#F6F8F7]/95 backdrop-blur-md text-[#141C17] transition-colors">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-18 flex items-center justify-between">
        {/* Logo and Brand */}
        <div
          className="flex items-center gap-3 cursor-pointer select-none"
          onClick={() => onNavigate && onNavigate(currentUser ? 'add-expense' : 'signin')}
        >
          <img
            src="/logo.png"
            alt="BucksBunny Logo"
            className="h-10 w-10 object-contain"
          />
          <div>
            <span className="font-bold text-lg sm:text-xl tracking-tight text-[#141C17]">
              BucksBunny
            </span>
            <p className="text-xs text-[#556159]">
              Your money companion
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex items-center gap-2 sm:gap-3">
          {currentUser ? (
            <>
              <button
                type="button"
                onClick={() => {
                  if (onOpenAddExpenseModal) {
                    onOpenAddExpenseModal();
                  } else if (onNavigate) {
                    onNavigate('add-expense');
                  }
                }}
                className="px-4 py-2 text-sm font-semibold rounded-xl transition-colors cursor-pointer bg-[#1B6E4A] text-white hover:bg-[#145639] shadow-xs flex items-center gap-1.5"
              >
                + Add Expense
              </button>

              <span className="hidden sm:inline-block text-xs font-medium text-[#556159] px-3 py-1.5 bg-[#F8FAFC] rounded-xl border border-[#E2E8E4]">
                {currentUser.username || currentUser.email}
              </span>

              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="px-3.5 py-2 text-sm font-medium text-[#556159] hover:text-[#C24141] hover:bg-[#FEF2F2] rounded-xl transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onNavigate && onNavigate('signin')}
                className={`px-3.5 py-2 text-sm font-medium rounded-xl transition-colors cursor-pointer ${
                  currentPage === 'signin'
                    ? 'bg-[#18231E] text-white font-semibold shadow-xs'
                    : 'text-[#556159] hover:text-[#141C17] hover:bg-[#EFF3F1]'
                }`}
              >
                Sign In
              </button>

              <button
                type="button"
                onClick={() => onNavigate && onNavigate('signup')}
                className={`px-4 py-2 text-sm font-semibold rounded-xl transition-colors cursor-pointer ${
                  currentPage === 'signup'
                    ? 'bg-[#18231E] text-white shadow-xs'
                    : 'bg-[#1B6E4A] text-white hover:bg-[#145639] shadow-xs'
                }`}
              >
                Sign Up
              </button>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};
