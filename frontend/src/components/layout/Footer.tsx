import React from 'react';

interface FooterProps {
  currentPage?: string;
  onNavigate?: (page: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {

  return (
    <footer className="border-t border-[#E2E8E4] bg-[#F6F8F7] text-[#556159] transition-colors mt-auto py-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs sm:text-sm">
        <div className="flex items-center gap-2.5">
          <img src="/logo.png" alt="BucksBunny" className="h-5 w-5 object-contain" />
          <span>BucksBunny. Not a bank, just a really good money buddy.</span>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <button
            onClick={() => onNavigate && onNavigate('privacy')}
            className="hover:text-[#141C17] transition-colors cursor-pointer"
          >
            Privacy Policy
          </button>
          <span>·</span>
          <button
            onClick={() => onNavigate && onNavigate('terms')}
            className="hover:text-[#141C17] transition-colors cursor-pointer"
          >
            Terms and Conditions
          </button>
        </div>
      </div>
    </footer>
  );
};
