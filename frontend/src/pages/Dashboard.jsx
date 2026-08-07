import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, ResponsiveContainer, Tooltip, PieChart, Pie, Cell, Legend,
} from "recharts";
import {
  Plus, Sparkles, Leaf, TrendingDown, TrendingUp, Wallet, Trees, Loader2, Check, Gauge,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { api, IMG } from "../lib/api";
import { useAuth } from "../context/AuthContext";

const COLORS = ["#22c55e", "#5ec89b", "#2f9e79", "#8fbf49", "#4fa3b8", "#a3e635"];

const Kpi = ({ label, value, sub, icon: Icon, i, testid }) => (
  <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.07, duration: 0.5 }}
    data-testid={testid}
    className="rounded-lg border border-white/10 bg-card p-5 transition-transform duration-200 hover:-translate-y-1">
    <div className="flex items-start justify-between">
      <span className="label-xs">{label}</span>
      <Icon className="h-4 w-4 text-primary" />
    </div>
    <div className="mt-4 font-display text-2xl md:text-3xl tracking-tight">{value}</div>
    {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
  </motion.div>
);

const chartTooltip = {
  contentStyle: { background: "hsl(150 20% 9%)", border: "1px solid hsl(150 15% 20%)", borderRadius: 8, fontSize: 12 },
  labelStyle: { color: "hsl(150 15% 90%)" },
};

export default function Dashboard() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [sum, setSum] = useState(null);
  const [recs, setRecs] = useState({ tips: [], curated: [], actions: [], ai_powered: false });
  const [gen, setGen] = useState(false);

  const load = useCallback(async () => {
    const [s, r] = await Promise.all([api.get("/footprint/summary"), api.get("/recommendations")]);
    setSum(s.data);
    setRecs(r.data);
  }, []);

  useEffect(() => {
    load().catch(() => toast.error("Could not load your dashboard"));
  }, [load]);

  const generate = async () => {
    setGen(true);
    try {
      const { data } = await api.post("/recommendations/generate");
      setRecs((p) => ({ ...p, tips: data.tips, curated: data.curated, ai_powered: data.ai_powered }));
      toast.success(data.ai_powered ? "AI plan ready" : "Plan ready (AI unavailable, using expert library)");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not generate plan");
    } finally {
      setGen(false);
    }
  };

  const toggle = async (tip) => {
    const done = !recs.actions.some((a) => a.title === tip.title);
    try {
      const { data } = await api.post("/actions/toggle", {
        title: tip.title, co2_saving_kg: tip.co2_saving_kg, money_saving: tip.money_saving, done,
      });
      setRecs((p) => ({ ...p, actions: data.actions }));
      const s = await api.get("/footprint/summary");
      setSum(s.data);
    } catch {
      toast.error("Could not update action");
    }
  };

  if (!sum)
    return (
      <div className="min-h-screen flex items-center justify-center" data-testid="dashboard-loading">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
      </div>
    );

  const latest = sum.latest;
  const pie = latest
    ? Object.entries(latest.breakdown).filter(([k]) => k !== "total").map(([k, v]) => ({ name: k[0].toUpperCase() + k.slice(1), value: v }))
    : [];
  const vsAvg = latest ? Math.round(((latest.total_kg - sum.global_avg_monthly_kg) / sum.global_avg_monthly_kg) * 100) : 0;
  const allTips = [...recs.tips, ...recs.curated.filter((c) => !recs.tips.some((t) => t.title === c.title))];

  return (
    <div className="min-h-screen bg-background pt-16 pb-20" data-testid="dashboard-page">
      {/* banner */}
      <div className="relative h-44 overflow-hidden border-b border-border grain">
        <img src={IMG.turbines2} alt="Wind turbines" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/30" />
        <div className="relative mx-auto max-w-7xl px-6 h-full flex items-center justify-between">
          <div>
            <span className="label-xs">Your footprint</span>
            <h1 className="mt-2 font-display text-3xl md:text-4xl tracking-tight">
              Hello, {user?.name}
            </h1>
          </div>
          <Button onClick={() => nav("/calculator")} data-testid="new-entry-btn"
            className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85 transition-transform duration-200 hover:-translate-y-0.5">
            <Plus className="mr-2 h-4 w-4" /> New entry
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-6 mt-8">
        {!latest ? (
          <div className="rounded-lg border border-dashed border-border bg-card/50 p-14 text-center" data-testid="dashboard-empty">
            <Leaf className="mx-auto h-8 w-8 text-primary" />
            <h2 className="mt-5 font-display text-2xl tracking-tight">No data yet</h2>
            <p className="mt-2 text-sm text-muted-foreground">Log your first month of usage to unlock charts and AI recommendations.</p>
            <Button onClick={() => nav("/calculator")} data-testid="empty-start-btn"
              className="mt-7 rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
              Start measuring
            </Button>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <Kpi i={0} testid="kpi-total" label="Monthly footprint" value={`${latest.total_kg} kg`} icon={Gauge}
                sub={`${vsAvg >= 0 ? `${vsAvg}% above` : `${Math.abs(vsAvg)}% below`} global average`} />
              <Kpi i={1} testid="kpi-change" label="Vs last entry"
                value={sum.change_pct === null ? "—" : `${sum.change_pct > 0 ? "+" : ""}${sum.change_pct}%`}
                icon={sum.change_pct !== null && sum.change_pct > 0 ? TrendingUp : TrendingDown}
                sub={sum.change_pct === null ? "Need a second entry" : "Month-on-month change"} />
              <Kpi i={2} testid="kpi-money" label="Money saved" value={`$${sum.money_saved}`} icon={Wallet}
                sub={`${sum.actions_done} actions adopted`} />
              <Kpi i={3} testid="kpi-co2" label="CO₂ avoided" value={`${sum.co2_saved} kg`} icon={Leaf} sub="From completed actions" />
              <Kpi i={4} testid="kpi-trees" label="Tree equivalent" value={sum.trees_equivalent} icon={Trees} sub="Trees to offset a month" />
            </div>

            <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 rounded-lg border border-white/10 bg-card p-6" data-testid="trend-chart">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg tracking-tight">Footprint over time</h2>
                  <span className="label-xs">kg CO₂e / month</span>
                </div>
                <div className="mt-6 h-72">
                  {sum.history.length < 2 ? (
                    <div className="h-full flex items-center justify-center text-sm text-muted-foreground" data-testid="trend-empty">
                      Add another entry to see your trend line.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={sum.history}>
                        <defs>
                          <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#22c55e" stopOpacity={0.5} />
                            <stop offset="100%" stopColor="#22c55e" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke="hsl(150 15% 18%)" vertical={false} />
                        <XAxis dataKey="date" stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                        <YAxis stroke="hsl(150 10% 55%)" fontSize={11} tickLine={false} axisLine={false} />
                        <Tooltip {...chartTooltip} />
                        <Area type="monotone" dataKey="total" stroke="#22c55e" strokeWidth={2} fill="url(#g1)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-card p-6" data-testid="breakdown-chart">
                <h2 className="font-display text-lg tracking-tight">Where it comes from</h2>
                <div className="mt-2 h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={pie} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={3} stroke="none">
                        {pie.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                      </Pie>
                      <Tooltip {...chartTooltip} />
                      <Legend wrapperStyle={{ fontSize: 11, color: "hsl(150 10% 62%)" }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* recommendations */}
            <div className="mt-10 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="label-xs">Your plan</span>
                <h2 className="mt-2 font-display text-2xl tracking-tight">Reduce carbon, save money</h2>
              </div>
              <div className="flex items-center gap-3">
                {recs.ai_powered && <Badge className="bg-primary/15 text-primary border border-primary/30 hover:bg-primary/20">AI generated</Badge>}
                <Button onClick={generate} disabled={gen} data-testid="generate-recs-btn"
                  className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                  {gen ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analysing</> : <><Sparkles className="mr-2 h-4 w-4" /> {recs.tips.length ? "Regenerate plan" : "Generate AI plan"}</>}
                </Button>
              </div>
            </div>

            {allTips.length === 0 ? (
              <div className="mt-6 rounded-lg border border-dashed border-border bg-card/50 p-12 text-center" data-testid="recs-empty">
                <Sparkles className="mx-auto h-7 w-7 text-primary" />
                <p className="mt-4 text-sm text-muted-foreground">Generate your personalised plan to see ranked actions.</p>
              </div>
            ) : (
              <div className="mt-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4" data-testid="recs-list">
                {allTips.map((t, i) => {
                  const done = recs.actions.some((a) => a.title === t.title);
                  return (
                    <motion.div key={t.tip_id || t.title} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05, duration: 0.45 }} data-testid={`rec-card-${i}`}
                      className={`rounded-lg border p-6 flex flex-col transition-transform duration-200 hover:-translate-y-1 ${
                        done ? "border-primary/50 bg-primary/[0.07]" : "border-white/10 bg-card"
                      }`}>
                      <div className="flex items-center justify-between gap-3">
                        <Badge variant="outline" className="border-border text-muted-foreground text-[10px] uppercase tracking-widest">
                          {t.category}
                        </Badge>
                        <span className="label-xs">{t.effort} effort</span>
                      </div>
                      <h3 className="mt-4 font-display text-lg tracking-tight leading-snug">{t.title}</h3>
                      <p className="mt-2 text-sm text-muted-foreground leading-relaxed flex-1">{t.description}</p>
                      <div className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-4">
                        <div>
                          <div className="label-xs">CO₂ / mo</div>
                          <div className="mt-1 font-display text-lg text-primary">−{Math.round(t.co2_saving_kg)} kg</div>
                        </div>
                        <div>
                          <div className="label-xs">Money / mo</div>
                          <div className="mt-1 font-display text-lg text-primary">${Math.round(t.money_saving)}</div>
                        </div>
                      </div>
                      <Button onClick={() => toggle(t)} variant={done ? "secondary" : "outline"}
                        data-testid={`rec-toggle-${i}`}
                        className={`mt-5 rounded-full ${done ? "bg-primary/20 text-primary hover:bg-primary/30 hover:text-primary" : "border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground"}`}>
                        {done ? <><Check className="mr-2 h-4 w-4" /> Adopted</> : "Mark as adopted"}
                      </Button>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
