import { useEffect, useState } from "react";
import { confirmBox } from "@/components/ConfirmHost";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import api, { inr, formatApiErrorDetail } from "@/lib/api";
import { Plus, PencilSimple, Trash, X, MagnifyingGlass, BookOpen, Eye, EyeSlash } from "@phosphor-icons/react";
import { toast } from "sonner";
import { ExportBar, FoxProPrintHeader } from "@/components/ExportBar";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { LedgerInUseDialog, inUseInfo } from "@/components/LedgerInUseDialog";
import { BlockedEntriesDialog } from "@/components/BlockedEntriesDialog";
import { backdropClose } from "@/lib/backdrop";

const EMPTY = { name: "", group_id: "", opening_balance: 0, phone: "", address: "", notes: "" };

export default function Accounts() {
  const navigate = useNavigate();
  const [accounts, setAccounts] = useState([]);
  const [groups, setGroups] = useState([]);
  const [q, setQ] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [hiddenFilter, setHiddenFilter] = useState("hide"); // hide (default) | all | only
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [inUse, setInUse] = useState(null);
  const [blocked, setBlocked] = useState(null);
  const [retry, setRetry] = useState(false);   // came back from fixing a blocking Rokad voucher → group pre-selected, one more Save moves it
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useSearchParams();

  const load = async () => {
    const params = filterGroup ? `?group_id=${filterGroup}` : "";
    setAccounts((await api.get(`/accounts${params}`)).data);
    setLoaded(true);
  };
  const loadGroups = async () => setGroups((await api.get("/account-groups")).data);

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [filterGroup]);
  useEffect(() => { loadGroups(); }, []);

  const openEdit = (a, groupId) => {
    setEditing(a);
    setForm({ name: a.name, group_id: groupId || a.group_id, opening_balance: a.opening_balance, phone: a.phone || "", address: a.address || "", notes: a.notes || "" });
    setRetry(!!groupId);
  };
  const closeForm = () => { setEditing(null); setRetry(false); };

  // /accounts?edit=<id>&group=<gid> → Rokad "Kholo" fix done → reopen the same Edit Account form with the wanted group pre-selected
  useEffect(() => {
    const id = search.get("edit");
    if (!id || !loaded) return;
    const a = accounts.find((x) => x.id === id);
    if (a) openEdit(a, search.get("group") || "");
    else toast.error("Account nahi mila — shayad pehle hi Party Khata me ja chuka hai");
    setSearch((prev) => { const n = new URLSearchParams(prev); n.delete("edit"); n.delete("group"); return n; }, { replace: true });
    // eslint-disable-next-line
  }, [search, loaded]);

  const submit = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, opening_balance: parseFloat(form.opening_balance || 0) };
      let data = null;
      if (editing?.id) ({ data } = await api.put(`/accounts/${editing.id}`, payload));
      else await api.post("/accounts", payload);
      if (data?.moved_to === "parties") toast.success(`"${data.name}" ab Party Khata me hai (group: ${data.group_name}) — yahan se hat gaya`, { duration: 6000 });
      else toast.success("Saved");
      closeForm(); setForm(EMPTY); load();
    } catch (err) {
      const d = err.response?.data?.detail;
      if (err.response?.status === 409 && d?.blocking) { setBlocked(d); return; }
      toast.error(formatApiErrorDetail(d?.message || d) || err.message, { duration: 8000 });
    }
  };
  const pickedGroup = groups.find((g) => g.id === form.group_id);
  const movesToParty = !!editing?.id && pickedGroup?.party_side;

  const del = async (id) => {
    if (!(await confirmBox("Delete this account?"))) return;
    try {
      await api.delete(`/accounts/${id}`);
      toast.success("Deleted"); load();
    } catch (err) {
      const info = inUseInfo(err);
      if (info) setInUse(info);
      else toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    }
  };

  const filtered = accounts.filter((a) =>
    (a.name.toLowerCase().includes(q.toLowerCase()) ||
    (a.group_name || "").toLowerCase().includes(q.toLowerCase())) &&
    (hiddenFilter === "all" || (hiddenFilter === "only" ? !!a.hidden : !a.hidden))
  );

  const hideZero = async () => {
    try {
      const { data: c } = await api.post("/ledgers/hide-zero?days=90&dry_run=true");
      if (!c.total) { toast.info("Aisa koi khata nahi jiska balance 0 ho aur pichhle 90 din me entry na ho"); return; }
      if (!(await confirmBox(`${c.total} khate (Party ${c.parties} + Accounts ${c.accounts}) chhupa dein? Balance 0 hai aur pichhle 90 din me koi entry nahi. Payment/Receipt me ye phir bhi dikhenge, aur "Sirf Hidden" se wapas la sakte ho.`))) return;
      await api.post("/ledgers/hide-zero?days=90&dry_run=false");
      toast.success(`${c.total} khate chhupa diye`); load();
    } catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };
  const hiddenCount = accounts.filter((a) => a.hidden).length;
  const toggleHide = async (a) => {
    try {
      await api.post(`/ledgers/${a.id}/hidden`, { hidden: !a.hidden });
      toast.success(a.hidden ? `"${a.name}" wapas dikhne laga` : `"${a.name}" list se chhupa diya (payment/receipt me phir bhi dikhega)`);
      load();
    } catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };

  // Keyboard shortcuts
  useKeyboardShortcuts([
    { key: "a", action: () => { setEditing({ id: null }); setForm(EMPTY); },
      description: "Add new account" },
    editing ? { key: "Escape", action: closeForm, allowInInputs: true, description: "Close modal" } : null,
  ], []);

  return (
    <div className="space-y-5" data-testid="page-accounts">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="section-title">Setup · Create Account</div>
          <h1 className="font-heading font-semibold text-3xl tracking-tight">Accounts (Khate)</h1>
          <div className="text-muted2 text-sm mt-1">Cash, Bank, Expense, Income, Capital accounts. (Party accounts are in Party Khata.)</div>
        </div>
        <div className="flex items-end gap-2">
          <ExportBar filename="accounts" sheets={[{
            name: "Accounts",
            columns: [
              { key: "code", label: "Code", width: 8, num: true },
              { key: "name", label: "Name", width: 32 },
              { key: "group_name", label: "Group", width: 24 },
              { key: "phone", label: "Phone", width: 14 },
              { key: "opening_balance", label: "Opening", width: 14, num: true },
              { key: "balance", label: "Balance", width: 14, num: true },
            ],
            rows: accounts,
          }]} />
          <button className="btn-primary" onClick={() => { setEditing({ id: null }); setForm(EMPTY); }} data-testid="btn-add-account">
            <Plus size={16} weight="bold" /> Naya Account <span className="kbd ml-1">B</span>
          </button>
        </div>
      </div>

      <FoxProPrintHeader title="ACCOUNTS REGISTER"
        subtitle={`Total ${accounts.length} accounts`} />

      <div className="card-flat overflow-hidden">
        <div className="px-4 py-3 border-b border-khaki flex flex-wrap items-center gap-3">
          <MagnifyingGlass size={16} color="#595959" />
          <input className="flex-1 min-w-[200px] bg-transparent outline-none text-sm"
            placeholder="Search by name or group..." value={q} onChange={(e) => setQ(e.target.value)} />
          <select className="input-dense" style={{ width: 220 }} value={filterGroup}
            onChange={(e) => setFilterGroup(e.target.value)} data-testid="select-filter-group">
            <option value="">Sabhi groups</option>
            {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
          <select className="input-dense !w-auto" value={hiddenFilter} onChange={(e) => setHiddenFilter(e.target.value)}
            title="Hide kiye hue accounts" data-testid="select-account-hidden">
            <option value="hide">Hidden chhupe ({accounts.length - hiddenCount})</option>
            <option value="all">Hidden bhi dikhao ({accounts.length})</option>
            <option value="only">Sirf Hidden ({hiddenCount})</option>
          </select>
          <button className="btn-outline" onClick={hideZero} title="Balance 0 + 90 din se koi entry nahi — sab chhupao" data-testid="btn-hide-zero"><EyeSlash size={14} /> Zero Balance Hide</button>
        </div>

        <table className="dense w-full" data-testid="table-accounts">
          <thead>
            <tr>
              <th>Account Name</th>
              <th>Group</th>
              <th>Phone</th>
              <th className="num">Opening</th>
              <th className="num">Current Balance</th>
              <th style={{ width: 110 }}></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="text-center text-muted2 py-10">Koi account nahi.</td></tr>
            ) : filtered.map((a) => (
              <tr key={a.id} data-testid={`account-row-${a.id}`} className="cursor-pointer hover:bg-parchment/70"
                onClick={() => navigate(`/parties/${a.id}`)} title="Ledger dekhein (running balance ke saath)">
                <td className="font-medium">
                  <Link to={`/parties/${a.id}`} className="hover:underline text-ink" onClick={(e) => e.stopPropagation()} data-testid={`account-ledger-link-${a.id}`}>{a.name}</Link>
                  {a.hidden && <span className="kbd !text-[9px] !px-1 !py-0 ml-2 align-middle" data-testid={`account-hidden-badge-${a.id}`}>HIDDEN</span>}
                </td>
                <td className="text-muted2">{a.group_name || "—"}
                  {groups.find((g) => g.id === a.group_id)?.party_side && (
                    <span className="block text-[10px] text-[#B45309]" data-testid={`account-party-group-${a.id}`} title="Yeh Party Khata wala group hai — pencil se kholkar Save karo, ledger Party Khata me chala jayega">Party Khata group · edit → Save karke bhejo</span>
                  )}
                </td>
                <td className="font-mono-data text-muted2">{a.phone || "—"}</td>
                <td className="num text-muted2">₹ {inr(a.opening_balance)}</td>
                <td className="num font-medium" style={{ color: a.balance < 0 ? "#B71C1C" : "#1A1A1A" }}>
                  ₹ {inr(a.balance)}
                </td>
                <td onClick={(e) => e.stopPropagation()}>
                  <div className="flex gap-1">
                    <button className="btn-ghost p-1.5" title="Ledger" data-testid={`btn-ledger-account-${a.id}`} onClick={() => navigate(`/parties/${a.id}`)}>
                      <BookOpen size={14} />
                    </button>
                    <button className="btn-ghost p-1.5" data-testid={`btn-edit-account-${a.id}`} onClick={() => openEdit(a)}>
                      <PencilSimple size={14} />
                    </button>
                    <button className="btn-ghost p-1.5" onClick={() => toggleHide(a)} title={a.hidden ? "Unhide (wapas dikhao)" : "Hide (chhupao)"} data-testid={`btn-hide-account-${a.id}`}>
                      {a.hidden ? <Eye size={14} /> : <EyeSlash size={14} />}
                    </button>
                    <button className="btn-ghost p-1.5" onClick={() => del(a.id)} data-testid={`btn-delete-account-${a.id}`}>
                      <Trash size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <LedgerInUseDialog info={inUse} onClose={() => setInUse(null)} />
      <BlockedEntriesDialog info={blocked} onClose={() => setBlocked(null)}
        returnTo={editing?.id ? `/accounts?edit=${editing.id}&group=${form.group_id}` : "/accounts"} />

      {editing && (
        <div className="fixed inset-0 bg-black/40 grid place-items-center z-50 p-4" {...backdropClose(closeForm)}>
          <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="card-flat w-full max-w-lg p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="font-heading font-semibold text-lg">{editing.id ? "Edit Account" : "Naya Account"}</div>
              <button type="button" className="btn-ghost p-1.5" onClick={closeForm}><X size={16} /></button>
            </div>
            {retry && editing.id && (
              <div className="mb-3 px-3 py-2 rounded-sm text-xs border" style={{ background: "#FFF4E0", color: "#7A3E00", borderColor: "#E8C48A" }} data-testid="account-retry-banner">
                Rokad entry sudhar kar wapas aaye — group <b>{pickedGroup?.name || "…"}</b> pehle se chuna hai. Ab bas <b>Save</b> dabao, ledger Party Khata me chala jayega. (Koi aur entry rok rahi hogi to list phir dikhegi.)
              </div>
            )}
            <div className="space-y-3">
              <div>
                <label className="lbl">Account Name *</label>
                <input required autoFocus className="input-dense" value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="input-account-name" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="lbl">Under Group *</label>
                  <select required className="input-dense" value={form.group_id}
                    onChange={(e) => setForm({ ...form, group_id: e.target.value })} data-testid="select-account-group">
                    <option value="">— Group chunein —</option>
                    {groups.map((g) => <option key={g.id} value={g.id}>{g.name}{g.party_side ? " · (Party Khata)" : ""}</option>)}
                  </select>
                  {!editing?.id && pickedGroup?.party_side && (
                    <div className="text-[10px] text-[#B45309] mt-1" data-testid="account-group-party-hint">Yeh Party Khata wala group hai — aise ledger Party Khata se banao.</div>
                  )}
                  {movesToParty && (
                    <div className="text-[10px] text-[#B45309] mt-1" data-testid="account-move-hint">Save karne par yeh ledger <b>Party Khata</b> me chala jayega (yahan se hat jayega). Agar is account se Rokad me Cash/Bank entries hui hain to pehle unka account badalna hoga.</div>
                  )}
                </div>
                <div>
                  <label className="lbl">Opening Balance</label>
                  <input type="number" step="0.01" className="input-dense num" value={form.opening_balance}
                    onChange={(e) => setForm({ ...form, opening_balance: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="lbl">Phone</label>
                <input className="input-dense" value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              <div>
                <label className="lbl">Address</label>
                <input className="input-dense" value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
              <div>
                <label className="lbl">Notes</label>
                <input className="input-dense" value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" className="btn-outline" onClick={closeForm}>Cancel</button>
              <button type="submit" className="btn-primary" data-testid="btn-save-account">Save</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
