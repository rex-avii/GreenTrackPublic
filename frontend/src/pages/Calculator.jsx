import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Loader2, Zap, Car, Utensils, Trash2, Droplets, ShoppingBag } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { Switch } from "../components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "../components/ui/tabs";
import { Progress } from "../components/ui/progress";
import { api, IMG } from "../lib/api";

const empty = {
  mode: "simple", electricity_kwh: "", gas_m3: "", car_km: "", public_transport_km: "", flight_hours: "",
  diet: "average", waste_kg_week: "", recycles: false, water_liters_day: "", shopping_spend: "",
  household_size: "1", region: "Global", currency: "USD",
};

const Num = ({ label, unit, value, onChange, testid, placeholder }) => (
  <div>
    <Label className="label-xs">{label}</Label>
    <div className="mt-2 relative">
      <Input type="number" min="0" step="any" value={value} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)} data-testid={testid}
        className="h-11 pr-20 bg-secondary border-border focus-visible:ring-primary" />
      <span className="absolute right-3 top-1/2 -translate-y-1/2 label-xs">{unit}</span>
    </div>
  </div>
);

export default function Calculator() {
  const [f, setF] = useState(empty);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));

  const detailed = f.mode === "detailed";
  const steps = detailed
    ? [
        { icon: Zap, title: "Home energy", sub: "Pull these from your latest utility bills." },
        { icon: Car, title: "Mobility", sub: "Distance travelled per month across modes." },
        { icon: Utensils, title: "Diet", sub: "Your typical eating pattern." },
        { icon: Trash2, title: "Waste, water & goods", sub: "Household consumption habits." },
      ]
    : [{ icon: Zap, title: "Quick estimate", sub: "Four essentials — done in under a minute." }];

  const submit = async () => {
    setBusy(true);
    try {
      const payload = { ...f, household_size: parseInt(f.household_size || "1", 10) };
      Object.keys(payload).forEach((k) => {
        if (["mode", "diet", "region", "currency"].includes(k) || typeof payload[k] === "boolean" || k === "household_size") return;
        payload[k] = parseFloat(payload[k] || 0) || 0;
      });
      await api.post("/footprint/calculate", payload);
      toast.success("Footprint calculated");
      nav("/dashboard?generated=1");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Calculation failed");
    } finally {
      setBusy(false);
    }
  };

  const pct = ((step + 1) / steps.length) * 100;
  const Icon = steps[step].icon;

  return (
    <div className="min-h-screen bg-background pt-24 pb-20" data-testid="calculator-page">
      <div className="relative h-40 overflow-hidden border-b border-border">
        <img src={IMG.turbines2} alt="Turbines" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/40" />
        <div className="relative mx-auto max-w-4xl px-6 h-full flex flex-col justify-center">
          <span className="label-xs">Data collection</span>
          <h1 className="mt-2 font-display text-3xl md:text-4xl tracking-tight">Log your carbon usage</h1>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-6 mt-10">
        <Tabs value={f.mode} onValueChange={(v) => { setF({ ...f, mode: v }); setStep(0); }}>
          <TabsList className="bg-secondary border border-border" data-testid="mode-tabs">
            <TabsTrigger value="simple" data-testid="mode-simple" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Simple form
            </TabsTrigger>
            <TabsTrigger value="detailed" data-testid="mode-detailed" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              Detailed survey
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {detailed && (
          <div className="mt-6">
            <div className="flex items-center justify-between">
              <span className="label-xs">Step {step + 1} of {steps.length}</span>
              <span className="label-xs">{Math.round(pct)}%</span>
            </div>
            <Progress value={pct} className="mt-2 h-1 bg-secondary" data-testid="survey-progress" />
          </div>
        )}

        <div className="mt-8 rounded-lg border border-white/10 bg-card p-8">
          <div className="flex items-start gap-4">
            <div className="rounded-lg bg-primary/10 border border-primary/25 p-2.5">
              <Icon className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="font-display text-xl tracking-tight">{steps[step].title}</h2>
              <p className="text-sm text-muted-foreground">{steps[step].sub}</p>
            </div>
          </div>

          <AnimatePresence mode="wait">
            <motion.div key={`${f.mode}-${step}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -14 }} transition={{ duration: 0.3 }} className="mt-8 grid sm:grid-cols-2 gap-6">

              {!detailed && (
                <>
                  <Num label="Electricity used" unit="kWh / mo" value={f.electricity_kwh} onChange={set("electricity_kwh")} testid="input-electricity" placeholder="320" />
                  <Num label="Car distance" unit="km / mo" value={f.car_km} onChange={set("car_km")} testid="input-car" placeholder="600" />
                  <div>
                    <Label className="label-xs">Diet pattern</Label>
                    <Select value={f.diet} onValueChange={set("diet")}>
                      <SelectTrigger className="mt-2 h-11 bg-secondary border-border" data-testid="input-diet">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="meat_heavy">Meat with most meals</SelectItem>
                        <SelectItem value="average">Average mixed diet</SelectItem>
                        <SelectItem value="low_meat">Low meat</SelectItem>
                        <SelectItem value="vegetarian">Vegetarian</SelectItem>
                        <SelectItem value="vegan">Vegan</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Num label="Household waste" unit="kg / week" value={f.waste_kg_week} onChange={set("waste_kg_week")} testid="input-waste" placeholder="8" />
                  <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-5 py-4">
                    <div>
                      <div className="text-sm">I recycle and compost regularly</div>
                      <div className="label-xs mt-1">Lowers your waste emission factor</div>
                    </div>
                    <Switch checked={f.recycles} onCheckedChange={set("recycles")} data-testid="input-recycles" />
                  </div>
                </>
              )}

              {detailed && step === 0 && (
                <>
                  <Num label="Electricity used" unit="kWh / mo" value={f.electricity_kwh} onChange={set("electricity_kwh")} testid="input-electricity" placeholder="320" />
                  <Num label="Natural gas" unit="m³ / mo" value={f.gas_m3} onChange={set("gas_m3")} testid="input-gas" placeholder="45" />
                  <Num label="Household size" unit="people" value={f.household_size} onChange={set("household_size")} testid="input-household" placeholder="3" />
                  <div>
                    <Label className="label-xs">Currency</Label>
                    <Select value={f.currency} onValueChange={set("currency")}>
                      <SelectTrigger className="mt-2 h-11 bg-secondary border-border" data-testid="input-currency"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["USD", "EUR", "GBP", "INR", "AUD", "CAD"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              {detailed && step === 1 && (
                <>
                  <Num label="Car distance" unit="km / mo" value={f.car_km} onChange={set("car_km")} testid="input-car" placeholder="600" />
                  <Num label="Public transport" unit="km / mo" value={f.public_transport_km} onChange={set("public_transport_km")} testid="input-transit" placeholder="120" />
                  <Num label="Flight time" unit="hrs / mo" value={f.flight_hours} onChange={set("flight_hours")} testid="input-flights" placeholder="2" />
                  <div>
                    <Label className="label-xs">Region</Label>
                    <Select value={f.region} onValueChange={set("region")}>
                      <SelectTrigger className="mt-2 h-11 bg-secondary border-border" data-testid="input-region"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {["Global", "North America", "Europe", "Asia", "Africa", "South America", "Oceania"].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              {detailed && step === 2 && (
                <div className="sm:col-span-2 space-y-3" data-testid="diet-options">
                  {[
                    { v: "meat_heavy", t: "Meat with most meals", d: "~216 kg CO₂e / month" },
                    { v: "average", t: "Average mixed diet", d: "~168 kg CO₂e / month" },
                    { v: "low_meat", t: "Low meat", d: "~120 kg CO₂e / month" },
                    { v: "vegetarian", t: "Vegetarian", d: "~114 kg CO₂e / month" },
                    { v: "vegan", t: "Vegan", d: "~87 kg CO₂e / month" },
                  ].map((o) => (
                    <button key={o.v} type="button" onClick={() => set("diet")(o.v)} data-testid={`diet-${o.v}`}
                      className={`w-full flex items-center justify-between rounded-lg border px-5 py-4 text-left transition-colors duration-200 ${
                        f.diet === o.v ? "border-primary/60 bg-primary/10" : "border-border bg-secondary/40 hover:bg-secondary"
                      }`}>
                      <div>
                        <div className="text-sm text-foreground">{o.t}</div>
                        <div className="label-xs mt-1">{o.d}</div>
                      </div>
                      {f.diet === o.v && <Check className="h-4 w-4 text-primary" />}
                    </button>
                  ))}
                </div>
              )}

              {detailed && step === 3 && (
                <>
                  <Num label="Household waste" unit="kg / week" value={f.waste_kg_week} onChange={set("waste_kg_week")} testid="input-waste" placeholder="8" />
                  <Num label="Water use" unit="L / day" value={f.water_liters_day} onChange={set("water_liters_day")} testid="input-water" placeholder="150" />
                  <div className="sm:col-span-2">
                    <Num label={`Goods & shopping spend (${f.currency})`} unit="per mo" value={f.shopping_spend} onChange={set("shopping_spend")} testid="input-shopping" placeholder="400" />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between rounded-lg border border-border bg-secondary/50 px-5 py-4">
                    <div>
                      <div className="text-sm">I recycle and compost regularly</div>
                      <div className="label-xs mt-1">Lowers your waste emission factor</div>
                    </div>
                    <Switch checked={f.recycles} onCheckedChange={set("recycles")} data-testid="input-recycles" />
                  </div>
                </>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-10 flex items-center justify-between border-t border-border pt-6">
            <Button variant="ghost" data-testid="calc-back-btn"
              onClick={() => (step === 0 ? nav("/dashboard") : setStep(step - 1))}
              className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5">
              <ArrowLeft className="mr-2 h-4 w-4" /> {step === 0 ? "Cancel" : "Back"}
            </Button>
            {step < steps.length - 1 ? (
              <Button onClick={() => setStep(step + 1)} data-testid="calc-next-btn"
                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                Continue <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            ) : (
              <Button onClick={submit} disabled={busy} data-testid="calc-submit-btn"
                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <>Calculate footprint <ShoppingBag className="ml-2 h-4 w-4" /></>}
              </Button>
            )}
          </div>
        </div>

        <p className="mt-6 flex items-center gap-2 label-xs">
          <Droplets className="h-3 w-3 text-primary" /> Leave a field blank if it does not apply — it counts as zero.
        </p>
      </div>
    </div>
  );
}
