import React from 'react';
import { Shield, ArrowLeft } from 'lucide-react';

interface PrivacyPolicyProps {
  onBack: () => void;
}

export const PrivacyPolicy: React.FC<PrivacyPolicyProps> = ({ onBack }) => {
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
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-[#141C17]">Privacy Policy</h1>
            <p className="text-xs text-[#556159] mt-0.5">Effective date: 2026</p>
          </div>
        </div>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">1. Information We Collect</h2>
          <p>
            BucksBunny collects only the information necessary to provide personal finance tracking functionality.
            This includes account registration details (such as username and email address) and financial records that you explicitly record (such as expenses, categories, transaction amounts and loan or debt records).
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">2. How Your Data Is Stored</h2>
          <p>
            Your financial records are stored securely in your configured database instance.
            Financial mutations and calculations are executed on the server, ensuring your data remains isolated and protected against unauthorized access.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">3. User Isolation and Privacy</h2>
          <p>
            BucksBunny strictly enforces user record isolation. One user cannot view, modify, or query the financial transactions or balances of another user.
            All API queries enforce server-side authentication and ownership validation.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">4. Third-Party Sharing</h2>
          <p>
            BucksBunny does not sell, rent, or trade your personal or financial data to advertising networks, data brokers, or third parties.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">5. Updates to This Policy</h2>
          <p>
            Any future revisions to this Privacy Policy will be reflected here. Continued use of BucksBunny constitutes acceptance of the updated terms.
          </p>
        </section>
      </div>
    </div>
  );
};
