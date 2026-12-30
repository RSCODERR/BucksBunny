import React, { useState, useEffect, useCallback } from 'react';
import { Header } from './components/layout/Header';
import { Footer } from './components/layout/Footer';
import { PrivacyPolicy } from './pages/PrivacyPolicy';
import { TermsAndConditions } from './pages/TermsAndConditions';
import { SignIn } from './pages/SignIn';
import { SignUp } from './pages/SignUp';
import { EmailVerification } from './pages/EmailVerification';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { LandingPage } from './pages/LandingPage';
import { Overview } from './pages/Overview';
import { Transactions } from './pages/Transactions';
import { People } from './pages/People';
import { DebtsAndDues } from './pages/DebtsAndDues';
import { Budgets } from './pages/Budgets';
import { Insights } from './pages/Insights';
import { Settings } from './pages/Settings';
import { CrashScreen } from './components/layout/CrashScreen';
import { DashboardLayout, DashboardTab } from './components/layout/DashboardLayout';
import { AddNewExpenseModal } from './components/expenses/AddNewExpenseModal';
import { AuthUserData } from './services/authService';
import { healthService } from './services/healthService';
import { PageType, View, isLegalPage, pathFor, viewFromPath, viewOnLoad } from './utils/routes';
import { closeTopDialog } from './utils/useEscapeKey';

function isTokenValid(token: string | null): boolean {
  if (!token) return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 > Date.now();
  } catch {
    return false;
  }
}

export const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useState<AuthUserData | null>(() => {
    try {
      const token = localStorage.getItem('bucksbunny_token');
      const stored = localStorage.getItem('bucksbunny_user');
      if (isTokenValid(token) && stored) {
        return JSON.parse(stored);
      }
      localStorage.removeItem('bucksbunny_token');
      localStorage.removeItem('bucksbunny_user');
    } catch {
      return null;
    }
    return null;
  });

  const [view, setView] = useState<View>(() => viewOnLoad(window.location.pathname, Boolean(currentUser)));
  const { page: currentPage, tab: activeDashboardTab } = view;

  /** Shows a page and its address. `replace` is for steps that Back should not return to. */
  const show = useCallback((next: View, replace = false) => {
    const path = pathFor(next);
    if (replace) {
      window.history.replaceState(null, '', path);
    } else if (path !== window.location.pathname) {
      window.history.pushState(null, '', path);
    }
    setView(next);
  }, []);

  // Where the Back button on the Privacy and Terms pages should return to
  const [legalReturnView, setLegalReturnView] = useState<View>(() => viewFromPath('/', Boolean(currentUser)));

  const navigate = (page: PageType) => {
    if (isLegalPage(page) && !isLegalPage(currentPage)) {
      setLegalReturnView(view);
    }
    show({ ...view, page });
  };

  const openTab = (tab: DashboardTab) => show({ page: 'dashboard', tab });

  const leaveLegalPage = () => show(viewFromPath(pathFor(legalReturnView), Boolean(currentUser)));

  // Correct the address when it was not the page we opened, such as a dashboard page while signed out
  useEffect(() => {
    if (window.location.pathname !== pathFor(view)) show(view, true);
  }, []); // Only when the site is opened

  // The browser's Back and Forward buttons
  useEffect(() => {
    const onHistoryMove = () => {
      if (closeTopDialog()) {
        window.history.pushState(null, '', pathFor(view)); // Back closed the dialog, so stay on this page
        return;
      }
      show(viewFromPath(window.location.pathname, Boolean(currentUser)), true);
    };
    window.addEventListener('popstate', onHistoryMove);
    return () => window.removeEventListener('popstate', onHistoryMove);
  }, [view, currentUser, show]);

  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);
  const [verificationEmail, setVerificationEmail] = useState<string>('');
  const [resetPasswordEmail, setResetPasswordEmail] = useState<string>('');

  const handleSignOut = useCallback(() => {
    localStorage.removeItem('bucksbunny_token');
    localStorage.removeItem('bucksbunny_user');
    setCurrentUser(null);
    setIsModalOpen(false);
    show({ page: 'signin', tab: 'overview' }, true);
  }, [show]);

  useEffect(() => {
    const onUnauthorized = () => {
      handleSignOut();
    };
    window.addEventListener('bucksbunny:unauthorized', onUnauthorized);
    return () => window.removeEventListener('bucksbunny:unauthorized', onUnauthorized);
  }, [handleSignOut]);

  // Start a sleeping server while the visitor reads, so signing in is quicker.
  // Signed-in pages already make their own requests.
  useEffect(() => {
    if (!currentUser) healthService.wakeServer();
  }, []); // Only when the site is opened

  // Start each page and tab at the top instead of keeping the previous scroll position
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [currentPage, activeDashboardTab]);

  const handleUpdateUser = (updatedUser: AuthUserData) => {
    setCurrentUser(updatedUser);
    try {
      localStorage.setItem('bucksbunny_user', JSON.stringify(updatedUser));
    } catch {
      // ignore
    }
  };

  // If user is authenticated and on dashboard
  if (currentUser && currentPage === 'dashboard') {
    return (
      <DashboardLayout
        currentUser={currentUser}
        activeTab={activeDashboardTab}
        onTabChange={openTab}
        onOpenAddExpense={() => setIsModalOpen(true)}
        onSignOut={handleSignOut}
      >
        {/* The key clears a crash message when the user opens another tab */}
        <CrashScreen key={activeDashboardTab}>
          {activeDashboardTab === 'overview' ? (
            <Overview
              onOpenAddExpense={() => setIsModalOpen(true)}
              onNavigateToTab={openTab}
              refreshTrigger={refreshTrigger}
            />
          ) : activeDashboardTab === 'transactions' ? (
            <Transactions
              onOpenAddExpense={() => setIsModalOpen(true)}
              refreshTrigger={refreshTrigger}
              currentUser={currentUser}
            />
          ) : activeDashboardTab === 'debts' ? (
            <DebtsAndDues
              onOpenAddExpense={() => setIsModalOpen(true)}
              refreshTrigger={refreshTrigger}
            />
          ) : activeDashboardTab === 'people' ? (
            <People
              onOpenAddExpense={() => setIsModalOpen(true)}
              refreshTrigger={refreshTrigger}
            />
          ) : activeDashboardTab === 'budgets' ? (
            <Budgets
              onOpenAddExpense={() => setIsModalOpen(true)}
              refreshTrigger={refreshTrigger}
            />
          ) : activeDashboardTab === 'insights' ? (
            <Insights
              onOpenAddExpense={() => setIsModalOpen(true)}
              onNavigateToTab={openTab}
              refreshTrigger={refreshTrigger}
            />
          ) : activeDashboardTab === 'settings' ? (
            <Settings
              currentUser={currentUser}
              onUpdateUser={handleUpdateUser}
              onSignOut={handleSignOut}
              onNavigateToPrivacy={() => navigate('privacy')}
              onNavigateToTerms={() => navigate('terms')}
            />
          ) : (
            <div className="p-8 sm:p-12 max-w-2xl mx-auto text-center space-y-4">
              <div className="p-6 bg-white border border-[#CBD5E1] rounded-xl shadow-xs space-y-3">
                <h3 className="text-lg font-bold text-[#111827] capitalize">
                  {activeDashboardTab}
                </h3>
                <p className="text-xs text-[#6B7280]">
                  This section is under active incremental development. BucksBunny is expanding systematically.
                </p>
                <button
                  type="button"
                  onClick={() => openTab('overview')}
                  className="px-4 py-2 bg-[#064E3B] hover:bg-[#04392B] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  Return to Overview
                </button>
              </div>
            </div>
          )}
        </CrashScreen>

        {/* Centered Add New Expense Modal */}
        <AddNewExpenseModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          onExpenseSaved={() => {
            setRefreshTrigger((prev) => prev + 1);
          }}
          currentUser={currentUser}
        />
      </DashboardLayout>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col transition-colors bg-[#F6F8F7] text-[#141C17]"
    >
      {currentPage !== 'landing' && (
        <Header
          currentPage={currentPage}
          currentUser={currentUser}
          onNavigate={(p) => navigate(p as PageType)}
          onSignOut={handleSignOut}
        />
      )}

      <main className="flex-1 flex flex-col w-full">
        {currentPage === 'landing' && (
          <LandingPage
            onGetStarted={() => {
              navigate('signup');
            }}
            onSignIn={() => {
              navigate('signin');
            }}
          />
        )}

        {currentPage === 'signin' && (
          <SignIn
            onNavigateToSignUp={() => navigate('signup')}
            onNavigateToForgotPassword={() => navigate('forgot-password')}
            onNavigateToVerifyEmail={(emailToVerify) => {
              if (emailToVerify) {
                setVerificationEmail(emailToVerify);
              }
              navigate('verify-email');
            }}
            onSuccess={(user) => {
              if (user) {
                setCurrentUser(user);
              }
              show({ page: 'dashboard', tab: 'overview' }, true);
            }}
          />
        )}

        {currentPage === 'signup' && (
          <SignUp
            onNavigateToSignIn={() => navigate('signin')}
            onNavigateToTerms={() => navigate('terms')}
            onNavigateToPrivacy={() => navigate('privacy')}
            onSuccess={(registeredEmail) => {
              if (registeredEmail) {
                setVerificationEmail(registeredEmail);
              }
              navigate('verify-email');
            }}
          />
        )}

        {currentPage === 'verify-email' && (
          <EmailVerification
            email={verificationEmail}
            onVerified={() => show({ ...view, page: 'signin' }, true)}
            onNavigateToSignIn={() => navigate('signin')}
            onNavigateToSignUp={() => navigate('signup')}
          />
        )}

        {currentPage === 'forgot-password' && (
          <ForgotPassword
            onCodeSent={(email) => {
              setResetPasswordEmail(email);
              navigate('reset-password');
            }}
            onNavigateToSignIn={() => navigate('signin')}
          />
        )}

        {currentPage === 'reset-password' && (
          <ResetPassword
            email={resetPasswordEmail}
            onSuccess={() => show({ ...view, page: 'signin' }, true)}
            onNavigateToSignIn={() => navigate('signin')}
            onNavigateToForgotPassword={() => navigate('forgot-password')}
          />
        )}

        {currentPage === 'privacy' && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full">
            <PrivacyPolicy onBack={leaveLegalPage} />
          </div>
        )}

        {currentPage === 'terms' && (
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 w-full">
            <TermsAndConditions onBack={leaveLegalPage} />
          </div>
        )}
      </main>

      <Footer currentPage={currentPage} onNavigate={(p) => navigate(p as PageType)} />
    </div>
  );
};

export default App;

