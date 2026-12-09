export interface OptionGroupSpec {
  id: string;
  label: string;
  options: string[];
  qtyPlaceholder: string;
}

export interface ProductSpec {
  id: number;
  section: string;
  name: string;
  title: string;
  options: string[];
  qtyPlaceholder?: string;
  pairedOptions?: Array<{
    option: string;
    label: string;
    placeholder: string;
  }>;
  optionGroups?: OptionGroupSpec[];
}

export const PRODUCT_SECTIONS = [
  'Billing Roll Products',
  'Stickers and Tags',
  'Barcode Ribbons',
  'News Print Papers & Butter Sheets',
  'Bio Bag',
] as const;

export const ASIAFORMS_LOGO_URL =
  'https://asiaforms.com/cdn/shop/files/Logo.PC._PNG_300x.png?v=1793686850';

export const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbxZ8s3kurXLPHzQywGe4bClxQOhLgxI7yMJZIzShgObD3GNAFrmM1bXdvjMwbpLQmHJgA/exec';

export const PRODUCTS: ProductSpec[] = [
  {
    id: 1,
    section: 'Billing Roll Products',
    name: '2 inch - 57mm x 13mtr',
    title: '1) 2 inch - 57mm x 13mtr',
    options: ['Plain 48 GSM', 'Tint Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Qty',
  },
  {
    id: 2,
    section: 'Billing Roll Products',
    name: '3 inch - 79mm x 40mtr',
    title: '2) 3 inch - 79mm x 40mtr',
    options: ['Plain 48 GSM', 'Plain 55 GSM', 'Tint Roll (5 colors)', 'Border Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 3,
    section: 'Billing Roll Products',
    name: '4 inch - 110mm x 90mtr',
    title: '3) 4 inch - 110mm x 90mtr',
    options: ['Plain 55 GSM', 'Tint Roll (5 colors)', 'Border Roll (5 colors)'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 4,
    section: 'Billing Roll Products',
    name: '3 inch - 79mm x 40mtr Printing',
    title: '4) 3 inch - 79mm x 40mtr Printing',
    options: ['Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 5,
    section: 'Billing Roll Products',
    name: '4 inch - 110mm x 90mtr Printing',
    title: '5) 4 inch - 110mm x 90mtr Printing',
    options: ['Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 6,
    section: 'Stickers and Tags',
    name: '50mm x 25mm - 2ups - 2500 Stickers/roll',
    title: '6) 50mm x 25mm - 2ups - 2500 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 7,
    section: 'Stickers and Tags',
    name: '35mm x 22mm - 3ups - 5000 Stickers/roll',
    title: '7) 35mm x 22mm - 3ups - 5000 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 8,
    section: 'Stickers and Tags',
    name: '35mm x 25mm - 3ups - 5000 Stickers/roll',
    title: '8) 35mm x 25mm - 3ups - 5000 Stickers/roll',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 9,
    section: 'Stickers and Tags',
    name: '50mm x 76mm - 2ups - 220gsm Artboard Tag',
    title: '9) 50mm x 76mm - 2ups - 220gsm Artboard Tag',
    options: ['Plain', 'Single Color', 'Double Color', 'Multi Color'],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 10,
    section: 'Barcode Ribbons',
    name: '110mm Barcode Ribbons',
    title: '10) 110mm Barcode Ribbons',
    options: [],
    optionGroups: [
      {
        id: '300mtr',
        label: '300mtr',
        options: ['300mtr Premium Wax', '300mtr Premium Wax Resin'],
        qtyPlaceholder: 'Enter 300mtr Qty',
      },
      {
        id: '74mtr',
        label: '74mtr',
        options: ['74mtr Premium Wax', '74mtr Premium Wax Resin'],
        qtyPlaceholder: 'Enter 74mtr Qty',
      },
    ],
  },
  {
    id: 11,
    section: 'News Print Papers & Butter Sheets',
    name: '56cm x 70cm - News Print Paper',
    title: '11) 56cm x 70cm - News Print Paper',
    options: [],
    qtyPlaceholder: 'Enter Your Bundle',
  },
  {
    id: 12,
    section: 'News Print Papers & Butter Sheets',
    name: 'Butter Sheet (29 x 19.25)',
    title: '12) Butter Sheet (29 x 19.25)',
    options: [],
    pairedOptions: [
      { option: '6.1 gsm', label: '6.1 gsm', placeholder: '/Reem' },
      { option: '7.3 gsm', label: '7.3 gsm', placeholder: '/Reem' },
    ],
  },
  {
    id: 13,
    section: 'News Print Papers & Butter Sheets',
    name: 'Round Sheet',
    title: '13) Round Sheet',
    options: [
      '6 inch (News Print Paper)',
      '8 inch (News Print Paper)',
      '6 inch (Butter Sheet)',
      '8 inch (Butter Sheet)',
    ],
    qtyPlaceholder: 'Enter Your Quantity',
  },
  {
    id: 14,
    section: 'Bio Bag',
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
