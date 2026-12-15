export const PWA_EXPENSE_CATEGORIES = [
  'Pesticide/Fertilizer',
  'Labor/Wages',
  'Petrol/Diesel/Fuel',
  'Transportation',
  'Electricity',
  'Seeds/Planting Material',
  'Other/Miscellaneous',
] as const;

export const PWA_PAYMENT_METHOD_OPTIONS = [
  { value: 'cash', labelKey: 'payment_method.cash', fallback: 'Cash' },
  { value: 'upi', labelKey: 'payment_method.upi', fallback: 'UPI' },
  { value: 'bank_transfer', labelKey: 'payment_method.bank_transfer', fallback: 'Bank Transfer' },
  { value: 'cheque', labelKey: 'payment_method.cheque', fallback: 'Cheque' },
  { value: 'other', labelKey: 'payment_method.other', fallback: 'Other' },
] as const;

export const PWA_QUANTITY_UNIT_OPTIONS = [
  { value: 'ml', label: 'ml' },
  { value: 'L', label: 'L' },
  { value: 'g', label: 'g' },
  { value: 'kg', label: 'kg' },
  { value: 'ton', label: 'ton' },
  { value: 'pcs', label: 'pcs' },
] as const;
