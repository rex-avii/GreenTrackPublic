import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, Legend,
} from "recharts";
import { ArrowLeft, Loader2, Ban, CheckCircle2, Gauge, Wallet, Leaf, Activity as ActivityIcon } from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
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

export default function AdminUserDetail() {
  const { userId } = useParams();
  const nav = useNavigate();
  const [d, setD] = useState(null);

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
          <div className="flex items-center gap-3">
            <LiveBadge lastUpdated={lastUpdated} testid="detail-live-badge" />
            <Button onClick={toggleStatus} variant="outline" data-testid="detail-toggle-status-btn"
              className={`rounded-full ${user.status === "active"
                ? "border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                : "border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary"}`}>
              {user.status === "active" ? <><Ban className="mr-2 h-4 w-4" /> Suspend user</> : <><CheckCircle2 className="mr-2 h-4 w-4" /> Reactivate user</>}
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
                  <Badge variant="outline" className="border-border text-muted-foreground uppercase text-[10px] tracking-widest">{e.mode}</Badge>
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
    </div>
  );
}
