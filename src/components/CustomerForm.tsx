import React, { useState } from 'react';
import { Check, ChevronDown, Send } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ASIAFORMS_LOGO_URL,
  DEFAULT_WEBHOOK_URL,
  PRODUCTS,
  PRODUCT_SECTIONS,
  ProductSpec,
  SubmissionRecord,
} from '../catalog/products';
import { SuccessCheckmark } from './SuccessCheckmark';

interface CustomerFormProps {
  onSubmitted?: (submission: SubmissionRecord) => void;
}

interface ProductInputState {
  selectedOptions: Record<string, boolean>;
  qty: string;
  pairedQtys: Record<string, string>;
  groupQtys: Record<string, string>;
}

function buildInitialProductState(): Record<number, ProductInputState> {
  const initial: Record<number, ProductInputState> = {};
  for (const p of PRODUCTS) {
    initial[p.id] = {
      selectedOptions: {},
      qty: '',
      pairedQtys: {},
      groupQtys: {},
    };
  }
  return initial;
}

function summarizeProductSelection(
  product: ProductSpec,
  st: ProductInputState
): { hasValue: boolean; summary: string; payloadValue: string } {
  const chosenOptions: string[] = [];

  if (product.optionGroups) {
    for (const grp of product.optionGroups) {
      for (const opt of grp.options) {
        if (st.selectedOptions[opt]) chosenOptions.push(opt);
      }
    }
  } else if (product.pairedOptions) {
    for (const po of product.pairedOptions) {
      if (st.selectedOptions[po.option]) chosenOptions.push(po.option);
    }
  } else {
    for (const opt of product.options) {
      if (st.selectedOptions[opt]) chosenOptions.push(opt);
    }
  }

  const qtys: string[] = [];
  if (product.optionGroups) {
    for (const grp of product.optionGroups) {
      const val = (st.groupQtys[grp.id] || '').trim();
      if (val) qtys.push(`${grp.label}: ${val}`);
    }
  } else if (product.pairedOptions) {
    for (const po of product.pairedOptions) {
      const val = (st.pairedQtys[po.label] || '').trim();
      if (val) qtys.push(`${po.label}: ${val}`);
    }
  } else {
    const val = st.qty.trim();
    if (val) qtys.push(val);
  }

  const hasValue = chosenOptions.length > 0 || qtys.length > 0;
  const parts: string[] = [];
  if (chosenOptions.length) parts.push(chosenOptions.join(', '));
  if (qtys.length) parts.push(`Qty: ${qtys.join(', ')}`);

  const payloadValue = hasValue
    ? [
        chosenOptions.length ? `Type: ${chosenOptions.join(', ')}` : '',
        qtys.length ? `Qty: ${qtys.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' | ')
    : '';

  return {
    hasValue,
    summary: parts.join(' · '),
    payloadValue,
  };
}

export const CustomerForm: React.FC<CustomerFormProps> = ({ onSubmitted }) => {
  const [logoError, setLogoError] = useState(false);

  const [shopName, setShopName] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [contact, setContact] = useState('');
  const [bioBagNote, setBioBagNote] = useState('');
  const [productStates, setProductStates] = useState<Record<number, ProductInputState>>(
    buildInitialProductState
  );
  // 1..14 for products, 15 for Bio Bag Printing Details & Quantity
  const [openProductId, setOpenProductId] = useState<number | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRecord, setSubmittedRecord] = useState<SubmissionRecord | null>(null);

  const toggleOption = (productId: number, option: string) => {
    setProductStates((prev) => {
      const current = prev[productId];
      return {
        ...prev,
        [productId]: {
          ...current,
          selectedOptions: {
            ...current.selectedOptions,
            [option]: !current.selectedOptions[option],
          },
        },
      };
    });
  };

  const updateQty = (productId: number, value: string) => {
    setProductStates((prev) => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        qty: value,
      },
    }));
  };

  const updatePairedQty = (productId: number, label: string, value: string) => {
    setProductStates((prev) => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        pairedQtys: {
          ...prev[productId].pairedQtys,
          [label]: value,
        },
      },
    }));
  };

  const updateGroupQty = (productId: number, groupId: string, value: string) => {
    setProductStates((prev) => ({
      ...prev,
      [productId]: {
        ...prev[productId],
        groupQtys: {
          ...prev[productId].groupQtys,
          [groupId]: value,
        },
      },
    }));
  };

  const selectedProductCount =
    PRODUCTS.filter((p) => summarizeProductSelection(p, productStates[p.id]).hasValue).length +
    (bioBagNote.trim() ? 1 : 0);

  const collectProductsPayload = (): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const p of PRODUCTS) {
      out[p.name] = summarizeProductSelection(p, productStates[p.id]).payloadValue;
    }
    return out;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const digits = contact.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) {
      setErrorMsg('Please enter a valid Contact Number (at least 7 digits).');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        shopName: shopName.trim(),
        district: district.trim(),
        city: city.trim(),
        contact: contact.trim(),
        products: collectProductsPayload(),
        bioBagNote: bioBagNote.trim(),
      };

      let createdSubmission: SubmissionRecord | null = null;
      let usedStaticFallback = false;

      try {
        const res = await fetch('/api/submissions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const contentType = res.headers.get('content-type') || '';
        if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
          usedStaticFallback = true;
        } else {
          const data = await res.json();
          if (!res.ok) {
            throw new Error(data?.error || 'Failed to submit. Please try again.');
          }
          createdSubmission = data.submission as SubmissionRecord;
        }
      } catch (apiErr) {
        if (apiErr instanceof Error && apiErr.message.includes('Failed to submit')) {
          throw apiErr;
        }
        usedStaticFallback = true;
      }

      if (usedStaticFallback || !createdSubmission) {
        let webhookUrl = import.meta.env.VITE_APPS_SCRIPT_URL || DEFAULT_WEBHOOK_URL;
        try {
          const storedCfg = localStorage.getItem('asiaforms_config');
          if (storedCfg) {
            const parsed = JSON.parse(storedCfg) as { webhookUrl?: string };
            if (parsed.webhookUrl) webhookUrl = parsed.webhookUrl;
          }
        } catch {
          // ignore storage read error
        }

        const fallbackRecord: SubmissionRecord = {
          id: `AF-${Date.now().toString(36).toUpperCase()}`,
          submittedAt: new Date().toISOString(),
          ...payload,
          sheetSynced: false,
          syncMethod: null,
          syncedAt: null,
          syncError: null,
        };

        if (webhookUrl && webhookUrl.startsWith('https://script.google.com/')) {
          await fetch(webhookUrl, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain;charset=utf-8' },
            body: JSON.stringify(fallbackRecord),
          });
          fallbackRecord.sheetSynced = true;
          fallbackRecord.syncMethod = 'apps_script';
          fallbackRecord.syncedAt = new Date().toISOString();
        }

        try {
          const prevRaw = localStorage.getItem('asiaforms_submissions');
          const prevList = prevRaw ? (JSON.parse(prevRaw) as SubmissionRecord[]) : [];
          localStorage.setItem(
            'asiaforms_submissions',
            JSON.stringify([fallbackRecord, ...prevList])
          );
        } catch {
          // ignore storage write error
        }

        createdSubmission = fallbackRecord;
      }

      setShopName('');
      setDistrict('');
      setCity('');
      setContact('');
      setBioBagNote('');
      setProductStates(buildInitialProductState());
      setOpenProductId(null);
      setSubmittedRecord(createdSubmission);
      onSubmitted?.(createdSubmission);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Submit failed. Please check your internet connection and try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderProductRow = (product: ProductSpec) => {
    const st = productStates[product.id];
    const isOpen = openProductId === product.id;
    const { hasValue, summary } = summarizeProductSelection(product, st);

    return (
      <div
        key={product.id}
        className={`transition-colors ${
          isOpen ? 'bg-[#F0FDF4]/60' : hasValue ? 'bg-[#E7FCEB]/55' : 'bg-white'
        }`}
      >
        {/* Product Title Trigger Row */}
        <button
          type="button"
          onClick={() => setOpenProductId(isOpen ? null : product.id)}
          aria-expanded={isOpen}
          className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#008069] sm:px-5"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {hasValue && (
                <Check className="h-4 w-4 shrink-0 text-[#008069]" aria-hidden="true" />
              )}
              <span className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">
                {product.title}
              </span>
            </div>
            {!isOpen && hasValue && (
              <div className="tabular-nums mt-0.5 truncate pl-6 text-xs font-medium text-[#008069]">
                {summary}
              </div>
            )}
          </div>

          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
              isOpen ? 'rotate-180 text-[#008069]' : ''
            }`}
            aria-hidden="true"
          />
        </button>

        {/* Expanded Options + QTY Drawer */}
        {isOpen && (
          <div className="border-t border-slate-200/80 bg-white px-4 py-3.5 sm:px-5">
            {product.optionGroups ? (
              <div className="space-y-4">
                {product.optionGroups.map((grp) => (
                  <div
                    key={grp.id}
                    className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                  >
                    <div className="flex flex-wrap gap-2">
                      {grp.options.map((option) => {
                        const checked = Boolean(st.selectedOptions[option]);
                        return (
                          <label
                            key={option}
                            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                              checked
                                ? 'border-[#008069] bg-[#E7FCEB] font-semibold text-[#075E54]'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleOption(product.id, option)}
                              className="h-4 w-4 accent-[#008069]"
                            />
                            <span>{option}</span>
                          </label>
                        );
                      })}
                    </div>

                    <input
                      type="text"
                      value={st.groupQtys[grp.id] || ''}
                      onChange={(e) => updateGroupQty(product.id, grp.id, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setOpenProductId(null);
                        }
                      }}
                      placeholder={grp.qtyPlaceholder}
                      className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                    />
                  </div>
                ))}

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setOpenProductId(null)}
                    className="whitespace-nowrap shrink-0 min-h-[44px] rounded-xl bg-[#008069] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#075E54]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : product.pairedOptions ? (
              <div className="space-y-3">
                {product.pairedOptions.map((po) => {
                  const checked = Boolean(st.selectedOptions[po.option]);
                  return (
                    <div
                      key={po.option}
                      className="flex flex-col gap-2 sm:flex-row sm:items-center"
                    >
                      <label
                        className={`inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm transition-colors sm:min-w-[140px] ${
                          checked
                            ? 'border-[#008069] bg-[#E7FCEB] font-semibold text-[#075E54]'
                            : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOption(product.id, po.option)}
                          className="h-4 w-4 accent-[#008069]"
                        />
                        <span>{po.option}</span>
                      </label>

                      <div className="flex-1">
                        <input
                          type="text"
                          value={st.pairedQtys[po.label] || ''}
                          onChange={(e) => updatePairedQty(product.id, po.label, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              setOpenProductId(null);
                            }
                          }}
                          placeholder={`QTY (${po.placeholder})`}
                          className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setOpenProductId(null)}
                    className="whitespace-nowrap shrink-0 min-h-[44px] rounded-xl bg-[#008069] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#075E54]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {product.options.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {product.options.map((option) => {
                      const checked = Boolean(st.selectedOptions[option]);
                      return (
                        <label
                          key={option}
                          className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium transition-colors sm:text-sm ${
                            checked
                              ? 'border-[#008069] bg-[#E7FCEB] font-semibold text-[#075E54]'
                              : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleOption(product.id, option)}
                            className="h-4 w-4 accent-[#008069]"
                          />
                          <span>{option}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={st.qty}
                    onChange={(e) => updateQty(product.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        setOpenProductId(null);
                      }
                    }}
                    placeholder={product.qtyPlaceholder || 'Enter Your Quantity'}
                    className="tabular-nums min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setOpenProductId(null)}
                    className="whitespace-nowrap shrink-0 min-h-[44px] rounded-xl bg-[#008069] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#075E54]"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const isBioBag15Open = openProductId === 15;
  const hasBioBagNote = bioBagNote.trim().length > 0;

  return (
    <div className="min-h-screen bg-[#EFEAE2] px-3 py-5 sm:px-4 sm:py-8">
      <div className="mx-auto w-full max-w-[600px]">
        <form onSubmit={handleSubmit} className="space-y-3.5">
          {/* WhatsApp Brand Card: Centered larger logo + single H1 */}
          <div className="overflow-hidden rounded-2xl border border-[#D1D7DB] bg-white shadow-sm">
            <div className="h-2 w-full bg-[#075E54]" />
            <div className="px-5 py-6 text-center sm:px-8 sm:py-7">
              {!logoError ? (
                <img
                  src={ASIAFORMS_LOGO_URL}
                  alt="Asiaforms logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="mx-auto mb-4 block h-24 w-auto max-w-[300px] object-contain sm:h-28"
                />
              ) : (
                <div className="mx-auto mb-4 inline-flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#075E54] text-lg font-bold text-white">
                    AF
                  </div>
                  <span className="text-2xl font-bold tracking-tight text-[#075E54]">
                    ASIAFORMS
                  </span>
                </div>
              )}

              <h1
                className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl"
                style={{ textWrap: 'balance' }}
              >
                Fill பண்ணுங்க... Offer Price தெரிஞ்சுக்கோங்க...
              </h1>
            </div>
          </div>

          {/* Step 1: Shop Contact Card */}
          <div className="rounded-2xl border border-[#D1D7DB] bg-white p-4 shadow-sm sm:p-5">
            <h2 className="mb-3.5 text-sm font-bold text-[#075E54]">Your Shop Details</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="shopName"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Shop Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="shopName"
                  type="text"
                  name="shopName"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Enter Your Shop Name"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="contact"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Contact Number <span className="text-red-600">*</span>
                </label>
                <input
                  id="contact"
                  type="tel"
                  name="contact"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="Enter Your Contact Number"
                  required
                  className="tabular-nums min-h-[44px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="district"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  District <span className="text-red-600">*</span>
                </label>
                <input
                  id="district"
                  type="text"
                  name="district"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="Enter Your District"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                />
              </div>

              <div>
                <label htmlFor="city" className="mb-1 block text-xs font-semibold text-slate-700">
                  City <span className="text-red-600">*</span>
                </label>
                <input
                  id="city"
                  type="text"
                  name="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Enter Your City"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                />
              </div>
            </div>
          </div>

          {/* Step 2: Sectioned Accordion Product List */}
          <div className="overflow-hidden rounded-2xl border border-[#D1D7DB] bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 sm:px-5">
              <div>
                <h2 className="text-sm font-bold text-[#075E54]">Select Products</h2>
                <p className="text-xs text-slate-500">Tap any product to choose options &amp; qty</p>
              </div>
              {selectedProductCount > 0 && (
                <span className="tabular-nums text-xs font-semibold text-[#008069]">
                  {selectedProductCount} selected
                </span>
              )}
            </div>

            <div>
              {PRODUCT_SECTIONS.map((sectionName) => {
                const sectionProducts = PRODUCTS.filter((p) => p.section === sectionName);
                const isBioBagSection = sectionName === 'Bio Bag';

                return (
                  <div key={sectionName} className="border-b border-slate-200 last:border-b-0">
                    <div className="border-b border-slate-200 bg-[#F4F6F5] px-4 py-2.5 sm:px-5">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#075E54]">
                        {sectionName}
                      </h3>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {sectionProducts.map((product) => renderProductRow(product))}

                      {/* Item 15 inside Bio Bag Section */}
                      {isBioBagSection && (
                        <div
                          className={`transition-colors ${
                            isBioBag15Open
                              ? 'bg-[#F0FDF4]/60'
                              : hasBioBagNote
                              ? 'bg-[#E7FCEB]/55'
                              : 'bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setOpenProductId(isBioBag15Open ? null : 15)}
                            aria-expanded={isBioBag15Open}
                            className="flex min-h-[50px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-50/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#008069] sm:px-5"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                {hasBioBagNote && (
                                  <Check
                                    className="h-4 w-4 shrink-0 text-[#008069]"
                                    aria-hidden="true"
                                  />
                                )}
                                <span className="text-[14px] font-semibold text-slate-900 sm:text-[15px]">
                                  15) Bio Bag Printing Details &amp; Quantity
                                </span>
                              </div>
                              {!isBioBag15Open && hasBioBagNote && (
                                <div className="mt-0.5 truncate pl-6 text-xs font-medium text-[#008069]">
                                  {bioBagNote.trim()}
                                </div>
                              )}
                            </div>

                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 ${
                                isBioBag15Open ? 'rotate-180 text-[#008069]' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          {isBioBag15Open && (
                            <div className="border-t border-slate-200/80 bg-white px-4 py-3.5 sm:px-5">
                              <p className="mb-2 text-xs leading-relaxed text-slate-600">
                                *If you need printed color bio bags, please share your quality
                                requirements and other details.
                              </p>
                              <textarea
                                id="bioBagNote"
                                name="bioBagNote"
                                rows={3}
                                value={bioBagNote}
                                onChange={(e) => setBioBagNote(e.target.value)}
                                placeholder="Enter printing details & quantity..."
                                className="w-full rounded-xl border border-slate-300 bg-[#F8FAFC] px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#008069] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008069]/20"
                              />
                              <div className="mt-2.5 flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setOpenProductId(null)}
                                  className="whitespace-nowrap shrink-0 min-h-[44px] rounded-xl bg-[#008069] px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#075E54]"
                                >
                                  Done
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700"
            >
              {errorMsg}
            </div>
          )}

          {/* Submit Action */}
          <div className="pt-1">
            <button
              type="submit"
              disabled={isSubmitting}
              className="whitespace-nowrap flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#008069] px-6 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#075E54] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#008069] focus-visible:ring-offset-2 disabled:cursor-wait disabled:opacity-60"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{isSubmitting ? 'Submitting...' : 'Get an Offer Price'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* WhatsApp-style Confirmation Modal */}
      <AnimatePresence>
        {submittedRecord && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="submission-success-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 8 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="w-full max-w-[400px] rounded-2xl border border-slate-200 bg-white px-7 py-8 text-center shadow-2xl"
            >
              <SuccessCheckmark />
              <motion.h3
                id="submission-success-title"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.35, duration: 0.25 }}
                className="mb-2 text-2xl font-bold text-slate-900"
              >
                Successfully Submitted
              </motion.h3>
              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.42, duration: 0.25 }}
                className="mb-3 text-sm leading-relaxed text-slate-600 sm:text-base"
              >
                Our sales executive will call you shortly.
              </motion.p>
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.48, duration: 0.25 }}
                className="tabular-nums mb-6 font-mono text-xs text-slate-500"
              >
                Reference ID: {submittedRecord.id}
              </motion.p>
              <button
                type="button"
                onClick={() => setSubmittedRecord(null)}
                className="whitespace-nowrap w-full rounded-xl bg-[#008069] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#075E54]"
              >
                OK
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
