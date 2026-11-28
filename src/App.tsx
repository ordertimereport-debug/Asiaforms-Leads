import { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { Lock } from 'lucide-react';
import { AppConfig, DEFAULT_WEBHOOK_URL, SubmissionRecord } from './catalog/products';
import { CustomerForm } from './components/CustomerForm';
import { AdminSheetDashboard } from './components/AdminSheetDashboard';
import { googleSignIn, initAuth, logout } from './lib/googleAuth';

function isAdminLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  return (
    window.location.hash === '#admin' ||
    path === '/admin' ||
    path === '/admin/' ||
    path.endsWith('/admin') ||
    path.endsWith('/admin/')
  );
}

export default function App() {
  const [isAdminRoute, setIsAdminRoute] = useState<boolean>(isAdminLocation);

  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([]);
  const [config, setConfig] = useState<AppConfig>({
    spreadsheetId: null,
    spreadsheetTitle: null,
    sheetName: null,
    webhookUrl: '',
  });
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    const onLocationChange = () => {
      setIsAdminRoute(isAdminLocation());
    };
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    return () => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, []);

  useEffect(() => {
    if (!isAdminRoute) return;
    const unsub = initAuth(
      (user) => {
        setAuthUser(user);
        setIsCheckingAuth(false);
      },
      () => {
        setAuthUser(null);
        setIsCheckingAuth(false);
      }
    );
    return unsub;
  }, [isAdminRoute]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/submissions');
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        if (Array.isArray(data.submissions)) {
          setSubmissions(data.submissions);
        }
        if (data.config) {
          setConfig(data.config);
        }
        return;
      }
      throw new Error('Static mode');
    } catch {
      try {
        const rawSubs = localStorage.getItem('asiaforms_submissions');
        if (rawSubs) {
          const parsed = JSON.parse(rawSubs);
          if (Array.isArray(parsed)) setSubmissions(parsed);
        }
        const rawCfg = localStorage.getItem('asiaforms_config');
        if (rawCfg) {
          setConfig(JSON.parse(rawCfg) as AppConfig);
        } else {
          setConfig({
            spreadsheetId: null,
            spreadsheetTitle: null,
            sheetName: null,
            webhookUrl: import.meta.env.VITE_APPS_SCRIPT_URL || DEFAULT_WEBHOOK_URL,
          });
        }
      } catch {
        // ignore storage error
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdminRoute && authUser) {
      loadData();
    }
  }, [isAdminRoute, authUser, loadData]);

  const handlePrivateAdminLogin = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      const result = await googleSignIn();
      setAuthUser(result.user);
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : 'Google sign-in failed. Please try again.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const navigateToCustomerForm = () => {
    if (typeof window !== 'undefined') {
      const cleanPath = window.location.pathname.replace(/\/admin\/?$/, '/') || '/';
      window.history.pushState(null, '', cleanPath);
      setIsAdminRoute(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setAuthUser(null);
  };

  // Public customer route: clean WhatsApp-themed experience with ZERO header banner or sync UI
  if (!isAdminRoute) {
    return <CustomerForm />;
  }

  // Private Admin Route (/admin or /#admin): Owner sign-in gate
  if (isCheckingAuth || !authUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F7F9] px-4 py-12">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#075E54]/10 text-[#075E54]">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Owner Google Sheet Sync</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Private access only. Sign in with your Google account to view customer inquiries and
            sync them with Google Sheets.
          </p>

          {loginError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs font-medium text-red-700"
            >
              {loginError}
            </div>
          )}

          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={handlePrivateAdminLogin}
              disabled={isLoggingIn || isCheckingAuth}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-state" />
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? 'Signing in...' : 'Sign in with Google'}
                </span>
              </div>
            </button>
          </div>

          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            In the Google popup, tick the{' '}
            <strong className="font-semibold text-slate-800">
              See, edit, create, and delete all your Google Sheets spreadsheets
            </strong>{' '}
            checkbox before clicking Continue.
          </p>

          <button
            type="button"
            onClick={navigateToCustomerForm}
            className="mt-5 text-xs font-medium text-slate-500 underline hover:text-slate-800"
          >
            Back to Customer Page
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <span className="whitespace-nowrap shrink-0 text-lg font-bold tracking-tight text-slate-900">
            Asiaforms
          </span>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
            <button
              type="button"
              onClick={navigateToCustomerForm}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Customer Page
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="whitespace-nowrap shrink-0 transition-colors hover:text-slate-900"
            >
              Sign out
            </button>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={navigateToCustomerForm}
              className="whitespace-nowrap shrink-0 rounded-lg bg-[#008069] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#075E54]"
            >
              Preview Customer View
            </button>
          </div>
        </div>
      </header>

      <main>
        <AdminSheetDashboard
          submissions={submissions}
          config={config}
          isLoading={isLoading}
          onRefresh={loadData}
          onSubmissionsUpdated={setSubmissions}
          onConfigUpdated={setConfig}
        />
      </main>
    </div>
  );
}
