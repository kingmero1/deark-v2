/**
 * Starting defaults per country. Tax rates are only a pre-fill: users confirm or change them,
 * since rates change and some businesses are exempt or registered differently.
 */
export type CountryDefault = { code: string; name: string; currency: string; taxLabel: string; taxRate: number };

export const COUNTRIES: CountryDefault[] = [
  { code: "AU", name: "Australia", currency: "AUD", taxLabel: "GST", taxRate: 10 },
  { code: "CA", name: "Canada", currency: "CAD", taxLabel: "GST", taxRate: 5 },
  { code: "EG", name: "Egypt", currency: "EGP", taxLabel: "VAT", taxRate: 14 },
  { code: "FR", name: "France", currency: "EUR", taxLabel: "TVA", taxRate: 20 },
  { code: "DE", name: "Germany", currency: "EUR", taxLabel: "MwSt", taxRate: 19 },
  { code: "GH", name: "Ghana", currency: "GHS", taxLabel: "VAT", taxRate: 15 },
  { code: "IN", name: "India", currency: "INR", taxLabel: "GST", taxRate: 18 },
  { code: "IE", name: "Ireland", currency: "EUR", taxLabel: "VAT", taxRate: 23 },
  { code: "IT", name: "Italy", currency: "EUR", taxLabel: "IVA", taxRate: 22 },
  { code: "KE", name: "Kenya", currency: "KES", taxLabel: "VAT", taxRate: 16 },
  { code: "MX", name: "Mexico", currency: "MXN", taxLabel: "IVA", taxRate: 16 },
  { code: "NL", name: "Netherlands", currency: "EUR", taxLabel: "BTW", taxRate: 21 },
  { code: "NZ", name: "New Zealand", currency: "NZD", taxLabel: "GST", taxRate: 15 },
  { code: "NG", name: "Nigeria", currency: "NGN", taxLabel: "VAT", taxRate: 7.5 },
  { code: "PH", name: "Philippines", currency: "PHP", taxLabel: "VAT", taxRate: 12 },
  { code: "SA", name: "Saudi Arabia", currency: "SAR", taxLabel: "VAT", taxRate: 15 },
  { code: "SG", name: "Singapore", currency: "SGD", taxLabel: "GST", taxRate: 9 },
  { code: "ZA", name: "South Africa", currency: "ZAR", taxLabel: "VAT", taxRate: 15 },
  { code: "ES", name: "Spain", currency: "EUR", taxLabel: "IVA", taxRate: 21 },
  { code: "AE", name: "United Arab Emirates", currency: "AED", taxLabel: "VAT", taxRate: 5 },
  { code: "GB", name: "United Kingdom", currency: "GBP", taxLabel: "VAT", taxRate: 20 },
  { code: "US", name: "United States", currency: "USD", taxLabel: "Sales tax", taxRate: 0 },
  { code: "XX", name: "Other", currency: "USD", taxLabel: "Tax", taxRate: 0 },
];

export const CURRENCIES = [...new Set([...COUNTRIES.map((c) => c.currency), "USD", "EUR", "GBP", "CHF", "JPY", "CNY", "XOF", "XAF", "TZS", "UGX", "RWF", "MAD", "BRL"])].sort();

export const countryName = (code: string) => COUNTRIES.find((c) => c.code === code)?.name ?? code;
