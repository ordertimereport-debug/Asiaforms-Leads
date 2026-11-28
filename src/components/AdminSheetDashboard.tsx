import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Link2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Webhook,
  AlertCircle,
} from 'lucide-react';
import { AppConfig, DEFAULT_WEBHOOK_URL, PRODUCTS, SubmissionRecord } from '../catalog/products';
import { getAccessToken, googleSignIn, initAuth, logout } from '../lib/googleAuth';
import {
  APPS_SCRIPT_CODE,
  SHEET_HEADERS,
  SpreadsheetMeta,
  appendSubmissionsToSheet,
  createAsiaformsSpreadsheet,
  extractSpreadsheetId,
  formatDisplayDate,
  getSpreadsheetMetadata,
  submissionToRow,
  writeHeaders,
} from '../lib/googleSheets';
import { generateStandaloneHtml } from '../lib/standaloneHtml';
import { ConfirmModal } from './ConfirmModal';

interface AdminSheetDashboardProps {
  submissions: SubmissionRecord[];
  config: AppConfig;
  isLoading: boolean;
  onRefresh: () => Promise<void>;
  onSubmissionsUpdated: (list: SubmissionRecord[]) => void;
  onConfigUpdated: (cfg: AppConfig) => void;
}

type StatusFilter = 'all' | 'pending' | 'synced';

export const AdminSheetDashboard: React.FC<AdminSheetDashboardProps> = ({
  submissions,
  config,
  isLoading,
  onRefresh,
  onSubmissionsUpdated,
  onConfigUpdated,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [sheetInput, setSheetInput] = useState(config.spreadsheetId || '');
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMeta | null>(null);
  const [selectedTab, setSelectedTab] = useState(config.sheetName || '');
  const [isInspectingSheet, setIsInspectingSheet] = useState(false);
  const [isCreatingSheet, setIsCreatingSheet] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  const [webhookInput, setWebhookInput] = useState(config.webhookUrl || '');
  const [isSavingWebhook, setIsSavingWebhook] = useState(false);
  const [isTestingWebhook, setIsTestingWebhook] = useState(false);
  const [webhookTestResult, setWebhookTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [showWebhookGuide, setShowWebhookGuide] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [selectedSubmission, setSelectedSubmission] = useState<SubmissionRecord | null>(null);

  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    destructive: boolean;
    action: (() => Promise<void>) | null;
  }>({
    open: false,
    title: '',
    description: '',
    confirmLabel: 'Confirm',
    destructive: false,
    action: null,
  });
  const [isConfirmBusy, setIsConfirmBusy] = useState(false);

  useEffect(() => {
    setWebhookInput(config.webhookUrl || '');
    if (config.spreadsheetId && !sheetInput) {
      setSheetInput(config.spreadsheetId);
    }
    if (config.sheetName && !selectedTab) {
      setSelectedTab(config.sheetName);
    }
  }, [config]);

  useEffect(() => {
    const unsub = initAuth(
      (authedUser) => {
        setUser(authedUser);
        setNeedsAuth(false);
      },
      () => {
        setUser(null);
        setNeedsAuth(true);
      }
    );
    return unsub;
  }, []);

  const pendingSubmissions = useMemo(
    () => submissions.filter((s) => !s.sheetSynced),
    [submissions]
  );
  const syncedCount = submissions.length - pendingSubmissions.length;

  const filteredSubmissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return submissions.filter((sub) => {
      if (statusFilter === 'pending' && sub.sheetSynced) return false;
      if (statusFilter === 'synced' && !sub.sheetSynced) return false;
      if (!q) return true;
      return (
        sub.shopName.toLowerCase().includes(q) ||
        sub.district.toLowerCase().includes(q) ||
        sub.city.toLowerCase().includes(q) ||
        sub.contact.toLowerCase().includes(q) ||
        sub.id.toLowerCase().includes(q)
      );
    });
  }, [submissions, searchQuery, statusFilter]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      setBannerMessage({ type: 'error', text: 'Could not copy to clipboard.' });
    }
  };

  const handleGoogleLogin = async () => {
    setIsLoggingIn(true);
    setBannerMessage(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setNeedsAuth(false);
      setBannerMessage({
        type: 'success',
        text: `Signed in as ${result.user.email || result.user.displayName || 'Google user'}.`,
      });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Google sign-in was cancelled or failed.',
      });
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleGoogleLogout = async () => {
    await logout();
    setUser(null);
    setNeedsAuth(true);
    setSheetMeta(null);
    setBannerMessage({ type: 'success', text: 'Signed out of Google Sheets.' });
  };

  const saveConfigToServer = async (partial: Partial<AppConfig>) => {
    const merged: AppConfig = {
      ...config,
      ...partial,
    };
    try {
      localStorage.setItem('asiaforms_config', JSON.stringify(merged));
    } catch {
      // ignore storage error
    }

    try {
      const res = await fetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(partial),
      });
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const data = await res.json();
        onConfigUpdated(data.config);
        return data.config as AppConfig;
      }
    } catch {
      // static host fallback
    }

    onConfigUpdated(merged);
    return merged;
  };

  const syncRowsToGoogleSheet = useCallback(
    async (targetSpreadsheetId: string, targetSheetName: string, rowsToSync: SubmissionRecord[]) => {
      const token = getAccessToken();
      if (!token) {
        setNeedsAuth(true);
        throw new Error('Please sign in with Google first to sync with Google Sheets.');
      }
      if (rowsToSync.length === 0) {
        setBannerMessage({ type: 'success', text: 'All customer submissions are already synced.' });
        return;
      }

      setIsSyncing(true);
      try {
        // Sync oldest pending first so spreadsheet rows remain chronological
        const chronological = [...rowsToSync].reverse();
        const appended = await appendSubmissionsToSheet(
          token,
          targetSpreadsheetId,
          targetSheetName,
          chronological
        );

        const syncedIds = chronological.map((r) => r.id);
        let updatedViaServer = false;
        try {
          const markRes = await fetch('/api/submissions/mark-synced', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ids: syncedIds,
              syncMethod: 'google_sheets_api',
            }),
          });
          const contentType = markRes.headers.get('content-type') || '';
          if (markRes.ok && contentType.includes('application/json')) {
            const markData = await markRes.json();
            if (Array.isArray(markData.submissions)) {
              onSubmissionsUpdated(markData.submissions);
              updatedViaServer = true;
            }
          }
        } catch {
          // static fallback below
        }

        if (!updatedViaServer) {
          const idSet = new Set(syncedIds);
          const now = new Date().toISOString();
          const next = submissions.map((item) =>
            idSet.has(item.id)
              ? {
                  ...item,
                  sheetSynced: true,
                  syncMethod: 'google_sheets_api' as const,
                  syncedAt: now,
                  syncError: null,
                }
              : item
          );
          try {
            localStorage.setItem('asiaforms_submissions', JSON.stringify(next));
          } catch {
            // ignore storage error
          }
          onSubmissionsUpdated(next);
        }

        setBannerMessage({
          type: 'success',
          text: `Saved ${appended} customer submission${appended === 1 ? '' : 's'} to Google Sheets.`,
        });
      } finally {
        setIsSyncing(false);
      }
    },
    [onSubmissionsUpdated, submissions]
  );

  const handleSheetsError = async (err: unknown, fallbackMessage: string) => {
    const msg = err instanceof Error ? err.message : fallbackMessage;
    if (msg.toLowerCase().includes('insufficient authentication scopes')) {
      await logout();
      setUser(null);
      setNeedsAuth(true);
      setBannerMessage({
        type: 'error',
        text: 'Google Sheets permission was not checked during sign-in. Click "Sign in with Google" and tick the Google Sheets checkbox in the popup before clicking Continue.',
      });
      return;
    }
    setBannerMessage({ type: 'error', text: msg });
  };

  const handleCreateNewSheet = async () => {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    setIsCreatingSheet(true);
    setBannerMessage(null);
    try {
      const created = await createAsiaformsSpreadsheet(token);
      setSheetInput(created.spreadsheetId);
      setSelectedTab(created.sheetName);
      setSheetMeta({
        spreadsheetId: created.spreadsheetId,
        title: created.title,
        spreadsheetUrl: created.spreadsheetUrl,
        sheets: [{ sheetId: 0, title: created.sheetName }],
      });

      await saveConfigToServer({
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: created.title,
        sheetName: created.sheetName,
      });

      if (pendingSubmissions.length > 0) {
        await syncRowsToGoogleSheet(created.spreadsheetId, created.sheetName, pendingSubmissions);
      } else {
        setBannerMessage({
          type: 'success',
          text: `Created Google Sheet "${created.title}" with all Asiaforms product columns.`,
        });
      }
    } catch (err) {
      await handleSheetsError(err, 'Failed to create Google Sheet.');
    } finally {
      setIsCreatingSheet(false);
    }
  };

  const handleInspectSheet = async () => {
    const token = getAccessToken();
    if (!token) {
      setNeedsAuth(true);
      return;
    }

    const id = extractSpreadsheetId(sheetInput);
    if (!id) {
      setBannerMessage({
        type: 'error',
        text: 'Please paste a valid Google Sheets URL or Spreadsheet ID.',
      });
      return;
    }

    setIsInspectingSheet(true);
    setBannerMessage(null);
    try {
      const meta = await getSpreadsheetMetadata(token, id);
      setSheetMeta(meta);
      const defaultTab = meta.sheets[0]?.title || '';
      setSelectedTab(defaultTab);
      setBannerMessage({
        type: 'success',
        text: `Found "${meta.title}". Select a sheet tab below and click Link Sheet.`,
      });
    } catch (err) {
      await handleSheetsError(err, 'Unable to access this spreadsheet.');
    } finally {
      setIsInspectingSheet(false);
    }
  };

  const handleLinkSelectedTab = async () => {
    if (!sheetMeta || !selectedTab) return;
    setBannerMessage(null);
    try {
      await saveConfigToServer({
        spreadsheetId: sheetMeta.spreadsheetId,
        spreadsheetTitle: sheetMeta.title,
        sheetName: selectedTab,
      });
      if (pendingSubmissions.length > 0) {
        await syncRowsToGoogleSheet(sheetMeta.spreadsheetId, selectedTab, pendingSubmissions);
      } else {
        setBannerMessage({
          type: 'success',
          text: `Linked "${sheetMeta.title}" (${selectedTab}).`,
        });
      }
    } catch (err) {
      await handleSheetsError(err, 'Failed to link Google Sheet.');
    }
  };

  const handleManualSync = async () => {
    if (!config.spreadsheetId || !config.sheetName) {
      setBannerMessage({
        type: 'error',
        text: 'Create or link a Google Sheet first before syncing.',
      });
      return;
    }
    try {
      await syncRowsToGoogleSheet(config.spreadsheetId, config.sheetName, pendingSubmissions);
    } catch (err) {
      await handleSheetsError(err, 'Failed to sync rows to Google Sheet.');
    }
  };

  const requestResetHeaders = () => {
    if (!config.spreadsheetId || !config.sheetName) return;
    const targetId = config.spreadsheetId;
    const targetTab = config.sheetName;

    setConfirmState({
      open: true,
      title: 'Overwrite Row 1 Headers in Google Sheet?',
      description: `This will overwrite cells A1:U1 in "${config.spreadsheetTitle || targetId}" (${targetTab}) with the 21 Asiaforms column headers.`,
      confirmLabel: 'Overwrite Headers',
      destructive: false,
      action: async () => {
        const token = getAccessToken();
        if (!token) {
          setNeedsAuth(true);
          throw new Error('Please sign in with Google first.');
        }
        await writeHeaders(token, targetId, targetTab);
        setBannerMessage({
          type: 'success',
          text: `Updated column headers in "${targetTab}".`,
        });
      },
    });
  };

  const requestDeleteSubmission = (sub: SubmissionRecord) => {
    setConfirmState({
      open: true,
      title: `Delete Inquiry from ${sub.shopName}?`,
      description: `This will permanently remove inquiry ${sub.id} (${sub.city}, ${sub.contact}) from the local dashboard log. Rows already written to Google Sheets will remain in your spreadsheet.`,
      confirmLabel: 'Delete Inquiry',
      destructive: true,
      action: async () => {
        let handled = false;
        try {
          const res = await fetch(`/api/submissions/${encodeURIComponent(sub.id)}`, {
            method: 'DELETE',
          });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json();
            onSubmissionsUpdated(data.submissions);
            handled = true;
          }
        } catch {
          // static host fallback
        }
        if (!handled) {
          const next = submissions.filter((item) => item.id !== sub.id);
          try {
            localStorage.setItem('asiaforms_submissions', JSON.stringify(next));
          } catch {
            // ignore storage error
          }
          onSubmissionsUpdated(next);
        }
        if (selectedSubmission?.id === sub.id) {
          setSelectedSubmission(null);
        }
        setBannerMessage({ type: 'success', text: `Deleted inquiry ${sub.id}.` });
      },
    });
  };

  const requestClearAll = () => {
    setConfirmState({
      open: true,
      title: `Clear All ${submissions.length} Stored Inquiries?`,
      description:
        'This will permanently clear all stored inquiries from the local dashboard log. Entries already saved to Google Sheets will not be removed from your spreadsheet.',
      confirmLabel: 'Clear All Inquiries',
      destructive: true,
      action: async () => {
        let handled = false;
        try {
          const res = await fetch('/api/submissions/clear', { method: 'POST' });
          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            const data = await res.json();
            onSubmissionsUpdated(data.submissions);
            handled = true;
          }
        } catch {
          // static fallback
        }
        if (!handled) {
          try {
            localStorage.setItem('asiaforms_submissions', JSON.stringify([]));
          } catch {
            // ignore storage error
          }
          onSubmissionsUpdated([]);
        }
        setSelectedSubmission(null);
        setBannerMessage({ type: 'success', text: 'Cleared local inquiry log.' });
      },
    });
  };

  const executeConfirm = async () => {
    if (!confirmState.action) return;
    setIsConfirmBusy(true);
    try {
      await confirmState.action();
      setConfirmState((prev) => ({ ...prev, open: false, action: null }));
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
      setConfirmState((prev) => ({ ...prev, open: false, action: null }));
    } finally {
      setIsConfirmBusy(false);
    }
  };

  const handleSaveWebhook = async () => {
    setIsSavingWebhook(true);
    setWebhookTestResult(null);
    try {
      await saveConfigToServer({ webhookUrl: webhookInput.trim() });
      setBannerMessage({ type: 'success', text: 'Saved Apps Script Webhook URL.' });
    } catch (err) {
      setBannerMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save webhook URL.',
      });
    } finally {
      setIsSavingWebhook(false);
    }
  };

  const handleTestWebhook = async () => {
    const urlToTest = webhookInput.trim();
    if (!urlToTest) {
      setWebhookTestResult({
        ok: false,
        message: 'Please enter a Google Apps Script Web App URL.',
      });
      return;
    }
    if (!urlToTest.startsWith('https://script.google.com/')) {
      setWebhookTestResult({
        ok: false,
        message: 'Webhook URL must start with https://script.google.com/',
      });
      return;
    }

    setIsTestingWebhook(true);
    setWebhookTestResult(null);

    const testPayload = {
      id: `TEST-${Date.now().toString(36).toUpperCase()}`,
      submittedAt: new Date().toISOString(),
      shopName: 'Test Verification Entry',
      district: 'Chennai',
      city: 'Chennai',
      contact: '9999999999',
      products: { '2 inch - 57mm x 13mtr': 'Type: Plain 48 GSM | Qty: 10' },
      bioBagNote: 'Webhook connection test from Asiaforms Admin',
    };

    try {
      let handledByServer = false;
      try {
        const res = await fetch('/api/webhook/test', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ webhookUrl: urlToTest }),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status !== 404 && res.status !== 405 && contentType.includes('application/json')) {
          handledByServer = true;
          const data = (await res.json()) as { ok: boolean; error?: string | null };
          if (data.ok) {
            setWebhookTestResult({
              ok: true,
              message: 'Success! Apps Script accepted the test row and responded cleanly.',
            });
          } else {
            setWebhookTestResult({
              ok: false,
              message: data.error || 'Apps Script webhook did not accept the request.',
            });
          }
        }
      } catch {
        // Static hosting fallback below
      }

      if (!handledByServer) {
        try {
          const directRes = await fetch(urlToTest, {
            method: 'POST',
            redirect: 'follow',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(testPayload),
          });
          const text = await directRes.text();
          try {
            const parsed = JSON.parse(text) as { result?: string; error?: string };
            if (parsed.result === 'error' || parsed.error) {
              setWebhookTestResult({
                ok: false,
                message: parsed.error || 'Apps Script returned an error.',
              });
            } else {
              setWebhookTestResult({
                ok: true,
                message: 'Success! Apps Script accepted the test row — check your Google Sheet.',
              });
            }
          } catch {
            if (directRes.ok) {
              setWebhookTestResult({
                ok: true,
                message: 'Test request sent! Check your Google Sheet to confirm the test row appeared.',
              });
            } else {
              setWebhookTestResult({
                ok: false,
                message: `Apps Script responded with HTTP ${directRes.status}. Verify "Who has access" is set to "Anyone".`,
              });
            }
          }
        } catch {
          await fetch(urlToTest, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(testPayload),
          });
          setWebhookTestResult({
            ok: true,
            message:
              'Test request sent to Google Apps Script! Check your Google Sheet for the test row (ensure deployment "Who has access" is set to "Anyone").',
          });
        }
      }
    } catch (err) {
      setWebhookTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to test webhook.',
      });
    } finally {
      setIsTestingWebhook(false);
    }
  };

  const handleDownloadStandaloneHtml = () => {
    const activeUrl = (webhookInput || config.webhookUrl || DEFAULT_WEBHOOK_URL).trim();
    const html = generateStandaloneHtml(activeUrl);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'index.html';
    a.click();
    URL.revokeObjectURL(url);
    setBannerMessage({
      type: 'success',
      text: 'Downloaded standalone index.html. Upload it to Netlify Drop, GitHub Pages, or Cloudflare Pages for free.',
    });
  };

  const handleExportCsv = () => {
    const escapeCsv = (val: string) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = [
      SHEET_HEADERS.map(escapeCsv).join(','),
      ...filteredSubmissions.map((s) => submissionToRow(s).map(escapeCsv).join(',')),
    ];
    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `asiaforms-inquiries-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sharePath = window.location.pathname.replace(/\/admin\/?$/, '/') || '/';
  const customerShareUrl = `${window.location.origin}${sharePath}`;

  return (
    <div className="mx-auto w-full max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      {/* Page Title & Share Link */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Google Sheets Sync &amp; Customer Inquiries
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Send the customer form link to buyers. Every submission is captured here and saved to
            your Google Sheet.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => copyText('customer-link', customerShareUrl)}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-50"
          >
            <Copy className="h-4 w-4 text-slate-500" />
            <span>{copiedKey === 'customer-link' ? 'Copied Customer Link' : 'Copy Customer Form Link'}</span>
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Summary Metric Strip (unboxed, hairline dividers, tabular-nums) */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Total Inquiries</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-slate-900">
            {submissions.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Synced to Google Sheet</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-green-700">{syncedCount}</div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Pending Sync</div>
          <div className="tabular-nums mt-1 text-2xl font-bold text-amber-600">
            {pendingSubmissions.length}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs font-medium text-slate-500">Linked Google Sheet</div>
          <div className="mt-1 truncate text-sm font-semibold text-slate-900">
            {config.spreadsheetTitle || (config.spreadsheetId ? config.spreadsheetId : 'Not linked yet')}
          </div>
          {config.sheetName && (
            <div className="mt-0.5 truncate text-xs text-slate-500">Tab: {config.sheetName}</div>
          )}
        </div>
      </div>

      {bannerMessage && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm font-medium ${
            bannerMessage.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          <span>{bannerMessage.text}</span>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-xs underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Direct Google Sheets Connection Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-50 text-green-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Direct Google Sheets Sync
              </h2>
              <p className="text-xs text-slate-600">
                Sign in with your Google account to create a formatted sheet or append pending
                customer inquiries directly.
              </p>
            </div>
          </div>

          {!needsAuth && user ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-medium text-slate-600">
                Connected: {user.email || user.displayName}
              </span>
              <button
                type="button"
                onClick={handleGoogleLogout}
                className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
              >
                Sign out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button shrink-0"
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
          )}
        </div>

        {(needsAuth || !user) && (
          <p className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            In the Google sign-in popup, make sure to tick the{' '}
            <strong className="font-semibold text-slate-800">
              See, edit, create, and delete all your Google Sheets spreadsheets
            </strong>{' '}
            checkbox before clicking Continue.
          </p>
        )}

        {/* Linked Sheet Actions */}
        {!needsAuth && user && (
          <div className="mt-5 space-y-5">
            {config.spreadsheetId && config.sheetName && (
              <div className="flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="text-xs font-medium text-slate-500">Active Destination Sheet</div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {config.spreadsheetTitle || config.spreadsheetId}
                    <span className="font-normal text-slate-500"> · Tab: {config.sheetName}</span>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleManualSync}
                    disabled={isSyncing || pendingSubmissions.length === 0}
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                    <span>
                      {isSyncing
                        ? 'Syncing...'
                        : `Sync ${pendingSubmissions.length} Pending Row${
                            pendingSubmissions.length === 1 ? '' : 's'
                          }`}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={requestResetHeaders}
                    className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                  >
                    Write Headers
                  </button>
                  <a
                    href={`https://docs.google.com/spreadsheets/d/${config.spreadsheetId}/edit`}
                    target="_blank"
                    rel="noreferrer"
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100"
                  >
                    <span>Open Sheet</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Create new sheet */}
              <div className="rounded-lg border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Option A: Create a New Google Sheet
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Automatically creates a new spreadsheet with all 21 columns (Customer Details + 14
                  Products + Bio Bag Note) formatted and ready.
                </p>
                <button
                  type="button"
                  onClick={handleCreateNewSheet}
                  disabled={isCreatingSheet}
                  className="mt-3 whitespace-nowrap inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {isCreatingSheet
                      ? 'Creating Spreadsheet...'
                      : 'Create "Asiaforms Customer Inquiries" Sheet'}
                  </span>
                </button>
              </div>

              {/* Link existing sheet */}
              <div className="rounded-lg border border-slate-200 p-4">
                <h3 className="text-sm font-semibold text-slate-900">
                  Option B: Link Your Existing Google Sheet
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Paste your Google Sheet URL or ID to fetch its tabs and link it.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={sheetInput}
                    onChange={(e) => setSheetInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleInspectSheet}
                    disabled={isInspectingSheet}
                    className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{isInspectingSheet ? 'Loading...' : 'Load Tabs'}</span>
                  </button>
                </div>

                {sheetMeta && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                    <span className="text-xs font-medium text-slate-700">
                      {sheetMeta.title} · Tab:
                    </span>
                    <select
                      value={selectedTab}
                      onChange={(e) => setSelectedTab(e.target.value)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    >
                      {sheetMeta.sheets.map((s) => (
                        <option key={s.sheetId} value={s.title}>
                          {s.title}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleLinkSelectedTab}
                      className="whitespace-nowrap shrink-0 rounded-md bg-[#2563EB] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Link Sheet
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 24/7 Background Webhook (Google Apps Script) */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-[#2563EB]">
              <Webhook className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                24/7 Instant Auto-Save Webhook (Google Apps Script)
              </h2>
              <p className="text-xs text-slate-600">
                Automatically forwards every customer submit straight to your Google Sheet in real
                time, even when your dashboard is closed.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowWebhookGuide((prev) => !prev)}
            className="whitespace-nowrap shrink-0 self-start rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 sm:self-auto"
          >
            {showWebhookGuide ? 'Hide Setup Script' : 'Show Setup Script (Code.gs)'}
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
          <input
            type="url"
            value={webhookInput}
            onChange={(e) => setWebhookInput(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSaveWebhook}
              disabled={isSavingWebhook}
              className="whitespace-nowrap shrink-0 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
            >
              {isSavingWebhook ? 'Saving...' : 'Save URL'}
            </button>
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={isTestingWebhook}
              className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {isTestingWebhook ? 'Testing...' : 'Test Webhook'}
            </button>
          </div>
        </div>

        {webhookTestResult && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
              webhookTestResult.ok
                ? 'border-green-200 bg-green-50 text-green-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            {webhookTestResult.ok ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{webhookTestResult.message}</span>
          </div>
        )}

        {showWebhookGuide && (
          <div className="mt-4 space-y-3 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-700">
                1. Open your Google Sheet → Extensions → Apps Script → 2. Paste this code → 3.
                Deploy → New deployment → Web app (Execute as: Me, Who has access: Anyone) → 4.
                Paste the Web App URL above.
              </p>
              <button
                type="button"
                onClick={() => copyText('apps-script', APPS_SCRIPT_CODE)}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{copiedKey === 'apps-script' ? 'Copied Code.gs' : 'Copy Code.gs'}</span>
              </button>
            </div>
            <pre className="max-h-64 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {APPS_SCRIPT_CODE}
            </pre>
          </div>
        )}

        {/* Free Publish / Standalone HTML Export */}
        <div className="mt-5 flex flex-col justify-between gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Free Publish (No Credit Card / No Server Needed)
            </h3>
            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
              Download your WhatsApp-themed customer page as a single <code className="font-mono">index.html</code>{' '}
              and upload it for free on Netlify Drop, GitHub Pages, or Cloudflare Pages.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadStandaloneHtml}
            className="whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-lg bg-[#008069] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#075E54]"
          >
            <Download className="h-4 w-4" />
            <span>Download Free index.html</span>
          </button>
        </div>
      </section>

      {/* Customer Submissions Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-200 p-5 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search shop, city, phone..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#2563EB] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  { id: 'all', label: `All (${submissions.length})` },
                  { id: 'pending', label: `Pending (${pendingSubmissions.length})` },
                  { id: 'synced', label: `Synced (${syncedCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredSubmissions.length === 0}
              className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Download CSV</span>
            </button>
            {submissions.length > 0 && (
              <button
                type="button"
                onClick={requestClearAll}
                className="whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Log</span>
              </button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading customer inquiries...</div>
        ) : filteredSubmissions.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-700">
              {submissions.length === 0
                ? 'No customer inquiries submitted yet.'
                : 'No inquiries match your current search or filter.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Share your customer form link so incoming inquiries appear here and sync to Google
              Sheets.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Shop Name</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Selected Products</th>
                  <th className="px-4 py-3">Sheet Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSubmissions.map((sub) => {
                  const selectedCount = Object.values(sub.products || {}).filter(Boolean).length;
                  return (
                    <tr
                      key={sub.id}
                      onClick={() => setSelectedSubmission(sub)}
                      className="cursor-pointer transition-colors hover:bg-slate-50"
                    >
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 text-xs text-slate-600">
                        {formatDisplayDate(sub.submittedAt)}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-900">{sub.shopName}</td>
                      <td className="px-4 py-3 text-slate-600">
                        {sub.city}, {sub.district}
                      </td>
                      <td className="tabular-nums whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-800">
                        {sub.contact}
                      </td>
                      <td className="tabular-nums px-4 py-3 text-xs text-slate-700">
                        {selectedCount} item{selectedCount === 1 ? '' : 's'}
                        {sub.bioBagNote ? ' + note' : ''}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs font-medium">
                        {sub.sheetSynced ? (
                          <span className="inline-flex items-center gap-1.5 text-green-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>Synced</span>
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 text-amber-700"
                            title={sub.syncError || 'Waiting for Google Sheet sync'}
                          >
                            <Clock className="h-3.5 w-3.5" />
                            <span>Pending Sync</span>
                          </span>
                        )}
                      </td>
                      <td
                        className="whitespace-nowrap px-4 py-3 text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => requestDeleteSubmission(sub)}
                          className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                          aria-label={`Delete inquiry from ${sub.shopName}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Submission Detail Drawer Modal */}
      {selectedSubmission && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">{selectedSubmission.shopName}</h3>
                <p className="tabular-nums mt-0.5 text-xs text-slate-500">
                  {selectedSubmission.id} · {formatDisplayDate(selectedSubmission.submittedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmission(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-3 border-b border-slate-200 pb-4 text-sm sm:grid-cols-3">
              <div>
                <div className="text-xs text-slate-500">District</div>
                <div className="font-medium text-slate-900">{selectedSubmission.district}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">City</div>
                <div className="font-medium text-slate-900">{selectedSubmission.city}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Contact Number</div>
                <div className="tabular-nums font-mono font-medium text-slate-900">
                  {selectedSubmission.contact}
                </div>
              </div>
            </div>

            {selectedSubmission.syncError && !selectedSubmission.sheetSynced && (
              <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
                Webhook note: {selectedSubmission.syncError}
              </div>
            )}

            <div className="mt-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Requested Products
              </h4>
              {PRODUCTS.filter((p) => selectedSubmission.products?.[p.name]).length === 0 ? (
                <p className="text-sm text-slate-500">No specific product rows were filled.</p>
              ) : (
                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200">
                  {PRODUCTS.filter((p) => selectedSubmission.products?.[p.name]).map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col justify-between gap-1 px-3.5 py-2.5 text-sm sm:flex-row sm:items-center"
                    >
                      <span className="font-medium text-slate-900">{p.name}</span>
                      <span className="tabular-nums text-xs text-slate-700">
                        {selectedSubmission.products[p.name]}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {selectedSubmission.bioBagNote && (
              <div className="mt-4">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  15) Bio Bag Printing Details &amp; Quantity
                </h4>
                <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
                  {selectedSubmission.bioBagNote}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        confirmLabel={confirmState.confirmLabel}
        destructive={confirmState.destructive}
        isBusy={isConfirmBusy}
        onConfirm={executeConfirm}
        onCancel={() =>
          !isConfirmBusy && setConfirmState((prev) => ({ ...prev, open: false, action: null }))
        }
      />
    </div>
  );
};
