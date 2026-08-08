import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, Legend,
} from "recharts";
import { ArrowLeft, Loader2, Ban, CheckCircle2, Gauge, Wallet, Leaf, Activity as ActivityIcon,
  Pencil, Trash2, RotateCcw, Sparkles, ShieldCheck, ShieldOff } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { api } from "../lib/api";
import { useLivePolling } from "../hooks/useLivePolling";
import { LiveBadge } from "../components/LiveBadge";

const COLORS = ["#22c55e", "#5ec89b", "#2f9e79", "#8fbf49", "#4fa3b8", "#a3e635"];
const chartTooltip = {
  contentStyle: { background: "hsl(150 20% 9%)", border: "1px solid hsl(150 15% 20%)", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "hsl(150 15% 90%)" },
};

const INPUT_LABELS = {
  electricity_kwh: "Electricity (kWh/mo)", gas_m3: "Natural gas (m³/mo)", car_km: "Car (km/mo)",
  public_transport_km: "Public transport (km/mo)", flight_hours: "Flights (h/mo)", diet: "Diet",
  waste_kg_week: "Waste (kg/week)", recycles: "Recycles", water_liters_day: "Water (L/day)",
  shopping_spend: "Shopping spend", household_size: "Household size", region: "Region", currency: "Currency",
  mode: "Entry mode",
};

const Kpi = ({ label, value, icon: Icon, i, testid }) => (
  <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06, duration: 0.45 }}
    data-testid={testid} className="rounded-lg border border-white/10 bg-card p-5">
    <div className="flex items-start justify-between">
      <span className="label-xs">{label}</span>
      <Icon className="h-4 w-4 text-primary" />
    </div>
    <div className="mt-4 font-display text-2xl tracking-tight">{value}</div>
  </motion.div>
);

const EDITABLE = [
  ["electricity_kwh", "Electricity (kWh/mo)"],
  ["gas_m3", "Natural gas (m³/mo)"],
  ["car_km", "Car (km/mo)"],
  ["public_transport_km", "Public transport (km/mo)"],
  ["flight_hours", "Flights (h/mo)"],
  ["waste_kg_week", "Waste (kg/week)"],
  ["water_liters_day", "Water (L/day)"],
  ["shopping_spend", "Shopping spend"],
  ["household_size", "Household size"],
];

export default function AdminUserDetail() {
  const { userId } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);
  const [editEntry, setEditEntry] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () =>
    api.get(`/admin/users/${userId}`).then((r) => setD(r.data)).catch(() => toast.error("Could not load user"));

  const lastUpdated = useLivePolling(load, 10000);

  const toggleStatus = async () => {
    const status = d.user.status === "active" ? "suspended" : "active";
    try {
      await api.patch(`/admin/users/${userId}`, { status });
      setD((p) => ({ ...p, user: { ...p.user, status } }));
      toast.success(`User ${status}`);
    } catch {
      toast.error("Could not update user");
    }
  };

  const toggleRole = async () => {
    const role = d.user.role === "admin" ? "user" : "admin";
    try {
      await api.patch(`/admin/users/${userId}/role`, { role });
      setD((p) => ({ ...p, user: { ...p.user, role } }));
      toast.success(`Now ${role}`);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not change role");
    }
  };

  const resetData = async () => {
    if (!window.confirm("Delete every footprint entry, adopted action and AI plan for this user? The account stays.")) return;
    try {
      const r = await api.delete(`/admin/users/${userId}/data`);
      toast.success(`Wiped ${r.data.entries_deleted} entries`);
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Reset failed");
    }
  };

  const deleteUser = async () => {
    if (!window.confirm(`Permanently delete ${d.user.email} and all their data? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${userId}`);
      toast.success("User deleted");
      nav("/admin");
    } catch (e) {
      toast.error(e.response?.data?.detail || "Delete failed");
    }
  };

  const generatePlan = async () => {
    setBusy(true);
    try {
      const r = await api.post(`/admin/users/${userId}/plan`);
      toast.success(r.data.ai_powered ? "AI plan generated for this user" : "Plan generated from the curated library");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not generate plan");
    } finally {
      setBusy(false);
    }
  };

  const deleteEntry = async (entryId) => {
    if (!window.confirm("Delete this footprint entry?")) return;
    try {
      await api.delete(`/admin/entries/${entryId}`);
      toast.success("Entry deleted");
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Delete failed");
    }
  };

  const saveEntry = async () => {
    setBusy(true);
    try {
      await api.patch(`/admin/entries/${editEntry.entry_id}`, editEntry.inputs);
      toast.success("Entry updated and footprint recalculated");
      setEditEntry(null);
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  if (!d)
    return (
      <div className="min-h-screen flex items-center justify-center" data-testid="user-detail-loading">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );

  const { user, entries, actions, activities, stats, history, recommendations } = d;
  const latest = entries[0];
  const pie = latest
    ? Object.entries(latest.breakdown).filter(([k]) => k !== "total").map(([k, v]) => ({ name: k[0].toUpperCase() + k.slice(1), value: v }))
    : [];

  return (
    <div className="min-h-screen bg-background pt-24 pb-20" data-testid="admin-user-detail-page">
      <div className="mx-auto max-w-7xl px-6">
        <Button variant="ghost" onClick={() => nav("/admin")} data-testid="back-to-admin-btn"
          className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5 -ml-3">
          <ArrowLeft className="mr-2 h-4 w-4" /> All users
        </Button>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-6">
          <div>
            <span className="label-xs">User profile</span>
            <h1 className="mt-2 font-display text-3xl tracking-tight" data-testid="detail-user-name">{user.name}</h1>
            <p className="mt-1 text-sm text-muted-foreground" data-testid="detail-user-email">{user.email}</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={user.role === "admin" ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}>
                {user.role}
              </Badge>
              <Badge variant="outline" className={user.status === "active" ? "border-primary/40 text-primary" : "border-destructive/40 text-destructive"}>
                {user.status}
              </Badge>
              <span className="label-xs">Joined {user.created_at?.slice(0, 10)}</span>
              <span className="label-xs">Last login {user.last_login ? user.last_login.slice(0, 16).replace("T", " ") : "—"}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LiveBadge lastUpdated={lastUpdated} testid="detail-live-badge" />
            <Button onClick={generatePlan} disabled={busy} variant="outline" data-testid="detail-generate-plan-btn"
              className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Sparkles className="mr-2 h-4 w-4" /> Generate plan</>}
            </Button>
            <Button onClick={toggleRole} variant="outline" data-testid="detail-toggle-role-btn"
              className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
              {user.role === "admin" ? <><ShieldOff className="mr-2 h-4 w-4" /> Demote</> : <><ShieldCheck className="mr-2 h-4 w-4" /> Make admin</>}
            </Button>
            <Button onClick={resetData} variant="outline" data-testid="detail-reset-data-btn"
              className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
              <RotateCcw className="mr-2 h-4 w-4" /> Reset data
            </Button>
            <Button onClick={toggleStatus} variant="outline" data-testid="detail-toggle-status-btn"
              className={`rounded-full ${user.status === "active"
                ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"}`}>
              {user.status === "active" ? <><Ban className="mr-2 h-4 w-4" /> Suspend</> : <><CheckCircle2 className="mr-2 h-4 w-4" /> Reactivate</>}
            </Button>
            <Button onClick={deleteUser} variant="outline" data-testid="detail-delete-user-btn"
              className="rounded-full border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive">
              <Trash2 className="mr-2 h-4 w-4" /> Delete user
            </Button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 lg:grid-cols-5 gap-4">
          <Kpi i={0} testid="detail-kpi-latest" label="Latest footprint" value={stats.latest_footprint ? `${stats.latest_footprint} kg` : "—"} icon={Gauge} />
          <Kpi i={1} testid="detail-kpi-entries" label="Entries logged" value={stats.entries_count} icon={ActivityIcon} />
          <Kpi i={2} testid="detail-kpi-actions" label="Actions adopted" value={stats.actions_done} icon={CheckCircle2} />
          <Kpi i={3} testid="detail-kpi-money" label="Money saved" value={`$${stats.money_saved}`} icon={Wallet} />
          <Kpi i={4} testid="detail-kpi-co2" label="CO₂ avoided" value={`${stats.co2_saved} kg`} icon={Leaf} />
        </div>
        <p className="mt-3 label-xs" data-testid="detail-events-count">{stats.events_count} logged events · user id {user.user_id}</p>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 rounded-lg border border-white/10 bg-card p-6" data-testid="detail-trend-chart">
            <h2 className="font-display text-lg tracking-tight">Footprint history</h2>
            <div className="mt-6 h-64">
              {history.length < 2 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">Not enough entries for a trend.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={history}>
                    <defs>
                      <linearGradient id="ug" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22c55e" stopOpacity={0.5} />
                        <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="hsl(150 15% 18%)" vertical={false} />
                    <XAxis dataKey="date" stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip {...chartTooltip} />
                    <Area type="monotone" dataKey="total" stroke="#22c55e" strokeWidth={2} fill="url(#ug)" />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-card p-6" data-testid="detail-breakdown-chart">
            <h2 className="font-display text-lg tracking-tight">Latest breakdown</h2>
            <div className="mt-2 h-64">
              {pie.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No entries yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pie} dataKey="value" nameKey="name" innerRadius={48} outerRadius={76} paddingAngle={3} stroke="none">
                      {pie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip {...chartTooltip} />
                    <Legend wrapperStyle={{ fontSize: 11, color: "hsl(150 10% 62%)" }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        <Tabs defaultValue="entries" className="mt-10">
          <TabsList className="bg-secondary border border-border" data-testid="detail-tabs">
            {[["entries", "Entries & raw data"], ["actions", "Adopted actions"], ["plan", "AI plan"], ["activity", "Activity log"]].map(([v, l]) => (
              <TabsTrigger key={v} value={v} data-testid={`detail-tab-${v}`}
                className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{l}</TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="entries" className="mt-6 space-y-4" data-testid="detail-entries-list">
            {entries.length === 0 && <p className="text-sm text-muted-foreground">This user has not logged any data.</p>}
            {entries.map((e) => (
              <div key={e.entry_id} className="rounded-lg border border-white/10 bg-card p-6" data-testid={`entry-${e.entry_id}`}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="label-xs">{e.created_at.slice(0, 16).replace("T", " ")}</span>
                    <div className="mt-1 font-display text-xl tracking-tight">{e.total_kg} kg CO₂e</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="border-border text-muted-foreground uppercase text-[10px] tracking-widest">{e.mode}</Badge>
                    <Button size="sm" variant="outline" onClick={() => setEditEntry({ ...e, inputs: { ...e.inputs } })}
                      data-testid={`edit-entry-${e.entry_id}`}
                      className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => deleteEntry(e.entry_id)}
                      data-testid={`delete-entry-${e.entry_id}`}
                      className="rounded-full border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                  {Object.entries(e.breakdown).filter(([k]) => k !== "total").map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-border bg-secondary/40 px-3 py-2">
                      <div className="label-xs">{k}</div>
                      <div className="mt-1 text-sm text-primary">{v} kg</div>
                    </div>
                  ))}
                </div>
                <div className="mt-4 border-t border-border pt-4">
                  <span className="label-xs">Submitted inputs</span>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-x-6 gap-y-2">
                    {Object.entries(e.inputs).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 text-xs">
                        <span className="text-muted-foreground">{INPUT_LABELS[k] || k}</span>
                        <span className="text-foreground">{typeof v === "boolean" ? (v ? "yes" : "no") : String(v)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </TabsContent>

          <TabsContent value="actions" className="mt-6">
            <div className="rounded-lg border border-white/10 bg-card overflow-hidden" data-testid="detail-actions-table">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    {["Action", "CO₂ saved", "Money saved", "Adopted at"].map((h) => <TableHead key={h} className="label-xs">{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {actions.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-10">No actions adopted.</TableCell></TableRow>
                  )}
                  {actions.map((a) => (
                    <TableRow key={a.title} className="border-border hover:bg-accent/40">
                      <TableCell className="text-sm">{a.title}</TableCell>
                      <TableCell className="text-sm text-primary">−{a.co2_saving_kg} kg</TableCell>
                      <TableCell className="text-sm text-primary">${a.money_saving}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{a.updated_at?.slice(0, 16).replace("T", " ")}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="plan" className="mt-6">
            {recommendations.length === 0 ? (
              <p className="text-sm text-muted-foreground">No plan generated for this user yet.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="detail-plan-list">
                {recommendations.map((t) => (
                  <div key={t.tip_id} className="rounded-lg border border-white/10 bg-card p-5">
                    <Badge variant="outline" className="border-border text-muted-foreground text-[10px] uppercase tracking-widest">{t.category}</Badge>
                    <h3 className="mt-3 font-display text-base tracking-tight">{t.title}</h3>
                    <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{t.description}</p>
                    <div className="mt-4 flex gap-4 label-xs">
                      <span>−{Math.round(t.co2_saving_kg)} kg</span><span>${Math.round(t.money_saving)}</span><span>{t.effort}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="activity" className="mt-6">
            <div className="rounded-lg border border-white/10 bg-card p-6" data-testid="detail-activity-log">
              {activities.length === 0 ? (
                <p className="text-sm text-muted-foreground">No recorded activity.</p>
              ) : (
                <ol className="relative border-l border-border ml-2">
                  {activities.map((a) => (
                    <li key={a.activity_id} className="ml-6 pb-6 last:pb-0">
                      <span className="absolute -left-[5px] mt-1.5 h-2 w-2 rounded-full bg-primary" />
                      <div className="text-sm text-foreground">{a.action.replace(/_/g, " ")}</div>
                      {a.detail && <div className="text-xs text-muted-foreground mt-0.5">{a.detail}</div>}
                      <div className="label-xs mt-1">{a.created_at.slice(0, 19).replace("T", " ")}</div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={!!editEntry} onOpenChange={(o) => !o && setEditEntry(null)}>
        <DialogContent className="bg-card border-border" data-testid="edit-entry-dialog">
          <DialogHeader>
            <DialogTitle className="font-display tracking-tight">Edit footprint entry</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Saving recalculates this user's breakdown and total from the new numbers.
            </DialogDescription>
          </DialogHeader>
          {editEntry && (
            <div className="grid grid-cols-2 gap-4 max-h-[55vh] overflow-auto pr-1">
              {EDITABLE.map(([k, label]) => (
                <div key={k}>
                  <Label className="label-xs">{label}</Label>
                  <Input type="number" min="0" step="any" value={editEntry.inputs[k] ?? 0}
                    onChange={(ev) => setEditEntry({ ...editEntry, inputs: { ...editEntry.inputs, [k]: ev.target.value } })}
                    data-testid={`edit-input-${k}`} className="mt-2 bg-secondary border-border" />
                </div>
              ))}
              <div>
                <Label className="label-xs">Diet</Label>
                <Select value={editEntry.inputs.diet}
                  onValueChange={(v) => setEditEntry({ ...editEntry, inputs: { ...editEntry.inputs, diet: v } })}>
                  <SelectTrigger className="mt-2 bg-secondary border-border" data-testid="edit-input-diet"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["meat_heavy", "average", "low_meat", "vegetarian", "vegan"].map((x) => (
                      <SelectItem key={x} value={x}>{x.replace("_", " ")}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="label-xs">Recycles</Label>
                <Select value={String(editEntry.inputs.recycles)}
                  onValueChange={(v) => setEditEntry({ ...editEntry, inputs: { ...editEntry.inputs, recycles: v === "true" } })}>
                  <SelectTrigger className="mt-2 bg-secondary border-border" data-testid="edit-input-recycles"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="true">yes</SelectItem>
                    <SelectItem value="false">no</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={saveEntry} disabled={busy} data-testid="save-entry-btn"
              className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save & recalculate"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
