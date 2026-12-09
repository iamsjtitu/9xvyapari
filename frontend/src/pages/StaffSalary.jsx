import { useEffect, useRef, useState } from "react";
import { confirmBox } from "@/components/ConfirmHost";
import { Link } from "react-router-dom";
import api, { inr, formatApiErrorDetail, todayISO } from "@/lib/api";
import { toast } from "sonner";
import { Money, Trash, X, CheckCircle, Receipt } from "@phosphor-icons/react";
import { SalarySlip } from "@/components/staff/SalarySlip";
import { ExportBar, FoxProPrintHeader } from "@/components/ExportBar";
import { backdropClose } from "@/lib/backdrop";
import { useEscClose } from "@/hooks/useEscClose";
import { MonthPicker, MODES, thisMonth, monthLabel, StaffPageHeader } from "@/components/staff/common";
import { fetchCashAccounts, defaultCashAccount, accountLabel } from "@/lib/cashAccounts";
import DateInput from "../components/DateInput";

// Confirm + pay dialog for one staff's month
const PayDialog = ({ row, month, monthEnd, onClose, onPaid }) => {
  const [accounts, setAccounts] = useState([]);
  const today = todayISO();
  const [form, setForm] = useState({ deduct: String(row.suggested_deduct), pay_now: true, cash_account_id: "", mode: "Cash", date: monthEnd < today ? monthEnd : today, note: "" });
  const [busy, setBusy] = useState(false);
  useEscClose(onClose);
  useEffect(() => { fetchCashAccounts().then((list) => { setAccounts(list); const c = defaultCashAccount(list); if (c) setForm((f) => ({ ...f, cash_account_id: c.id })); }); }, []);
  const deduct = Math.min(Math.max(Number(form.deduct) || 0, 0), row.gross, row.advance_due);
  const net = Math.round((row.gross - deduct) * 100) / 100;
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post("/staff/salary/pay", { staff_id: row.id, month, deduct_advance: deduct, pay_now: form.pay_now, cash_account_id: form.cash_account_id, mode: form.mode, date: form.date, note: form.note });
      toast.success(`${row.name} · ${monthLabel(month)} salary ₹${inr(data.gross)}${deduct ? ` − advance ₹${inr(deduct)}` : ""} = net ₹${inr(data.net)}${data.paid_now ? ` · V.No. ${data.voucher_no}` : " (credit kiya, payment baad me)"}`, { duration: 7000 });
      onPaid(data);
    } catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
    finally { setBusy(false); }
  };
  const c = row.counts;
  return (
    <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4" {...backdropClose(onClose)} data-testid="modal-pay-salary">
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card-flat w-full max-w-md p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="font-heading font-semibold text-lg">Salary · {row.name} · {monthLabel(month)}</div>
          <button type="button" className="btn-ghost p-1.5" onClick={onClose} data-testid="pay-close"><X size={16} /></button>
        </div>
        <div className="font-mono-data text-sm bg-parchment/60 border border-khaki p-3 space-y-1" data-testid="pay-summary">
          <div className="flex justify-between"><span>Attendance</span><span>P{c.P} H{c.H} A{c.A} C{c.C} = <strong>{row.paid_days}</strong> din</span></div>
          <div className="flex justify-between"><span>{row.salary_type === "monthly" ? `₹${inr(row.salary)} ÷ 30 = ₹${inr(row.per_day)}/din` : `Daily rate ₹${inr(row.per_day)}`}</span><span>× {row.paid_days}</span></div>
          <div className="flex justify-between font-semibold"><span>Gross salary</span><span data-testid="pay-gross">₹ {inr(row.gross)}</span></div>
          <div className="flex justify-between items-center"><span>Advance kaatein (bacha ₹{inr(row.advance_due)})</span>
            <input type="number" min="0" max={Math.min(row.gross, row.advance_due)} step="1" className="input-dense num !w-[120px] h-8" value={form.deduct} onChange={(e) => setForm({ ...form, deduct: e.target.value })} data-testid="pay-deduct" /></div>
          <div className="flex justify-between text-base font-semibold border-t border-khaki pt-1"><span>Net dena</span><span className="text-jama" data-testid="pay-net">₹ {inr(net)}</span></div>
        </div>
        <div className="grid grid-cols-2 gap-3 mt-3">
          <label className="col-span-2 flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" className="h-4 w-4 accent-[#1B5E20]" checked={form.pay_now} onChange={(e) => setForm({ ...form, pay_now: e.target.checked })} data-testid="pay-now" /> Abhi cash/bank se payment karo (Rokad entry banegi)</label>
          <div><label className="lbl">Date</label><DateInput className="input-dense" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} data-testid="pay-date" /></div>
          <div><label className="lbl">Mode</label><select className="input-dense" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })} disabled={!form.pay_now} data-testid="pay-mode">{MODES.map((m) => <option key={m}>{m}</option>)}</select></div>
          <div className="col-span-2"><label className="lbl">Cash / Bank Account</label>
            <select className="input-dense" value={form.cash_account_id} onChange={(e) => { const a = accounts.find((x) => x.id === e.target.value); setForm({ ...form, cash_account_id: e.target.value, mode: a && /bank/i.test(a.group_name || "") && !/cash/i.test(a.name || "") ? "Bank" : "Cash" }); }} disabled={!form.pay_now} data-testid="pay-account">
              {accounts.map((a) => <option key={a.id} value={a.id}>{accountLabel(a)}</option>)}</select></div>
          <div className="col-span-2"><label className="lbl">Note</label><input className="input-dense" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} data-testid="pay-note" /></div>
        </div>
        <div className="flex justify-end gap-2 mt-4 border-t border-khaki pt-3">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={busy} data-testid="pay-submit"><CheckCircle size={14} weight="bold" /> {busy ? "..." : form.pay_now ? `Pay ₹ ${inr(net)}` : "Salary credit karo"}</button>
        </div>
      </form>
    </div>
  );
};

export default function StaffSalary() {
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState(null);
  const [paying, setPaying] = useState(null);
  const [slip, setSlip] = useState(null);   // { rec, staff } → DOS salary slip
  const monthRef = useRef(month);
  const load = (m = month) => api.get("/staff/salary", { params: { month: m } })
    .then((r) => setData((cur) => (r.data.month === monthRef.current ? r.data : cur)))   // ignore stale month responses
    .catch((err) => toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { monthRef.current = month; setData(null); load(month); }, [month]);

  const unpay = async (r) => {
    if (!(await confirmBox(`${r.name} ki ${monthLabel(month)} salary entry delete karein?\nSalary journal aur payment (Rokad) dono hat jayenge.`))) return;
    try { await api.delete(`/staff/salary/${r.paid.id}`); toast.success("Salary entry delete ho gayi"); load(); }
    catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  const rows = data?.rows || [];
  const pending = rows.filter((r) => !r.paid && r.gross > 0);
  const excelSheets = [{
    name: "Salary",
    subtitle: `Din = P + H/2 + C · Monthly ÷ 30 · Paid ₹${inr(data?.totals?.paid_net || 0)} · Advance kata ₹${inr(data?.totals?.deduct || 0)}`,
    columns: [
      { key: "name", label: "Staff", width: 26 }, { key: "type", label: "Salary", width: 16 },
      { key: "P", label: "P", width: 5, num: true }, { key: "H", label: "H", width: 5, num: true }, { key: "A", label: "A", width: 5, num: true }, { key: "C", label: "C", width: 5, num: true },
      { key: "paid_days", label: "Din", width: 7, num: true }, { key: "per_day", label: "Rate/din", width: 11, num: true },
      { key: "gross", label: "Gross", width: 13, num: true }, { key: "advance_due", label: "Advance Baki", width: 13, num: true },
      { key: "deduct", label: "Advance Kata", width: 13, num: true }, { key: "net", label: "Net", width: 13, num: true },
      { key: "status", label: "Status", width: 20 }, { key: "vno", label: "V.No.", width: 9 },
    ],
    rows: rows.map((r) => ({
      name: r.name, type: r.salary_type === "monthly" ? `Monthly ₹${inr(r.salary)}` : `Daily ₹${inr(r.salary)}`,
      P: r.counts.P, H: r.counts.H, A: r.counts.A, C: r.counts.C, paid_days: r.paid_days, per_day: r.per_day,
      gross: r.paid ? r.paid.gross : r.gross, advance_due: r.advance_due, deduct: r.paid ? r.paid.advance_deducted : r.suggested_deduct, net: r.paid ? r.paid.net : r.net,
      status: r.paid ? (r.paid.paid_now ? `PAID ${r.paid.date.split("-").reverse().join("-")}` : "CREDITED") : r.gross > 0 ? "PENDING" : "attendance nahi",
      vno: r.paid?.voucher_no || "",
    })),
  }];
  return (
    <div className="space-y-4" data-testid="page-staff-salary">
      {!slip && <style>{`@media print { @page { size: A4 landscape; margin: 8mm; } }`}</style>}
      <StaffPageHeader title="Staff Salary Payments" icon={Money} subtitle="Attendance se salary: paid din = P + H/2 + C · Monthly = salary ÷ 30 × din · bacha advance apne aap katta hai (kam kar sakte ho).">
        <MonthPicker value={month} onChange={setMonth} testId="sal-month" />
        <ExportBar filename={`staff-salary-${month}`} title={`Staff Salary Sheet · ${monthLabel(month)}`} sheets={excelSheets} />
      </StaffPageHeader>

      {data && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 print:hidden">
          <div className="card-flat p-4"><div className="section-title">Staff</div><div className="font-mono-data text-2xl">{rows.length}</div></div>
          <div className="card-flat p-4"><div className="section-title">Paid ({data.totals.paid_count}){data.totals.credited_count ? <span className="normal-case tracking-normal"> · credited {data.totals.credited_count}</span> : ""}</div>
            <div className="font-mono-data text-2xl text-jama" data-testid="sal-total-net">₹ {inr(data.totals.paid_net)}</div>
            {data.totals.credited_count > 0 && <div className="text-[10px] text-muted2 font-mono-data" data-testid="sal-total-credited">+ ₹ {inr(data.totals.credited_net)} credited (dena baaki)</div>}</div>
          <div className="card-flat p-4"><div className="section-title">Advance kata</div><div className="font-mono-data text-2xl" data-testid="sal-total-deduct">₹ {inr(data.totals.deduct)}</div></div>
          <div className="card-flat p-4"><div className="section-title">Baaki (pending)</div><div className="font-mono-data text-2xl text-[#B71C1C]" data-testid="sal-pending">{pending.length} · ₹ {inr(pending.reduce((t, r) => t + r.net, 0))}</div></div>
        </div>
      )}

      <div className="card-flat overflow-x-auto" id="sal-printable">
        <div className="hidden print:block p-2"><FoxProPrintHeader title={`STAFF SALARY SHEET · ${monthLabel(month).toUpperCase()}`} subtitle="Din = P + H/2 + C · Monthly ÷ 30" /></div>
        <table className="dense w-full" data-testid="table-salary">
          <thead><tr><th>Staff</th><th className="num">P</th><th className="num">H</th><th className="num">A</th><th className="num">C</th><th className="num">Din</th><th className="num">Rate/din</th><th className="num">Gross</th><th className="num">Advance baki</th><th className="num">Katega</th><th className="num">Net</th><th>Status</th><th className="print:hidden" style={{ width: 120 }}></th></tr></thead>
          <tbody>
            {!data ? <tr><td colSpan={13} className="py-8 text-center text-muted2">Hisab lagaya ja raha hai…</td></tr>
              : rows.length === 0 ? <tr><td colSpan={13} className="py-10 text-center text-muted2" data-testid="sal-empty">Koi staff nahi.</td></tr>
              : rows.map((r) => {
                const p = r.paid; const c = r.counts;
                return (
                  <tr key={r.id} data-testid={`sal-row-${r.id}`} className={p ? "bg-jama-bg/40" : ""}>
                    <td><Link to={`/parties/${r.ledger_id}`} className="font-medium text-ink hover:text-terracotta">{r.name}</Link><div className="text-[10px] text-muted2">{r.salary_type === "monthly" ? `Monthly ₹${inr(r.salary)}` : `Daily ₹${inr(r.salary)}`}{(r.salary_history || []).length > 1 && r.salary_from ? ` (${monthLabel(r.salary_from)} se)` : ""}{r.unmarked ? ` · ${r.unmarked} din bina mark` : ""}</div></td>
                    <td className="num font-mono-data">{c.P}</td><td className="num font-mono-data">{c.H}</td><td className="num font-mono-data text-[#B71C1C]">{c.A}</td><td className="num font-mono-data text-[#1565C0]">{c.C}</td>
                    <td className="num font-mono-data font-semibold" data-testid={`sal-days-${r.id}`}>{r.paid_days}</td>
                    <td className="num font-mono-data">₹ {inr(r.per_day)}</td>
                    <td className="num font-mono-data" data-testid={`sal-gross-${r.id}`}>₹ {inr(p ? p.gross : r.gross)}</td>
                    <td className="num font-mono-data amount-kharch">{r.advance_due ? `₹ ${inr(r.advance_due)}` : "—"}</td>
                    <td className="num font-mono-data" data-testid={`sal-deduct-${r.id}`}>{(p ? p.advance_deducted : r.suggested_deduct) ? `₹ ${inr(p ? p.advance_deducted : r.suggested_deduct)}` : "—"}</td>
                    <td className="num font-mono-data font-semibold text-jama" data-testid={`sal-net-${r.id}`}>₹ {inr(p ? p.net : r.net)}</td>
                    <td>{p ? <span className="kbd !text-[9px] !px-1 !py-0 !text-white !bg-jama !border-jama" title={`${p.date.split("-").reverse().join("-")}${p.voucher_no ? ` · V.No. ${p.voucher_no}` : ""}`} data-testid={`sal-paid-${r.id}`}>{p.paid_now ? `PAID ${p.date.split("-").reverse().join("-")}` : "CREDITED"}</span>
                      : r.gross > 0 ? <span className="kbd !text-[9px] !px-1 !py-0">PENDING</span> : <span className="text-[10px] text-muted2">attendance nahi</span>}</td>
                    <td className="print:hidden">{p
                      ? <div className="flex gap-1">
                          <button className="btn-ghost p-1.5" onClick={() => setSlip({ rec: p, staff: r })} title="Salary slip print" data-testid={`sal-slip-${r.id}`}><Receipt size={14} /></button>
                          <button className="btn-ghost p-1.5 !text-[#B71C1C]" onClick={() => unpay(r)} title="Salary entry delete" data-testid={`sal-unpay-${r.id}`}><Trash size={14} /></button>
                        </div>
                      : <button className="btn-primary !h-7 text-xs" disabled={r.gross <= 0} onClick={() => setPaying(r)} data-testid={`sal-pay-${r.id}`}>Pay</button>}</td>
                  </tr>
                );
              })}
          </tbody>
          {data && rows.length > 0 && (
            <tfoot><tr className="bg-parchment/60 font-semibold" data-testid="sal-total-row">
              <td colSpan={7} className="text-right">TOTAL (paid {data.totals.paid_count})</td>
              <td className="num font-mono-data">₹ {inr(data.totals.gross)}</td><td></td>
              <td className="num font-mono-data">₹ {inr(data.totals.deduct)}</td>
              <td className="num font-mono-data">₹ {inr(data.totals.net)}</td><td colSpan={2}></td>
            </tr></tfoot>
          )}
        </table>
      </div>
      {paying && <PayDialog row={paying} month={month} monthEnd={data.month_end} onClose={() => setPaying(null)} onPaid={(rec) => { setPaying(null); load(); if (rec) setSlip({ rec, staff: paying }); }} />}
      {slip && <SalarySlip rec={slip.rec} staff={slip.staff} onClose={() => setSlip(null)} />}
    </div>
  );
}
