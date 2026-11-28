export interface ProductSpec {
  id: number;
  name: string;
  title: string;
  options: string[];
  qtyPlaceholder?: string;
  pairedOptions?: Array<{
    option: string;
    label: string;
    placeholder: string;
  }>;
}

export const ASIAFORMS_LOGO_URL =
  'https://asiaforms.com/cdn/shop/files/Logo.PC._PNG_300x.png?v=1793686850';

export const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AcJqEcaf2e4NE25MH156rjvZEYiLqLp3gx-N4416Pdq1DaUWDOpNbf7XcKBjqx0BgRLwBk4XLs3B/exec';

export const PRODUCTS: ProductSpec[] = [
  {
    id: 1,
    name: '2 inch - 57mm x 13mtr',
    title: '1) 2 inch - 57mm x 13mtr',
    options: ['Plain 48 GSM', 'Tint Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Qty',
  },
  {
    id: 2,
    name: '3 inch - 79mm x 40mtr',
    title: '2) 3 inch - 79mm x 40mtr',
    options: ['Plain 48 GSM', 'Tint Roll (5 colors)', 'Border Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 3,
    name: '4 inch - 110mm x 90mtr',
    title: '3) 4 inch - 110mm x 90mtr',
    options: ['Plain 48 GSM', 'Tint Roll (5 colors)', 'Border Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 4,
    name: '3 inch - 79mm x 40mtr Printing',
    title: '4) 3 inch - 79mm x 40mtr Printing',
    options: ['Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 5,
    name: '4 inch - 110mm x 90mtr Printing',
    title: '5) 4 inch - 110mm x 90mtr Printing',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 6,
    name: '50mm x 25mm - 2ups - 2500 Stickers/roll',
    title: '6) 50mm x 25mm - 2ups - 2500 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 7,
    name: '35mm x 22mm - 3ups - 5000 Stickers/roll',
    title: '7) 35mm x 22mm - 3ups - 5000 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 8,
    name: '35mm x 25mm - 3ups - 5000 Stickers/roll',
    title: '8) 35mm x 25mm - 3ups - 5000 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 9,
    name: '50mm x 76mm - 2ups - 220gsm Artboard Tag',
    title: '9) 50mm x 76mm - 2ups - 220gsm Artboard Tag',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 10,
    name: '56cm x 70cm - News Print Paper',
    title: '10) 56cm x 70cm - News Print Paper',
    options: [],
    qtyPlaceholder: 'Enter Your Bundle',
  },
  {
    id: 11,
    name: 'Butter Sheet (29 x 19.25)',
    title: '11) Butter Sheet (29 x 19.25)',
    options: [],
    pairedOptions: [
      { option: '6.1 gsm', label: '6.1 gsm', placeholder: '/Reem' },
      { option: '7.3 gsm', label: '7.3 gsm', placeholder: '/Reem' },
    ],
  },
  {
    id: 12,
    name: 'Round Sheet',
    title: '12) Round Sheet',
    options: [
      '6 inch (News Print Paper)',
      '8 inch (News Print Paper)',
      '6 inch (Butter Sheet)',
      '8 inch (Butter Sheet)',
    ],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 13,
    name: '110m x 300mtr Barcode Ribbon',
    title: '13) 110m x 300mtr Barcode Ribbon',
    options: ['Basic Wax', 'Premium Wax', 'Premium Wax Resin'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 14,
    name: 'Bio Bag Plain',
    title: '14) Bio Bag Plain',
    options: ['10 x 14', '13 x 16', '16 x 20', 'Color'],
    qtyPlaceholder: 'Enter Your Kg',
  },
];

export interface SubmissionRecord {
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

export interface AppConfig {
  spreadsheetId: string | null;
  spreadsheetTitle: string | null;
  sheetName: string | null;
  webhookUrl: string;
}
