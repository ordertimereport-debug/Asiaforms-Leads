import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AcJqEcaf2e4NE25MH156rjvZEYiLqLp3gx-N4416Pdq1DaUWDOpNbf7XcKBjqx0BgRLwBk4XLs3B/exec';

interface SubmissionRecord {
  id: string;
  submittedAt: string;
  shopName: string;
  district: string;
  city: string;
  contact: string;
  products: Record<string, string>;
  bioBagNote: string;
  sheetSynced: boolean;
  syncMethod: 'apps_script' | 'google_sheets_api' | null;
  syncedAt: string | null;
  syncError: string | null;
}

interface AppConfig {
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  sheetName: string | null;
  webhookUrl: string;
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readSubmissions(): SubmissionRecord[] {
  ensureDataDir();
  if (!fs.existsSync(SUBMISSIONS_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(SUBMISSIONS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSubmissions(list: SubmissionRecord[]): void {
  ensureDataDir();
  fs.writeFileSync(SUBMISSIONS_FILE, JSON.stringify(list, null, 2), 'utf-8');
}

function readConfig(): AppConfig {
  ensureDataDir();
  const fallback: AppConfig = {
    spreadsheetId: null,
    spreadsheetTitle: null,
    sheetName: null,
    webhookUrl: DEFAULT_WEBHOOK_URL,
  };
  if (!fs.existsSync(CONFIG_FILE)) {
    return fallback;
  }
  try {
    const raw = fs.readFileSync(CONFIG_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<AppConfig>;
    return {
      spreadsheetId: parsed.spreadsheetId ?? null,
      spreadsheetTitle: parsed.spreadsheetTitle ?? null,
      sheetName: parsed.sheetName ?? null,
      webhookUrl: typeof parsed.webhookUrl === 'string' ? parsed.webhookUrl : DEFAULT_WEBHOOK_URL,
    };
  } catch {
    return fallback;
  }
}

function writeConfig(cfg: AppConfig): void {
  ensureDataDir();
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf-8');
}

async function forwardToAppsScript(
  webhookUrl: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; error: string | null; statusCode?: number }> {
  const trimmed = webhookUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'No Apps Script webhook URL configured.' };
  }
  if (!trimmed.startsWith('https://script.google.com/')) {
    return { ok: false, error: 'Webhook URL must start with https://script.google.com/' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(trimmed, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const text = await response.text();
    const looksLikeGoogleAuthPage =
      text.includes('ServiceLogin') ||
      text.includes('accounts.google.com') ||
      text.includes('Sign in - Google Accounts');

    if (looksLikeGoogleAuthPage || response.status === 401 || response.status === 403) {
      return {
        ok: false,
        statusCode: response.status,
        error:
          'Google Apps Script requires public access ("Who has access: Anyone") or returned a login page.',
      };
    }

    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        error: `Apps Script responded with HTTP ${response.status}.`,
      };
    }

    try {
      const json = JSON.parse(text) as { result?: string; status?: string; ok?: boolean; error?: string };
      if (json.result === 'error' || json.ok === false || json.error) {
        return {
          ok: false,
          statusCode: response.status,
          error: json.error || 'Apps Script returned an error response.',
        };
      }
      return { ok: true, statusCode: response.status, error: null };
    } catch {
      if (text.toLowerCase().includes('page not found') || text.toLowerCase().includes('script function not found')) {
        return {
          ok: false,
          statusCode: response.status,
          error: 'Apps Script deployment URL was not found or has no doPost(e) handler.',
        };
      }
      return { ok: true, statusCode: response.status, error: null };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error calling Apps Script';
    return { ok: false, error: msg };
  } finally {
    clearTimeout(timeout);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/submissions', (_req: Request, res: Response) => {
    const submissions = readSubmissions();
    const config = readConfig();
    res.json({ submissions, config });
  });

  app.post('/api/submissions', async (req: Request, res: Response) => {
    const body = req.body as Partial<{
      shopName: string;
      district: string;
      city: string;
      contact: string;
      products: Record<string, string>;
      bioBagNote: string;
    }>;

    const shopName = typeof body.shopName === 'string' ? body.shopName.trim() : '';
    const district = typeof body.district === 'string' ? body.district.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const contact = typeof body.contact === 'string' ? body.contact.trim() : '';
    const bioBagNote = typeof body.bioBagNote === 'string' ? body.bioBagNote.trim() : '';
    const products =
      body.products && typeof body.products === 'object' && !Array.isArray(body.products)
        ? body.products
        : {};

    if (!shopName || !district || !city || !contact) {
      res.status(400).json({
        error: 'Shop Name, District, City, and Contact Number are required.',
      });
      return;
    }

    const cleanDigits = contact.replace(/\D/g, '');
    if (cleanDigits.length < 7 || cleanDigits.length > 15) {
      res.status(400).json({
        error: 'Please enter a valid Contact Number.',
      });
      return;
    }

    const id = `AF-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    const record: SubmissionRecord = {
      id,
      submittedAt: new Date().toISOString(),
      shopName,
      district,
      city,
      contact,
      products,
      bioBagNote,
      sheetSynced: false,
      syncMethod: null,
      syncedAt: null,
      syncError: null,
    };

    const config = readConfig();
    if (config.webhookUrl && config.webhookUrl.trim()) {
      const result = await forwardToAppsScript(config.webhookUrl, {
        id: record.id,
        submittedAt: record.submittedAt,
        shopName: record.shopName,
        district: record.district,
        city: record.city,
        contact: record.contact,
        products: record.products,
        bioBagNote: record.bioBagNote,
      });

      if (result.ok) {
        record.sheetSynced = true;
        record.syncMethod = 'apps_script';
        record.syncedAt = new Date().toISOString();
        record.syncError = null;
      } else {
        record.syncError = result.error;
      }
    }

    const existing = readSubmissions();
    existing.unshift(record);
    writeSubmissions(existing);

    res.status(201).json({ ok: true, submission: record });
  });

  app.post('/api/submissions/mark-synced', (req: Request, res: Response) => {
    const body = req.body as { ids?: unknown; syncMethod?: 'google_sheets_api' | 'apps_script' };
    if (!Array.isArray(body.ids)) {
      res.status(400).json({ error: 'ids array is required.' });
      return;
    }
    const idSet = new Set(body.ids.filter((id): id is string => typeof id === 'string'));
    const now = new Date().toISOString();
    const list = readSubmissions().map((item) =>
      idSet.has(item.id)
        ? {
            ...item,
            sheetSynced: true,
            syncMethod: body.syncMethod || 'google_sheets_api',
            syncedAt: now,
            syncError: null,
          }
        : item
    );
    writeSubmissions(list);
    res.json({ ok: true, submissions: list });
  });

  app.delete('/api/submissions/:id', (req: Request, res: Response) => {
    const { id } = req.params;
    const list = readSubmissions();
    const next = list.filter((item) => item.id !== id);
    if (next.length === list.length) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }
    writeSubmissions(next);
    res.json({ ok: true, submissions: next });
  });

  app.post('/api/submissions/clear', (_req: Request, res: Response) => {
    writeSubmissions([]);
    res.json({ ok: true, submissions: [] });
  });

  app.put('/api/config', (req: Request, res: Response) => {
    const body = req.body as Partial<AppConfig>;
    const current = readConfig();
    const next: AppConfig = {
      spreadsheetId:
        body.spreadsheetId !== undefined ? body.spreadsheetId : current.spreadsheetId,
      spreadsheetTitle:
        body.spreadsheetTitle !== undefined ? body.spreadsheetTitle : current.spreadsheetTitle,
      sheetName: body.sheetName !== undefined ? body.sheetName : current.sheetName,
      webhookUrl: typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : current.webhookUrl,
    };
    writeConfig(next);
    res.json({ ok: true, config: next });
  });

  app.post('/api/webhook/test', async (req: Request, res: Response) => {
    const body = req.body as { webhookUrl?: string };
    const urlToTest =
      typeof body.webhookUrl === 'string' ? body.webhookUrl.trim() : readConfig().webhookUrl;

    if (!urlToTest) {
      res.status(400).json({ ok: false, error: 'Please enter a Google Apps Script Web App URL.' });
      return;
    }

    const result = await forwardToAppsScript(urlToTest, {
      id: `TEST-${Date.now().toString(36).toUpperCase()}`,
      submittedAt: new Date().toISOString(),
      shopName: 'Test Verification Entry',
      district: 'Chennai',
      city: 'Chennai',
      contact: '9999999999',
      products: { '2 inch - 57mm x 13mtr': 'Type: Plain 48 GSM | Qty: 10' },
      bioBagNote: 'Webhook connection test from Asiaforms Admin',
    });

    res.json(result);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Asiaforms server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
