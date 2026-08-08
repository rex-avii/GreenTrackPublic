import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, LineChart, Line,
} from "recharts";
import {
  Users, Activity, Leaf, Wallet, Plus, Trash2, Pencil, Loader2, Ban, CheckCircle2, Search, ChevronRight,
  Download, ShieldCheck, ShieldOff, RotateCcw, Sparkles,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Textarea } from "../components/ui/textarea";
import { Badge } from "../components/ui/badge";
import { Switch } from "../components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "../components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { api, API, IMG } from "../lib/api";
import { useLivePolling } from "../hooks/useLivePolling";
import { LiveBadge } from "../components/LiveBadge";

const chartTooltip = {
  contentStyle: { background: "hsl(150 20% 9%)", border: "1px solid hsl(150 15% 20%)", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "hsl(150 15% 90%)" },
};

const blankTip = { title: "", description: "", category: "Home Energy", co2_saving_kg: 0, money_saving: 0, effort: "low", active: true };

const Kpi = ({ label, value, icon: Icon, i, testid }) => (
  <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07, duration: 0.5 }}
    data-testid={testid} className="rounded-lg border border-white/10 bg-card p-5 transition-transform duration-200 hover:-translate-y-1">
    <div className="flex items-start justify-between">
      <span className="label-xs">{label}</span>
      <Icon className="h-4 w-4 text-primary" />
    </div>
    <div className="mt-4 font-display text-2xl md:text-3xl tracking-tight">{value}</div>
  </motion.div>
);

export default function Admin() {
  const nav = useNavigate();
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [tips, setTips] = useState([]);
  const [feed, setFeed] = useState([]);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [actionFilter, setActionFilter] = useState("all");
  const [actionTypes, setActionTypes] = useState([]);
  const [feedQ, setFeedQ] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(blankTip);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [s, t, a, at] = await Promise.all([
      api.get("/admin/stats"),
      api.get("/admin/tips"),
      api.get("/admin/activity", { params: { q: feedQ, action: actionFilter } }),
      api.get("/admin/activity-actions"),
    ]);
    setStats(s.data);
    setTips(t.data);
    setFeed(a.data);
    setActionTypes(at.data);
  }, [feedQ, actionFilter]);

  const loadUsers = useCallback(async () => {
    const { data } = await api.get("/admin/users", { params: { q, status: statusFilter, role: roleFilter } });
    setUsers(data);
  }, [q, statusFilter, roleFilter]);

  useEffect(() => {
    const t = setTimeout(() => loadUsers().catch(() => toast.error("Could not load users")), 250);
    return () => clearTimeout(t);
  }, [loadUsers]);

  useEffect(() => {
    const t = setTimeout(() => load().catch(() => toast.error("Could not load activity")), 250);
    return () => clearTimeout(t);
  }, [load]);

  const lastUpdated = useLivePolling(async () => {
    try {
      await Promise.all([load(), loadUsers()]);
    } catch {
      /* keep last known data on a failed refresh */
    }
  }, 10000);

  const saveTip = async () => {
    if (!form.title.trim() || !form.description.trim()) return toast.error("Title and description are required");
    setBusy(true);
    try {
      const payload = { ...form, co2_saving_kg: Number(form.co2_saving_kg) || 0, money_saving: Number(form.money_saving) || 0 };
      if (editing) await api.patch(`/admin/tips/${editing}`, payload);
      else await api.post("/admin/tips", payload);
      toast.success(editing ? "Recommendation updated" : "Recommendation created");
      setOpen(false);
      setEditing(null);
      setForm(blankTip);
      setTips((await api.get("/admin/tips")).data);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const removeTip = async (id) => {
    try {
      await api.delete(`/admin/tips/${id}`);
      setTips((p) => p.filter((t) => t.tip_id !== id));
      toast.success("Recommendation deleted");
    } catch {
      toast.error("Delete failed");
    }
  };

  const toggleUser = async (u) => {
    const status = u.status === "active" ? "suspended" : "active";
    try {
      await api.patch(`/admin/users/${u.user_id}`, { status });
      setUsers((p) => p.map((x) => (x.user_id === u.user_id ? { ...x, status } : x)));
      toast.success(`User ${status}`);
    } catch {
      toast.error("Could not update user");
    }
  };

  const toggleRole = async (u) => {
    const role = u.role === "admin" ? "user" : "admin";
    try {
      await api.patch(`/admin/users/${u.user_id}/role`, { role });
      setUsers((p) => p.map((x) => (x.user_id === u.user_id ? { ...x, role } : x)));
      toast.success(`${u.email} is now ${role}`);
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not change role");
    }
  };

  const removeUser = async (u) => {
    if (!window.confirm(`Delete ${u.email} and every entry, action and log they own? This cannot be undone.`)) return;
    try {
      await api.delete(`/admin/users/${u.user_id}`);
      setUsers((p) => p.filter((x) => x.user_id !== u.user_id));
      toast.success(`${u.email} deleted`);
      load();
    } catch (e) {
      toast.error(e.response?.data?.detail || "Could not delete user");
    }
  };

  const exportCsv = (kind) => {
    const token = localStorage.getItem("gt_token");
    fetch(`${API}/admin/export/${kind}`, { headers: { Authorization: `Bearer ${token}` } })
      .then((r) => r.blob())
      .then((blob) => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `greentrack-${kind}.csv`;
        a.click();
        URL.revokeObjectURL(a.href);
        toast.success(`${kind}.csv downloaded`);
      })
      .catch(() => toast.error("Export failed"));
  };

  if (!stats)
    return (
      <div className="min-h-screen flex items-center justify-center" data-testid="admin-loading">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );

  return (
    <div className="min-h-screen bg-background pt-16 pb-20" data-testid="admin-page">
      <div className="relative h-44 overflow-hidden border-b border-border grain">
        <img src={IMG.pines} alt="Forest" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/30" />
        <div className="relative mx-auto max-w-7xl px-6 h-full flex items-center justify-between">
          <div>
            <span className="label-xs">Control room</span>
            <h1 className="mt-2 font-display text-3xl md:text-4xl tracking-tight">Admin dashboard</h1>
          </div>
          <LiveBadge lastUpdated={lastUpdated} testid="admin-live-badge" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 mt-8">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Kpi i={0} testid="admin-kpi-users" label="Registered users" value={`${stats.total_users}`} icon={Users} />
          <Kpi i={1} testid="admin-kpi-entries" label="Footprint entries" value={stats.total_entries} icon={Activity} />
          <Kpi i={2} testid="admin-kpi-avg" label="Avg footprint (kg/mo)" value={stats.avg_footprint} icon={Leaf} />
          <Kpi i={3} testid="admin-kpi-saved" label="Community money saved" value={`$${stats.money_saved}`} icon={Wallet} />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2" data-testid="admin-export-bar">
          <span className="label-xs mr-1">Export everything</span>
          {["users", "entries", "activity", "actions", "tips"].map((k) => (
            <Button key={k} size="sm" variant="outline" onClick={() => exportCsv(k)} data-testid={`export-${k}-btn`}
              className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
              <Download className="h-3.5 w-3.5 mr-1.5" /> {k}.csv
            </Button>
          ))}
          <span className="label-xs ml-auto">
            {stats.active_users} active · {stats.suspended_users} suspended · {stats.admin_users} admin
          </span>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-lg border border-white/10 bg-card p-6" data-testid="admin-category-chart">
            <h2 className="font-display text-lg tracking-tight">Average emissions by category</h2>
            <div className="mt-6 h-64">
              {stats.total_entries === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No entries yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.category_totals}>
                    <CartesianGrid stroke="hsl(150 15% 18%)" vertical={false} />
                    <XAxis dataKey="name" stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip {...chartTooltip} cursor={{ fill: "hsl(150 20% 15%)" }} />
                    <Bar dataKey="value" fill="#22c55e" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-card p-6" data-testid="admin-trend-chart">
            <h2 className="font-display text-lg tracking-tight">Average footprint by month</h2>
            <div className="mt-6 h-64">
              {stats.trend.length === 0 ? (
                <div className="h-full flex items-center justify-center text-sm text-muted-foreground">No entries yet.</div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.trend}>
                    <CartesianGrid stroke="hsl(150 15% 18%)" vertical={false} />
                    <XAxis dataKey="month" stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <YAxis stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                    <Tooltip {...chartTooltip} />
                    <Line type="monotone" dataKey="avg" stroke="#22c55e" strokeWidth={2} dot={{ r: 3, fill: "#22c55e" }} />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>
        </div>

        <Tabs defaultValue="users" className="mt-10">
          <TabsList className="bg-secondary border border-border" data-testid="admin-tabs">
            <TabsTrigger value="users" data-testid="admin-tab-users" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Users</TabsTrigger>
            <TabsTrigger value="tips" data-testid="admin-tab-tips" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Recommendation library</TabsTrigger>
            <TabsTrigger value="activity" data-testid="admin-tab-activity" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">Activity feed</TabsTrigger>
          </TabsList>

          <TabsContent value="users" className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or email"
                  data-testid="admin-user-search" className="pl-9 bg-secondary border-border focus-visible:ring-primary" />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40 bg-secondary border-border" data-testid="admin-status-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="w-36 bg-secondary border-border" data-testid="admin-role-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="user">Users</SelectItem>
                  <SelectItem value="admin">Admins</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="mt-4 rounded-lg border border-white/10 bg-card overflow-hidden" data-testid="admin-users-table">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    {["User", "Role", "Entries", "Latest footprint", "Saved", "Events", "Status", "Last seen", ""].map((h) => (
                      <TableHead key={h} className="label-xs">{h}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.length === 0 && (
                    <TableRow><TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-10">No users match this filter.</TableCell></TableRow>
                  )}
                  {users.map((u) => (
                    <TableRow key={u.user_id} onClick={() => nav(`/admin/users/${u.user_id}`)}
                      className="border-border hover:bg-accent/40 cursor-pointer" data-testid={`user-row-${u.email}`}>
                      <TableCell>
                        <div className="text-sm">{u.name}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className={u.role === "admin" ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}>
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{u.entries_count}</TableCell>
                      <TableCell className="text-sm">{u.latest_footprint ? `${u.latest_footprint} kg` : "—"}</TableCell>
                      <TableCell className="text-sm text-primary">${u.money_saved} / {u.co2_saved} kg</TableCell>
                      <TableCell className="text-sm">{u.events_count}</TableCell>
                      <TableCell>
                        <span className={`text-xs ${u.status === "active" ? "text-primary" : "text-destructive"}`}>{u.status}</span>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">{u.last_seen ? u.last_seen.slice(0, 10) : "—"}</TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button size="sm" variant="ghost" title={u.role === "admin" ? "Demote to user" : "Promote to admin"}
                          onClick={(e) => { e.stopPropagation(); toggleRole(u); }} data-testid={`role-user-${u.email}`}
                          className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5">
                          {u.role === "admin" ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" title={u.status === "active" ? "Suspend" : "Reactivate"}
                          onClick={(e) => { e.stopPropagation(); toggleUser(u); }} data-testid={`toggle-user-${u.email}`}
                          className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5">
                          {u.status === "active" ? <Ban className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                        </Button>
                        <Button size="sm" variant="ghost" title="Delete user and all their data"
                          onClick={(e) => { e.stopPropagation(); removeUser(u); }} data-testid={`delete-user-${u.email}`}
                          className="rounded-full text-destructive hover:text-destructive hover:bg-destructive/10">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); nav(`/admin/users/${u.user_id}`); }}
                          data-testid={`view-user-${u.email}`}
                          className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5">
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-6">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input value={feedQ} onChange={(e) => setFeedQ(e.target.value)} placeholder="Search by email, action or detail"
                  data-testid="admin-activity-search" className="pl-9 bg-secondary border-border focus-visible:ring-primary" />
              </div>
              <Select value={actionFilter} onValueChange={setActionFilter}>
                <SelectTrigger className="w-56 bg-secondary border-border" data-testid="admin-action-filter"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All event types</SelectItem>
                  {actionTypes.map((a) => (
                    <SelectItem key={a} value={a}>{a.replace(/_/g, " ")}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="label-xs">{feed.length} events</span>
            </div>

            <div className="mt-4 rounded-lg border border-white/10 bg-card overflow-hidden" data-testid="admin-activity-table">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    {["When", "User", "Action", "Detail"].map((h) => <TableHead key={h} className="label-xs">{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {feed.length === 0 && (
                    <TableRow><TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-10">No activity matches this filter.</TableCell></TableRow>
                  )}
                  {feed.map((a) => (
                    <TableRow key={a.activity_id} onClick={() => nav(`/admin/users/${a.user_id}`)}
                      className="border-border hover:bg-accent/40 cursor-pointer">
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">{a.created_at.slice(0, 19).replace("T", " ")}</TableCell>
                      <TableCell className="text-sm">{a.email}</TableCell>
                      <TableCell className="text-sm text-primary">{a.action.replace(/_/g, " ")}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">{a.detail}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          <TabsContent value="tips" className="mt-6">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Curated recommendations shown to every user alongside their AI plan.</p>
              <Button onClick={() => { setEditing(null); setForm(blankTip); setOpen(true); }} data-testid="add-tip-btn"
                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                <Plus className="mr-2 h-4 w-4" /> New recommendation
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="admin-tips-list">
              {tips.length === 0 && <p className="text-sm text-muted-foreground">Library is empty.</p>}
              {tips.map((t) => (
                <div key={t.tip_id} data-testid={`tip-card-${t.tip_id}`}
                  className="rounded-lg border border-white/10 bg-card p-5 flex flex-col transition-transform duration-200 hover:-translate-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant="outline" className="border-border text-muted-foreground text-[10px] uppercase tracking-widest">{t.category}</Badge>
                    <span className={`text-xs ${t.active ? "text-primary" : "text-muted-foreground"}`}>{t.active ? "active" : "hidden"}</span>
                  </div>
                  <h3 className="mt-3 font-display text-base tracking-tight">{t.title}</h3>
                  <p className="mt-2 text-sm text-muted-foreground flex-1 leading-relaxed">{t.description}</p>
                  <div className="mt-4 flex items-center gap-4 label-xs">
                    <span>−{t.co2_saving_kg} kg</span><span>${t.money_saving}</span><span>{t.effort}</span>
                  </div>
                  <div className="mt-4 flex gap-2">
                    <Button size="sm" variant="outline" data-testid={`edit-tip-${t.tip_id}`}
                      onClick={() => { setEditing(t.tip_id); setForm({ ...t }); setOpen(true); }}
                      className="rounded-full border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => removeTip(t.tip_id)} data-testid={`delete-tip-${t.tip_id}`}
                      className="rounded-full border-destructive/30 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-card border-border" data-testid="tip-dialog">
          <DialogHeader>
            <DialogTitle className="font-display tracking-tight">{editing ? "Edit recommendation" : "New recommendation"}</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Curated recommendations appear in every user's plan alongside their AI tips.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label className="label-xs">Title</Label>
              <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}
                data-testid="tip-title-input" className="mt-2 bg-secondary border-border" />
            </div>
            <div>
              <Label className="label-xs">Description</Label>
              <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}
                data-testid="tip-desc-input" className="mt-2 bg-secondary border-border" rows={3} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="label-xs">Category</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger className="mt-2 bg-secondary border-border" data-testid="tip-category-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["Home Energy", "Travel", "Food", "Waste", "Water", "Goods", "General"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="label-xs">Effort</Label>
                <Select value={form.effort} onValueChange={(v) => setForm({ ...form, effort: v })}>
                  <SelectTrigger className="mt-2 bg-secondary border-border" data-testid="tip-effort-select"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {["low", "medium", "high"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="label-xs">CO₂ saving (kg/mo)</Label>
                <Input type="number" value={form.co2_saving_kg} onChange={(e) => setForm({ ...form, co2_saving_kg: e.target.value })}
                  data-testid="tip-co2-input" className="mt-2 bg-secondary border-border" />
              </div>
              <div>
                <Label className="label-xs">Money saving (/mo)</Label>
                <Input type="number" value={form.money_saving} onChange={(e) => setForm({ ...form, money_saving: e.target.value })}
                  data-testid="tip-money-input" className="mt-2 bg-secondary border-border" />
              </div>
            </div>
            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-4 py-3">
              <span className="text-sm">Visible to users</span>
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })} data-testid="tip-active-switch" />
            </div>
          </div>
          <DialogFooter>
            <Button onClick={saveTip} disabled={busy} data-testid="save-tip-btn"
              className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : editing ? "Save changes" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
