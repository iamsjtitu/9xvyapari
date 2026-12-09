import { useEffect, useState } from "react";
import { confirmBox } from "@/components/ConfirmHost";
import { Link, useSearchParams } from "react-router-dom";
import api, { inr, formatApiErrorDetail } from "@/lib/api";
import { Plus, PencilSimple, Trash, MagnifyingGlass, Eye, EyeSlash } from "@phosphor-icons/react";
import { KhataModal } from "@/components/KhataModal";
import { toast } from "sonner";
import { ExportBar, FoxProPrintHeader } from "@/components/ExportBar";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useTableNav } from "@/hooks/useTableNav";
import { LedgerInUseDialog, inUseInfo } from "@/components/LedgerInUseDialog";


export default function PartyKhata() {
  const [parties, setParties] = useState([]);
  const [groups, setGroups] = useState([]);
  const [q, setQ] = useState("");
  const [filterGroup, setFilterGroup] = useState("");
  const [settledFilter, setSettledFilter] = useState("all"); // all | only | hide
  const [hiddenFilter, setHiddenFilter] = useState("hide"); // hide (default) | all | only
  const [editing, setEditing] = useState(null);
  const [presetGroup, setPresetGroup] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [search, setSearch] = useSearchParams();

  const load = async () => {
    const { data } = await api.get("/parties");
    setParties(data);
    setLoaded(true);
  };
  useEffect(() => { load(); }, []);
  useEffect(() => {
    api.get("/account-groups").then((r) => {
      const d = r.data; d.sort((a, b) => (a.fcode || 0) - (b.fcode || 0));
      setGroups(d);
    });
  }, []);

  const startNew = () => setEditing({ id: null });
  const startEdit = (p) => setEditing(p);
  const closeEdit = () => { setEditing(null); setPresetGroup(null); };

  // /parties?edit=<id>&group=<gid> → Rokad "Kholo" fix done → reopen the same Edit Khata with the wanted group pre-selected
  useEffect(() => {
    const id = search.get("edit");
    if (!id || !loaded) return;
    const p = parties.find((x) => x.id === id);
    if (p) { setPresetGroup(search.get("group") || null); setEditing(p); }
    else toast.error("Khata nahi mila — shayad pehle hi Accounts (Khate) me ja chuka hai");
    setSearch((prev) => { const n = new URLSearchParams(prev); n.delete("edit"); n.delete("group"); return n; }, { replace: true });
    // eslint-disable-next-line
  }, [search, loaded]);

  const [inUse, setInUse] = useState(null);
  const del = async (p) => {
    // Usage first: a party with bills / Rokad / journal / DOS / staff / Account Clear links can NOT be deleted — no confirm, show where it is used
    try {
      const { data: u } = await api.get(`/ledgers/${p.id}/usage`);
      if (u.total) { setInUse({ ...u, name: p.name, message: `"${p.name}" delete nahi ho sakta — ${u.total} jagah use ho raha hai. Pehle woh entries hatayein ya kisi aur ledger par shift karein.` }); return; }
    } catch { /* fall through — server DELETE still guards */ }
    if (!(await confirmBox(`"${p.name}" delete karein? (koi entry isko use nahi kar rahi)`))) return;
    try {
      await api.delete(`/parties/${p.id}`);
      toast.success("Deleted"); load();
    } catch (err) {
      const info = inUseInfo(err);
      if (info) setInUse(info);
      else toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message);
    }
  };

  const filtered = parties.filter((p) => {
    const matchQ =
      (p.name || "").toLowerCase().includes(q.toLowerCase()) ||
      String(p.code || "").includes(q) ||
      (p.phone || "").includes(q) ||
      (p.place || "").toLowerCase().includes(q.toLowerCase()) ||
      (p.remark || "").toLowerCase().includes(q.toLowerCase());
    const matchG = !filterGroup || p.group_id === filterGroup;
    const matchS = settledFilter === "all" || (settledFilter === "only" ? !!p.settled : !p.settled);
    const matchH = hiddenFilter === "all" || (hiddenFilter === "only" ? !!p.hidden : !p.hidden);
    return matchQ && matchG && matchS && matchH;
  });

  const hideZero = async () => {
    try {
      const { data: c } = await api.post("/ledgers/hide-zero?days=90&dry_run=true");
      if (!c.total) { toast.info("Aisa koi khata nahi jiska balance 0 ho aur pichhle 90 din me entry na ho"); return; }
      if (!(await confirmBox(`${c.total} khate (Party ${c.parties} + Accounts ${c.accounts}) chhupa dein? Balance 0 hai aur pichhle 90 din me koi entry nahi. Payment/Receipt me ye phir bhi dikhenge, aur "Sirf Hidden" se wapas la sakte ho.`))) return;
      await api.post("/ledgers/hide-zero?days=90&dry_run=false");
      toast.success(`${c.total} khate chhupa diye`); load();
    } catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };
  const hiddenCount = parties.filter((p) => p.hidden).length;
  const toggleHide = async (p) => {
    try {
      await api.post(`/ledgers/${p.id}/hidden`, { hidden: !p.hidden });
      toast.success(p.hidden ? `"${p.name}" wapas dikhne laga` : `"${p.name}" list se chhupa diya (payment/receipt me phir bhi dikhega)`);
      load();
    } catch (err) { toast.error(formatApiErrorDetail(err.response?.data?.detail) || err.message); }
  };
  const settledCount = parties.filter((p) => p.settled).length;

  // Keyboard shortcuts
  useKeyboardShortcuts([
    { key: "a", action: startNew, description: "Add new ledger" },
    { key: "/", action: () => document.querySelector('[data-testid="input-search-party"]')?.focus(),
      description: "Focus search" },
    editing ? { key: "Escape", action: closeEdit, allowInInputs: true, description: "Close dialog" } : null,
  ], []);

  // Arrow-key table navigation
  const { rowProps } = useTableNav({
    rows: filtered,
    onEdit: (p) => startEdit(p),
    onDelete: (p) => del(p),
    enabled: editing === null,
  });

  const totalUdhaar = parties.reduce((s, p) => s + Math.max(0, p.balance || 0), 0);
  const totalOwed = parties.reduce((s, p) => s + Math.max(0, -(p.balance || 0)), 0);

  return (
    <div className="space-y-5" data-testid="page-parties">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="section-title">Setup · Party Khata / Ledger</div>
          <h1 className="font-heading font-semibold text-3xl tracking-tight">
            Master Ledger — खाता बही
          </h1>
          <div className="text-muted2 text-sm mt-1">
            Sales Party, Purchase Party, Cold Storage, Cash/Bank — sabhi yahan se manage hote hain.
          </div>
        </div>
        <div className="flex items-end gap-2">
          <ExportBar filename="ledger-master" sheets={[{
            name: "Ledger Master",
            columns: [
              { key: "code", label: "Code", width: 8, num: true },
              { key: "name", label: "Name", width: 32 },
              { key: "group_name", label: "Group", width: 24 },
              { key: "place", label: "Place", width: 16 },
              { key: "phone", label: "Phone", width: 14 },
              { key: "gstin", label: "GSTIN", width: 18 },
              { key: "opening_balance", label: "Opening Bal", width: 14, num: true },
              { key: "balance", label: "Current Bal", width: 14, num: true },
              { key: "settled_text", label: "Settled", width: 18 },
              { key: "remark", label: "Remark", width: 40 },
            ],
            rows: filtered.map((p) => ({ ...p, settled_text: p.settled ? `Cleared upto ${(p.settled_upto || "").split("-").reverse().join("-")}` : "" })),
          }]} />
          <button className="btn-primary" onClick={startNew} data-testid="btn-add-party">
            <Plus size={16} weight="bold" /> Naya Khata
          </button>
        </div>
      </div>

      <FoxProPrintHeader title="MASTER LEDGER / KHATA BAHI"
        subtitle={`Total ${filtered.length} ledgers · ${groups.length} groups${settledFilter === "only" ? " · SETTLED ONLY" : settledFilter === "hide" ? " · settled hidden" : ""}`} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card-flat p-4">
          <div className="section-title">Total Khate</div>
          <div className="font-mono-data text-2xl mt-1">{parties.length}</div>
        </div>
        <div className="card-flat p-4">
          <div className="section-title">Udhaar (milne hain)</div>
          <div className="font-mono-data text-2xl mt-1 amount-jama">₹ {inr(totalUdhaar)}</div>
        </div>
        <div className="card-flat p-4">
          <div className="section-title">Humein dena hai</div>
          <div className="font-mono-data text-2xl mt-1 amount-kharch">₹ {inr(totalOwed)}</div>
        </div>
        <div className="card-flat p-4">
          <div className="section-title">Groups</div>
          <div className="font-mono-data text-2xl mt-1">{groups.length}</div>
        </div>
      </div>

      <div className="card-flat overflow-hidden">
        <div className="px-4 py-3 border-b border-khaki flex flex-wrap items-center gap-3">
          <MagnifyingGlass size={16} color="#595959" />
          <input
            className="flex-1 min-w-[200px] bg-transparent outline-none text-sm"
            placeholder="Search by code, name, phone, place..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
            data-testid="input-search-party"
          />
          <select className="input-dense" style={{ width: 240 }} data-testid="select-party-group-filter"
            value={filterGroup} onChange={(e) => setFilterGroup(e.target.value)}>
            <option value="">Sabhi groups</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>{g.fcode}–{g.lcode} · {g.name}</option>
            ))}
          </select>
          <select className="input-dense !w-auto" value={settledFilter} onChange={(e) => setSettledFilter(e.target.value)}
            title="Account Settled (Account Clear) se clear hue khate" data-testid="select-party-settled">
            <option value="all">Sabhi khate ({parties.length})</option>
            <option value="only">Sirf Settled ({settledCount})</option>
            <option value="hide">Settled chhupao ({parties.length - settledCount})</option>
          </select>
          <select className="input-dense !w-auto" value={hiddenFilter} onChange={(e) => setHiddenFilter(e.target.value)}
            title="Hide kiye hue khate" data-testid="select-party-hidden">
            <option value="hide">Hidden chhupe ({parties.length - hiddenCount})</option>
            <option value="all">Hidden bhi dikhao ({parties.length})</option>
            <option value="only">Sirf Hidden ({hiddenCount})</option>
          </select>
          <button className="btn-outline" onClick={hideZero} title="Balance 0 + 90 din se koi entry nahi — sab chhupao" data-testid="btn-hide-zero"><EyeSlash size={14} /> Zero Balance Hide</button>
        </div>

        <table className="dense w-full" data-testid="table-parties">
          <thead>
            <tr>
              <th style={{ width: 70 }}>Code</th>
              <th>Naam</th>
              <th>Group</th>
              <th>Place</th>
              <th>Phone</th>
              <th className="num">Baki</th>
              <th style={{ width: 90 }}></th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-10 text-center text-muted2" data-testid="parties-empty">
                  {parties.length > 0
                    ? "Filter / search se koi khata match nahi hua."
                    : <>Koi ledger nahi. <button className="text-terracotta" onClick={startNew}>Add karein</button></>}
                </td>
              </tr>
            ) : filtered.map((p, idx) => (
              <tr key={p.id} data-testid={`party-row-${p.id}`} {...rowProps(idx)}>
                <td className="font-mono-data text-terracotta">{p.code || "—"}</td>
                <td>
                  <Link to={`/parties/${p.id}`} className="font-medium text-ink hover:text-terracotta">
                    {p.name}
                  </Link>
                  {p.settled && (
                    <span className="kbd !text-[9px] !px-1 !py-0 ml-2 !text-white !bg-jama !border-jama font-semibold align-middle"
                      title={`Account cleared upto ${(p.settled_upto || "").split("-").reverse().join("-")}`} data-testid={`party-settled-badge-${p.id}`}>
                      SETTLED {(p.settled_upto || "").split("-").reverse().join("-")}
                    </span>
                  )}
                  {p.hidden && <span className="kbd !text-[9px] !px-1 !py-0 ml-2 align-middle" data-testid={`party-hidden-badge-${p.id}`}>HIDDEN</span>}
                  {p.alt_name && <div className="text-xs text-muted2">{p.alt_name}</div>}
                  {p.remark && <div className="text-xs text-[#B45309] truncate max-w-md" title={p.remark} data-testid={`party-remark-${p.id}`}>✎ {p.remark}</div>}
                </td>
                <td className="text-xs text-muted2">{p.group_name || "—"}</td>
                <td className="text-xs">{p.place || "—"}</td>
                <td className="font-mono-data text-xs">{p.phone || "—"}</td>
                <td
                  className="num"
                  style={{
                    color: p.balance > 0 ? "#B71C1C" : p.balance < 0 ? "#1B5E20" : "#595959",
                  }}
                >
                  ₹ {inr(Math.abs(p.balance || 0))}
                  <div className="text-[10px] uppercase tracking-wider text-muted2">
                    {p.balance > 0 ? "Udhaar" : p.balance < 0 ? "Hum Owe" : p.settled ? "Settled" : "—"}
                  </div>
                </td>
                <td>
                  <div className="flex gap-1">
                    <button className="btn-ghost p-1.5" onClick={() => startEdit(p)} data-testid={`party-edit-${p.id}`}>
                      <PencilSimple size={14} />
                    </button>
                    <button className="btn-ghost p-1.5" onClick={() => toggleHide(p)} title={p.hidden ? "Unhide (wapas dikhao)" : "Hide (chhupao)"} data-testid={`party-hide-${p.id}`}>
                      {p.hidden ? <Eye size={14} /> : <EyeSlash size={14} />}
                    </button>
                    <button className="btn-ghost p-1.5" onClick={() => del(p)} data-testid={`party-del-${p.id}`}>
                      <Trash size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <KhataModal khata={editing} presetGroup={presetGroup} onClose={closeEdit} onSaved={() => { closeEdit(); load(); }} />
      <LedgerInUseDialog info={inUse} onClose={() => setInUse(null)} />
    </div>
  );
}
