import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Leaf, ArrowRight, Zap, Car, Utensils, Trash2, Sparkles, TrendingDown, Wallet, BarChart3, ShieldCheck, Mail,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { IMG, LOGO } from "../lib/api";

const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  show: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.7, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] } }),
};

const Stat = ({ value, label, i }) => (
  <motion.div variants={fadeUp} custom={i} initial="hidden" whileInView="show" viewport={{ once: true }}
    className="border-l border-border pl-5">
    <div className="font-display text-3xl md:text-4xl text-primary">{value}</div>
    <div className="label-xs mt-2">{label}</div>
  </motion.div>
);

const steps = [
  { icon: Mail, t: "Verify with OTP", d: "Passwordless sign-in. A six-digit code lands in your inbox — no password to forget or leak." },
  { icon: BarChart3, t: "Log your usage", d: "Quick estimate in 60 seconds, or run the detailed survey across energy, travel, food, waste and water." },
  { icon: Sparkles, t: "Get AI solutions", d: "Claude analyses your exact numbers and returns ranked actions with real monthly savings." },
  { icon: Wallet, t: "Track money saved", d: "Tick off actions as you adopt them. Watch CO₂ drop and cash saved climb, month after month." },
];

export default function Landing() {
  const nav = useNavigate();
  return (
    <div className="min-h-screen bg-background overflow-x-hidden" data-testid="landing-page">
      {/* HERO */}
      <section className="relative min-h-screen flex items-end grain overflow-hidden">
        <div className="absolute inset-0">
          <motion.img
            initial={{ scale: 1.15, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 2.2, ease: "easeOut" }}
            src={IMG.hero} alt="Misty forest" className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-background/80 to-background/40" />
        </div>
        <div className="glow h-[420px] w-[420px] -top-24 right-10" />

        <div className="relative mx-auto max-w-7xl px-6 pb-20 pt-36 w-full">
          <motion.div variants={fadeUp} custom={0} initial="hidden" animate="show"
            className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-4 py-1.5">
            <Leaf className="h-3.5 w-3.5 text-primary" />
            <span className="label-xs !text-primary">Carbon intelligence for households</span>
          </motion.div>

          <motion.h1 variants={fadeUp} custom={1} initial="hidden" animate="show"
            className="mt-8 font-display font-light text-4xl sm:text-5xl lg:text-6xl tracking-tight max-w-4xl leading-[1.05]">
            Cut your carbon.
            <br />
            <span className="text-primary font-normal">Keep the savings.</span>
          </motion.h1>

          <motion.p variants={fadeUp} custom={2} initial="hidden" animate="show"
            className="mt-6 max-w-xl text-base md:text-lg text-muted-foreground leading-relaxed">
            GreenTrack.ai measures where your emissions actually come from, then hands you a ranked plan of
            changes that shrink your footprint and your bills at the same time.
          </motion.p>

          <motion.div variants={fadeUp} custom={3} initial="hidden" animate="show" className="mt-10 flex flex-wrap gap-3">
            <Button size="lg" onClick={() => nav("/auth")} data-testid="hero-get-started-btn"
              className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85 h-12 px-7 text-sm transition-transform duration-200 hover:-translate-y-0.5">
              Start free measurement <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => document.getElementById("how")?.scrollIntoView({ behavior: "smooth" })}
              data-testid="hero-how-btn"
              className="rounded-full h-12 px-7 text-sm border-white/15 bg-white/5 text-foreground hover:bg-white/10 hover:text-foreground">
              See how it works
            </Button>
          </motion.div>

          <div className="mt-20 grid grid-cols-2 md:grid-cols-4 gap-8">
            <Stat i={0} value="6" label="Emission categories" />
            <Stat i={1} value="AI" label="Personalised plans" />
            <Stat i={2} value="$1.4k" label="Avg yearly savings" />
            <Stat i={3} value="OTP" label="Passwordless security" />
          </div>
        </div>
      </section>

      {/* MARQUEE */}
      <div className="border-y border-border py-4 overflow-hidden bg-card/40">
        <div className="flex w-max animate-marquee gap-12 pr-12">
          {[...Array(2)].map((_, k) => (
            <div key={k} className="flex gap-12">
              {["Electricity", "Natural gas", "Car travel", "Public transit", "Air travel", "Diet", "Waste", "Water", "Goods"].map((x) => (
                <span key={x} className="label-xs whitespace-nowrap">{x}</span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* BENTO */}
      <section id="impact" className="mx-auto max-w-7xl px-6 py-24 md:py-32">
        <motion.h2 variants={fadeUp} initial="hidden" whileInView="show" viewport={{ once: true }}
          className="font-display text-base md:text-lg text-muted-foreground max-w-2xl">
          Most people overestimate the impact of small gestures and miss the two or three changes that
          actually move the needle. <span className="text-foreground">We find those for you.</span>
        </motion.h2>

        <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
          <motion.div variants={fadeUp} custom={0} initial="hidden" whileInView="show" viewport={{ once: true }}
            className="md:col-span-2 md:row-span-2 relative overflow-hidden rounded-lg border border-white/10 min-h-[380px] group">
            <img src={IMG.pines} alt="Pine forest" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-background/70 to-transparent" />
            <div className="relative p-8 md:p-12 h-full flex flex-col justify-end">
              <TrendingDown className="h-6 w-6 text-primary" />
              <h3 className="mt-5 font-display text-2xl md:text-3xl tracking-tight">Reduction that pays for itself</h3>
              <p className="mt-3 max-w-md text-sm text-muted-foreground leading-relaxed">
                Every recommendation carries an estimated monthly CO₂ reduction and a currency figure, so you
                can prioritise by wallet as much as by planet.
              </p>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} custom={1} initial="hidden" whileInView="show" viewport={{ once: true }}
            className="rounded-lg border border-white/10 bg-card p-8 transition-transform duration-200 hover:-translate-y-1">
            <Sparkles className="h-5 w-5 text-primary" />
            <h3 className="mt-5 font-display text-xl tracking-tight">AI, not generic checklists</h3>
            <p className="mt-3 text-sm text-muted-foreground leading-relaxed">
              Your numbers go to Claude Sonnet 4.6, which ranks interventions against your biggest categories.
            </p>
          </motion.div>

          <motion.div variants={fadeUp} custom={2} initial="hidden" whileInView="show" viewport={{ once: true }}
            className="relative overflow-hidden rounded-lg border border-white/10 min-h-[180px] group">
            <img src={IMG.turbines} alt="Wind turbines" className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
            <div className="absolute inset-0 bg-background/65" />
            <div className="relative p-8">
              <Wallet className="h-5 w-5 text-primary" />
              <h3 className="mt-4 font-display text-xl tracking-tight">Savings ledger</h3>
              <p className="mt-2 text-sm text-muted-foreground">Completed actions accumulate into a running total.</p>
            </div>
          </motion.div>

          {[
            { icon: Zap, t: "Home energy", d: "Electricity and gas, converted with grid-accurate factors." },
            { icon: Car, t: "Mobility", d: "Car, transit and flight hours weighted separately." },
            { icon: Utensils, t: "Diet", d: "Five dietary profiles from meat-heavy to vegan." },
            { icon: Trash2, t: "Waste & water", d: "Recycling behaviour changes your waste factor." },
            { icon: ShieldCheck, t: "OTP security", d: "Codes expire in 10 minutes, capped at 5 attempts." },
            { icon: BarChart3, t: "Month-on-month", d: "Every submission is archived into a trend line." },
          ].map((f, i) => (
            <motion.div key={f.t} variants={fadeUp} custom={i * 0.4} initial="hidden" whileInView="show" viewport={{ once: true }}
              className="rounded-lg border border-white/10 bg-card p-7 transition-transform duration-200 hover:-translate-y-1">
              <f.icon className="h-5 w-5 text-primary" />
              <h3 className="mt-4 font-display text-lg tracking-tight">{f.t}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{f.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* HOW */}
      <section id="how" className="relative border-t border-border py-24 md:py-32">
        <div className="glow h-[360px] w-[360px] top-10 left-1/4" />
        <div className="relative mx-auto max-w-7xl px-6">
          <span className="label-xs">The process</span>
          <h2 className="mt-4 font-display text-3xl md:text-4xl tracking-tight max-w-2xl">Four steps from guesswork to a costed plan</h2>
          <div className="mt-16 grid grid-cols-1 md:grid-cols-4 gap-px bg-border rounded-lg overflow-hidden">
            {steps.map((s, i) => (
              <motion.div key={s.t} variants={fadeUp} custom={i} initial="hidden" whileInView="show" viewport={{ once: true }}
                className="bg-card p-8 transition-colors duration-300 hover:bg-accent">
                <span className="font-display text-5xl text-primary/25">0{i + 1}</span>
                <s.icon className="mt-6 h-5 w-5 text-primary" />
                <h3 className="mt-4 font-display text-lg tracking-tight">{s.t}</h3>
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.d}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="relative overflow-hidden border-t border-border">
        <img src={IMG.turbines2} alt="Turbines at dusk" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-background/85" />
        <div className="relative mx-auto max-w-3xl px-6 py-28 text-left">
          <motion.img initial={{ opacity: 0, scale: 0.8 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
            transition={{ duration: 0.8 }} src={LOGO} alt="GreenTrack.ai"
            className="h-20 w-20 rounded-full bg-white object-cover ring-1 ring-primary/40 animate-float" />
          <h2 className="mt-8 font-display text-3xl md:text-4xl tracking-tight">
            Know your number. Then bring it down.
          </h2>
          <p className="mt-4 text-sm md:text-base text-muted-foreground max-w-lg leading-relaxed">
            No credit card, no password. Enter your email, verify the code, and get your first footprint report
            in under two minutes.
          </p>
          <Button size="lg" onClick={() => nav("/auth")} data-testid="cta-start-btn"
            className="mt-9 rounded-full bg-primary text-primary-foreground hover:bg-primary/85 h-12 px-7 transition-transform duration-200 hover:-translate-y-0.5">
            Create my account <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </div>
      </section>

      <footer className="border-t border-border py-10">
        <div className="mx-auto max-w-7xl px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src={LOGO} alt="logo" className="h-7 w-7 rounded-full bg-white object-cover" />
            <span className="font-display text-sm">greentrack<span className="text-primary">.ai</span></span>
          </div>
          <span className="label-xs">© 2026 GreenTrack.ai — measure, reduce, save</span>
        </div>
      </footer>
    </div>
  );
}
