import { useEffect, useRef, useState } from "react";
import { CalendarBlank } from "@phosphor-icons/react";

const toDisp = (iso) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : "";
};

const fmtDigits = (digits) => {
  const d = digits.slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}-${d.slice(2)}`;
  return `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}`;
};

const validISO = (y, m, d) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return "";
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
};

// "ddmmyyyy" (or d-m-yy with separators) -> ISO or ""
const parseText = (txt) => {
  const t = (txt || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return validISO(+t.slice(0, 4), +t.slice(5, 7), +t.slice(8, 10));
  const parts = t.split(/[^\d]+/).filter(Boolean);
  let d, m, y;
  if (parts.length === 3) [d, m, y] = parts;
  else {
    const dg = t.replace(/\D/g, "");
    if (dg.length === 8) { d = dg.slice(0, 2); m = dg.slice(2, 4); y = dg.slice(4); }
    else if (dg.length === 6) { d = dg.slice(0, 2); m = dg.slice(2, 4); y = dg.slice(4); }
    else return "";
  }
  if (y.length === 2) y = `20${y}`;
  if (y.length !== 4) return "";
  return validISO(+y, +m, +d);
};

/**
 * Typed date input (DD-MM-YYYY) with calendar popup. Drop-in for <DateInput>:
 * value is ISO yyyy-mm-dd, onChange receives { target: { value: ISO | "" } }.
 * Only commits when a complete valid date is typed, so partial typing never jumps.
 */
export default function DateInput({
  value = "", onChange, className = "", min, max, required, disabled,
  placeholder = "DD-MM-YYYY", style, ...rest
}) {
  const [txt, setTxt] = useState(toDisp(value));
  const [focus, setFocus] = useState(false);
  const pickRef = useRef(null);

  useEffect(() => { if (!focus) setTxt(toDisp(value)); }, [value, focus]);

  const emit = (iso) => onChange && onChange({ target: { value: iso } });

  const onType = (e) => {
    const raw = e.target.value;
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) { const iso = parseText(raw); if (iso) { setTxt(toDisp(iso)); emit(iso); } return; }
    const parts = raw.split("-");
    let f;
    if (parts.length === 3) {   // both dashes present → edit segment-wise so a backspace never shifts digits into the next part
      const [d, m, y] = parts.map((x) => x.replace(/\D/g, ""));
      f = `${d.slice(0, 2)}-${m.slice(0, 2)}-${y.slice(0, 4)}`;
    } else {
      let dg = raw.replace(/\D/g, "");
      if (dg.length > 8) dg = dg.slice(-1);
      f = fmtDigits(dg);
    }
    setTxt(f);
    if (f === "" || f === "--") { setTxt(""); if (value) emit(""); return; }
    if (/^\d{2}-\d{2}-\d{4}$/.test(f)) { const iso = parseText(f); if (iso && iso !== value) emit(iso); }
  };

  const commit = () => {
    if (!txt) { if (value) emit(""); return; }
    const iso = parseText(txt);
    if (iso) { if (iso !== value) emit(iso); setTxt(toDisp(iso)); }
    else setTxt(toDisp(value));
  };

  const openPicker = () => {
    const el = pickRef.current;
    if (!el || disabled) return;
    try { el.showPicker ? el.showPicker() : el.click(); } catch { el.click(); }
  };

  const fixedW = /!w-/.test(className);
  return (
    <span className={`relative ${fixedW ? "inline-block" : "block"}`} style={style}>
      <input
        type="text" inputMode="numeric" autoComplete="off"
        className={className} style={{ paddingRight: 28, minWidth: 118 }}
        value={txt} placeholder={placeholder} required={required} disabled={disabled}
        onChange={onType}
        onFocus={(e) => { setFocus(true); e.target.select(); }}
        onBlur={() => { setFocus(false); commit(); }}
        onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
        {...rest}
      />
      <button
        type="button" tabIndex={-1} disabled={disabled} onClick={openPicker}
        className="absolute right-1 top-1/2 -translate-y-1/2 text-[#6b6358] hover:text-[#8c1c13] p-1"
        data-testid={rest["data-testid"] ? `${rest["data-testid"]}-picker` : undefined}
        aria-label="Calendar kholo"
      >
        <CalendarBlank size={15} />
      </button>
      <input
        ref={pickRef} type="date" tabIndex={-1} aria-hidden="true"
        value={value || ""} min={min} max={max}
        onChange={(e) => e.target.value && emit(e.target.value)}
        style={{ position: "absolute", right: 0, bottom: 0, width: 1, height: 1, opacity: 0, pointerEvents: "none" }}
      />
    </span>
  );
}
