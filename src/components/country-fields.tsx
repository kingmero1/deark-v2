"use client";
import { useState } from "react";
import { COUNTRIES, CURRENCIES } from "@/lib/countries";

/** Country picker that pre-fills currency and sales tax; every field stays editable. */
export function CountryFields({ country = "", currency = "USD", taxLabel = "Tax", taxRate = 0, disabled }: {
  country?: string; currency?: string; taxLabel?: string; taxRate?: number; disabled?: boolean;
}) {
  const [c, setC] = useState(country);
  const [cur, setCur] = useState(currency);
  const [label, setLabel] = useState(taxLabel);
  const [rate, setRate] = useState(String(taxRate));
  return (
    <>
      <label className="label">Country
        <select name="country" className="input" value={c} required disabled={disabled}
          onChange={(e) => {
            setC(e.target.value);
            const d = COUNTRIES.find((x) => x.code === e.target.value);
            if (d) { setCur(d.currency); setLabel(d.taxLabel); setRate(String(d.taxRate)); }
          }}>
          <option value="" disabled>Choose your country</option>
          {COUNTRIES.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <label className="label">Currency
          <select name="currency" className="input" value={cur} onChange={(e) => setCur(e.target.value)} disabled={disabled}>
            {CURRENCIES.map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
        </label>
        <label className="label">Tax name<input name="tax_label" className="input" value={label} maxLength={30} onChange={(e) => setLabel(e.target.value)} disabled={disabled} /></label>
        <label className="label">Tax rate (%)<input name="tax_rate" type="number" step="0.01" min="0" max="100" className="input" value={rate} onChange={(e) => setRate(e.target.value)} disabled={disabled} /></label>
      </div>
      <p className="hint">Pre-filled for your country — check the rate that applies to your business, or set 0 if you don&apos;t charge tax.</p>
    </>
  );
}
