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
            <p className="text-xs text-[#556159] mt-0.5">Last updated: 24 December 2026</p>
          </div>
        </div>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">1. Information We Collect</h2>
          <p>
            When you create an account we store your name, username, email address and a scrambled (hashed)
            version of your password. We cannot read your password.
          </p>
          <p>
            We also store what you record in BucksBunny: expenses, shared expenses and the names of the people
            in them, balances, repayments, budgets, Quick Add shortcuts, contacts and friend requests.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">2. How We Use It</h2>
          <p>
            We use this information to run the app: to show your spending, work out balances, send the codes
            that verify your email or reset your password, and tell friends about expenses they share with
            you.
          </p>
          <p>
            To stop misuse, we count sign-in attempts and similar requests. The email or network address
            behind each count is stored as a scrambled value and expires within an hour.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">3. What Other Users Can See</h2>
          <p>
            Any signed-in user can find your name and username by searching for your username. They cannot see
            your email address.
          </p>
          <p>
            When you add a friend to a shared expense, BucksBunny can notify them with your name, the expense
            title, its total and their share. If you record a repayment from them, they can be told the
            amount. Your other expenses, budgets and balances are not shown to other users.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">4. AI Features</h2>
          <p>
            Insights and budget suggestions are written with the help of an AI provider, Groq. When you use
            them, we send Groq figures from your account: spending totals, category totals, budget amounts,
            fixed costs, the names and amounts of the items you spend most on, and any budget goal or goal
            notes you enter.
          </p>
          <p>
            We do not add your name, email address, contacts or friends to these requests. Avoid putting
            personal details in item names or goal notes, because those are sent as you typed them. AI answers
            are saved for up to 24 hours so that the same request is not sent twice.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">5. Companies That Process Your Data</h2>
          <p>
            We do not sell or rent your data, and we do not share it for advertising. We rely on these
            companies to run BucksBunny:
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <span className="font-semibold text-[#141C17]">MongoDB Atlas</span> stores your account and records.
            </li>
            <li>
              <span className="font-semibold text-[#141C17]">Upstash</span> stores saved AI answers and the counts used to limit misuse, for a short time.
            </li>
            <li>
              <span className="font-semibold text-[#141C17]">Brevo</span> delivers account emails, such as verification codes and security notices, so it receives your name, username and email address.
            </li>
            <li>
              <span className="font-semibold text-[#141C17]">Groq</span> writes insights and budget suggestions, as described above.
            </li>
            <li>
              <span className="font-semibold text-[#141C17]">Google Fonts</span> supplies the fonts, so Google receives your network address when a page loads.
            </li>
            <li>
              <span className="font-semibold text-[#141C17]">Hosting providers</span> run our website and server, and handle the requests your browser sends.
            </li>
          </ul>
          <p>
            These companies may process data in countries other than your own.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">6. Storage in Your Browser</h2>
          <p>
            Your browser stores your sign-in session, basic account details and your light or dark theme
            choice. Signing out removes the session and account details. We do not use advertising or tracking
            cookies.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">7. How Long We Keep Data</h2>
          <p>
            We keep your account and records until you delete them. Accounts that are not verified are removed
            after about 20 minutes, and notifications after about 24 hours.
          </p>
          <p>
            You can delete your account in Settings. This permanently removes your account, expenses,
            balances, repayments, budgets and contacts from our database. Records that friends made in their
            own accounts stay with them and can still include the name they saved for you.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">8. Changes to This Policy</h2>
          <p>
            If we change this policy, we will publish the new version here and update the date at the top.
          </p>
        </section>

        <section className="space-y-3 text-sm sm:text-base text-[#556159] leading-relaxed">
          <h2 className="text-lg font-semibold text-[#141C17]">9. Contact Us</h2>
          <p>
            For questions about your data or this policy, email{' '}
            <a
              href="mailto:bucksbunnyft@gmail.com"
              className="font-semibold text-[#1B6E4A] underline underline-offset-2 break-words"
            >
              bucksbunnyft@gmail.com
            </a>
            .
          </p>
        </section>
      </div>
    </div>
  );
};
