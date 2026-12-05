import { useEffect, useState } from 'react';

/** Reads what installers write: 25.5, 25 1/2, 25-1/2 or 1/2. Returns NaN if it can't. */
export function parseInches(text: string): number {
  const t = text.trim().replace(/["”]|in$/g, '').trim();
  const mixed = t.match(/^(\d+)[\s-]+(\d+)\/(\d+)$/);
  if (mixed) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const fraction = t.match(/^(\d+)\/(\d+)$/);
  if (fraction) return Number(fraction[1]) / Number(fraction[2]);
  return t === '' ? NaN : Number(t);
}

/** A text box for inches. It keeps what you type and only reports good numbers. */
export function InchesField({ label, value, onChange }: { label: string; value: number; onChange: (inches: number) => void }) {
  const [text, setText] = useState(String(value));
  const parsed = parseInches(text);
  const valid = Number.isFinite(parsed) && parsed > 0;

  // Follow outside changes (e.g. switching shape) without fighting the user's typing.
  useEffect(() => {
    if (parseInches(text) !== value) setText(String(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <label className={`inches-field ${valid ? '' : 'invalid'}`}>
      <span>{label}</span>
      <span className="inches-input">
        <input
          inputMode="decimal"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            const next = parseInches(e.target.value);
            if (Number.isFinite(next) && next > 0) onChange(next);
          }}
          onBlur={() => valid && setText(String(Math.round(parsed * 1000) / 1000))}
        />
        <em>in</em>
      </span>
    </label>
  );
}
