import React from 'react';
import { FileText, ArrowLeft } from 'lucide-react';

interface TermsAndConditionsProps {
  onBack: () => void;
}

export const TermsAndConditions: React.FC<TermsAndConditionsProps> = ({ onBack }) => {
  return (
    <div className="max-w-4xl mx-auto space-y-6 py-6 px-4">
      <button
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#556159] hover:text-[#141C17] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back
      </button>

      <div className="bg-white border border-[#E2E8E4] rounded-2xl shadow-xs p-6 sm:p-9 space-y-7 text-[#141C17]">
        <div className="flex items-center gap-3.5 pb-5 border-b border-[#E2E8E4]">
          <div className="p-3 rounded-xl bg-[#EAF7EE] border border-[#CDEED6] text-[#1B6E4A]">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#141C17]">Terms and Conditions</h1>
            <p className="text-xs text-[#556159] mt-0.5">Last updated: 24 December 2026</p>
          </div>
        </div>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">1. Acceptance of Terms</h2>
          <p>
            By accessing or using the BucksBunny application, you agree to be bound by these Terms and Conditions.
            If you do not agree to these terms, do not use the application.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">2. Financial Disclaimer</h2>
          <p>
            BucksBunny is a self-directed personal finance tracking tool designed to help you organize expenses, manage budgets, and record personal debts.
            BucksBunny does not provide certified financial, investment, legal, or tax advice. You remain solely responsible for your financial decisions and calculations.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">3. Account Responsibility</h2>
          <p>
            You are responsible for keeping your password and any codes we email you private.
            If you think someone else has used your account, reset your password and tell us immediately at{' '}
            <a
              href="mailto:bucksbunnyft@gmail.com"
              className="font-semibold text-[#1B6E4A] underline underline-offset-2 break-words"
            >
              bucksbunnyft@gmail.com
            </a>
            .
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">4. Permitted Use</h2>
          <p>
            You agree not to use BucksBunny for unlawful purposes, including fraudulent record-keeping, attempting unauthorized server access, or interfering with system operations.
          </p>
        </section>
      </div>
    </div>
  );
};
