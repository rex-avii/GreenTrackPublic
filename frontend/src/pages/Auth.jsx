import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Mail, ShieldCheck, Loader2 } from "lucide-react";
import { Button } from "../components/ui/button";
import { Input } from "../components/ui/input";
import { Label } from "../components/ui/label";
import { api, IMG, LOGO } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export default function Auth() {
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const { user, login } = useAuth();
  const nav = useNavigate();

  useEffect(() => {
    if (user) nav(user.role === "admin" ? "/admin" : "/dashboard", { replace: true });
  }, [user, nav]);

  useEffect(() => {
    if (!seconds) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [seconds]);

  const sendOtp = async (e) => {
    e?.preventDefault();
    if (!email.includes("@")) return toast.error("Enter a valid email address");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/request-otp", { email, name });
      setDevCode(data.dev_code || "");
      setStep("otp");
      setSeconds(45);
      toast.success(data.delivered ? `Code sent to ${email}` : "Code generated — shown below");
    } catch (err) {
      toast.error(err.response?.data?.detail || "Could not send code");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e?.preventDefault();
    if (code.length !== 6) return toast.error("Enter the 6-digit code");
    setBusy(true);
    try {
      const { data } = await api.post("/auth/verify-otp", { email, code });
      login(data.token, data.user);
      toast.success(`Welcome, ${data.user.name}`);
      nav(data.user.role === "admin" ? "/admin" : "/dashboard", { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.detail || "Verification failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2" data-testid="auth-page">
      <div className="relative hidden lg:block grain overflow-hidden">
        <img src={IMG.pines} alt="Forest" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-br from-background/90 via-background/60 to-background/95" />
        <div className="glow h-96 w-96 bottom-10 -left-20" />
        <div className="relative h-full flex flex-col justify-end p-14">
          <h2 className="font-display text-3xl tracking-tight max-w-sm leading-tight">
            Every tonne you avoid is money you never spent.
          </h2>
          <p className="mt-4 max-w-sm text-sm text-muted-foreground leading-relaxed">
            Passwordless access, secured by a one-time code delivered to your inbox.
          </p>
        </div>
      </div>

      <div className="relative flex items-center justify-center px-6 py-28">
        <div className="glow h-72 w-72 top-20 right-0" />
        <div className="relative w-full max-w-sm">
          <img src={LOGO} alt="GreenTrack.ai" className="h-16 w-16 rounded-full bg-white object-cover ring-1 ring-primary/40" />
          <AnimatePresence mode="wait">
            {step === "email" ? (
              <motion.form key="email" onSubmit={sendOtp}
                initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.35 }} className="mt-8" data-testid="email-step">
                <span className="label-xs">Step 1 of 2</span>
                <h1 className="mt-3 font-display text-3xl tracking-tight">Sign in to GreenTrack</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  We'll email you a one-time code. New here? An account is created automatically.
                </p>

                <div className="mt-8 space-y-4">
                  <div>
                    <Label className="label-xs">Name (optional)</Label>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Alex Green"
                      data-testid="auth-name-input"
                      className="mt-2 h-11 bg-secondary border-border focus-visible:ring-primary" />
                  </div>
                  <div>
                    <Label className="label-xs">Email address</Label>
                    <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com"
                      data-testid="auth-email-input"
                      className="mt-2 h-11 bg-secondary border-border focus-visible:ring-primary" />
                  </div>
                </div>

                <Button type="submit" disabled={busy} data-testid="send-otp-btn"
                  className="mt-7 w-full h-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><Mail className="mr-2 h-4 w-4" /> Send verification code</>}
                </Button>
              </motion.form>
            ) : (
              <motion.form key="otp" onSubmit={verify}
                initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.35 }} className="mt-8" data-testid="otp-step">
                <span className="label-xs">Step 2 of 2</span>
                <h1 className="mt-3 font-display text-3xl tracking-tight">Enter your code</h1>
                <p className="mt-2 text-sm text-muted-foreground">
                  Sent to <span className="text-foreground">{email}</span>. Valid for 10 minutes.
                </p>

                {devCode && (
                  <div className="mt-5 rounded-lg border border-primary/30 bg-primary/10 p-4" data-testid="dev-otp-code">
                    <span className="label-xs !text-primary">Email delivery unavailable — dev code</span>
                    <div className="mt-1 font-display text-2xl tracking-[0.35em] text-primary">{devCode}</div>
                  </div>
                )}

                <Input value={code} inputMode="numeric" maxLength={6}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="000000" data-testid="otp-input"
                  className="mt-6 h-14 text-center font-display text-2xl tracking-[0.5em] bg-secondary border-border focus-visible:ring-primary" />

                <Button type="submit" disabled={busy} data-testid="verify-otp-btn"
                  className="mt-5 w-full h-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/85">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <><ShieldCheck className="mr-2 h-4 w-4" /> Verify & continue</>}
                </Button>

                <div className="mt-5 flex items-center justify-between">
                  <button type="button" onClick={() => { setStep("email"); setCode(""); setDevCode(""); }}
                    data-testid="otp-back-btn"
                    className="inline-flex items-center text-xs text-muted-foreground hover:text-foreground transition-colors duration-200">
                    <ArrowLeft className="mr-1 h-3 w-3" /> Change email
                  </button>
                  <button type="button" disabled={seconds > 0} onClick={sendOtp} data-testid="resend-otp-btn"
                    className="inline-flex items-center text-xs text-primary hover:text-primary/80 disabled:text-muted-foreground transition-colors duration-200">
                    {seconds > 0 ? `Resend in ${seconds}s` : "Resend code"} <ArrowRight className="ml-1 h-3 w-3" />
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
