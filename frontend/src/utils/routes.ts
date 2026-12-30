import type { DashboardTab } from '../components/layout/DashboardLayout';

export type PageType =
  | 'landing'
  | 'signin'
  | 'signup'
  | 'verify-email'
  | 'forgot-password'
  | 'reset-password'
  | 'privacy'
  | 'terms'
  | 'dashboard';

/** What the app is showing. `tab` only matters on the dashboard. */
export interface View {
  page: PageType;
  tab: DashboardTab;
}

const PAGE_PATHS: Record<Exclude<PageType, 'dashboard'>, string> = {
  landing: '/',
  signin: '/signin',
  signup: '/signup',
  'verify-email': '/verify-email',
  'forgot-password': '/forgot-password',
  'reset-password': '/reset-password',
  privacy: '/privacy',
  terms: '/terms',
};

const TAB_PATHS: Record<DashboardTab, string> = {
  overview: '/dashboard',
  transactions: '/transactions',
  debts: '/debts',
  people: '/friends',
  budgets: '/budgets',
  insights: '/insights',
  settings: '/settings',
};

export function isLegalPage(page: PageType): boolean {
  return page === 'privacy' || page === 'terms';
}

export function pathFor(view: View): string {
  return view.page === 'dashboard' ? TAB_PATHS[view.tab] : PAGE_PATHS[view.page];
}

/** What an address should show. Signed-out visitors never get a dashboard page. */
export function viewFromPath(path: string, isSignedIn: boolean): View {
  const clean = path.replace(/\/+$/, '') || '/';

  const tab = (Object.keys(TAB_PATHS) as DashboardTab[]).find((key) => TAB_PATHS[key] === clean);
  if (tab) return isSignedIn ? { page: 'dashboard', tab } : { page: 'signin', tab: 'overview' };

  const page = (Object.keys(PAGE_PATHS) as Array<keyof typeof PAGE_PATHS>).find((key) => PAGE_PATHS[key] === clean);
  if (page && (isLegalPage(page) || !isSignedIn)) return { page, tab: 'overview' };
  return { page: isSignedIn ? 'dashboard' : 'landing', tab: 'overview' };
}

/** Like viewFromPath, for a page that has just loaded and no longer knows which email a code was sent to. */
export function viewOnLoad(path: string, isSignedIn: boolean): View {
  const view = viewFromPath(path, isSignedIn);
  if (view.page === 'verify-email') return { ...view, page: 'signin' };
  if (view.page === 'reset-password') return { ...view, page: 'forgot-password' };
  return view;
}
