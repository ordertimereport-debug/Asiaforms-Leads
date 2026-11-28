import { PRODUCTS, SubmissionRecord } from '../catalog/products';

export const SHEET_HEADERS: string[] = [
  'Submission ID',
  'Submitted At',
  'Shop Name',
  'District',
  'City',
  'Contact Number',
  ...PRODUCTS.map((p) => p.name),
  'Bio Bag Printing Details & Quantity',
];

export function formatDisplayDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export function submissionToRow(sub: SubmissionRecord): string[] {
  return [
    sub.id,
    formatDisplayDate(sub.submittedAt),
    sub.shopName,
    sub.district,
    sub.city,
    sub.contact,
    ...PRODUCTS.map((p) => sub.products?.[p.name] || ''),
    sub.bioBagNote || '',
  ];
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (match && match[1]) {
    return match[1];
  }
  if (/^[a-zA-Z0-9-_]{20,}$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

export interface SpreadsheetMeta {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: Array<{ sheetId: number; title: string }>;
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMeta> {
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title)`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Unable to read Google Spreadsheet metadata.');
  }

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title || 'Untitled Spreadsheet',
    spreadsheetUrl:
      data.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets || []).map((s: { properties: { sheetId: number; title: string } }) => ({
      sheetId: s.properties.sheetId,
      title: s.properties.title,
    })),
  };
}

export async function createAsiaformsSpreadsheet(
  accessToken: string,
  title = 'Asiaforms - Customer Offer Inquiries'
): Promise<{ spreadsheetId: string; title: string; sheetName: string; spreadsheetUrl: string }> {
  const sheetName = 'Customer Inquiries';

  const createRes = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        {
          properties: {
            title: sheetName,
            gridProperties: {
              frozenRowCount: 1,
            },
          },
        },
      ],
    }),
  });

  const created = await createRes.json();
  if (!createRes.ok) {
    throw new Error(created?.error?.message || 'Failed to create Google Spreadsheet.');
  }

  const spreadsheetId = created.spreadsheetId as string;
  const sheetId = created.sheets?.[0]?.properties?.sheetId ?? 0;

  await writeHeaders(accessToken, spreadsheetId, sheetName);

  await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requests: [
        {
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: 1,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.145, green: 0.388, blue: 0.922 },
                textFormat: {
                  foregroundColor: { red: 1, green: 1, blue: 1 },
                  bold: true,
                },
              },
            },
            fields: 'userEnteredFormat(backgroundColor,textFormat)',
          },
        },
      ],
    }),
  });

  return {
    spreadsheetId,
    title: created.properties?.title || title,
    sheetName,
    spreadsheetUrl:
      created.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export async function writeHeaders(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string
): Promise<void> {
  const range = `'${sheetName.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: [SHEET_HEADERS],
      }),
    }
  );
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || 'Failed to write header row to Google Sheet.');
  }
}

export async function ensureHeadersIfEmpty(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string
): Promise<boolean> {
  const range = `'${sheetName.replace(/'/g, "''")}'!A1:U1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err?.error?.message || 'Failed to inspect sheet headers.');
  }
  const data = await res.json();
  const hasRow1 = Array.isArray(data.values) && data.values.length > 0 && data.values[0].length > 0;
  if (!hasRow1) {
    await writeHeaders(accessToken, spreadsheetId, sheetName);
    return true;
  }
  return false;
}

export async function appendSubmissionsToSheet(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
  submissions: SubmissionRecord[]
): Promise<number> {
  if (submissions.length === 0) return 0;

  await ensureHeadersIfEmpty(accessToken, spreadsheetId, sheetName);

  const range = `'${sheetName.replace(/'/g, "''")}'!A1`;
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        values: submissions.map(submissionToRow),
      }),
    }
  );

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error?.message || 'Failed to append rows to Google Sheet.');
  }

  return submissions.length;
}

export const APPS_SCRIPT_CODE = `// Asiaforms Customer Inquiry -> Google Sheets Apps Script
// Paste this into Extensions > Apps Script inside your Google Sheet,
// then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).

const PRODUCT_COLUMNS = [
  "2 inch - 57mm x 13mtr",
  "3 inch - 79mm x 40mtr",
  "4 inch - 110mm x 90mtr",
  "3 inch - 79mm x 40mtr Printing",
  "4 inch - 110mm x 90mtr Printing",
  "50mm x 25mm - 2ups - 2500 Stickers/roll",
  "35mm x 22mm - 3ups - 5000 Stickers/roll",
  "35mm x 25mm - 3ups - 5000 Stickers/roll",
  "50mm x 76mm - 2ups - 220gsm Artboard Tag",
  "110mm Barcode Ribbons",
  "56cm x 70cm - News Print Paper",
  "Butter Sheet (29 x 19.25)",
  "Round Sheet",
  "Bio Bag Plain"
];

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var headers = [
      "Submission ID",
      "Submitted At",
      "Shop Name",
      "District",
      "City",
      "Contact Number"
    ].concat(PRODUCT_COLUMNS).concat(["Bio Bag Printing Details & Quantity"]);

    if (sheet.getLastRow() === 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length)
        .setFontWeight("bold")
        .setBackground("#2563EB")
        .setFontColor("#FFFFFF");
      sheet.setFrozenRows(1);
    }

    var data = JSON.parse(e.postData.contents);
    var products = data.products || {};

    var row = [
      data.id || "",
      data.submittedAt ? new Date(data.submittedAt) : new Date(),
      data.shopName || "",
      data.district || "",
      data.city || "",
      data.contact || ""
    ];

    PRODUCT_COLUMNS.forEach(function(name) {
      row.push(products[name] || "");
    });

    row.push(data.bioBagNote || "");
    sheet.appendRow(row);

    return ContentService
      .createTextOutput(JSON.stringify({ result: "success" }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ result: "error", error: err.toString() }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
