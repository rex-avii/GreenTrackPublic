import { Link, useNavigate, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { LogOut, LayoutDashboard, ShieldCheck } from "lucide-react";
import { LOGO } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "./ui/button";

export const Navbar = () => {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();

  return (
    <motion.header
      initial={{ y: -60, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.6, ease: "easeOut" }}
      className="fixed top-0 inset-x-0 z-50 glass"
      data-testid="navbar"
    >
      <div className="mx-auto max-w-7xl px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-3 group" data-testid="nav-logo">
          <img
            src={LOGO}
            alt="GreenTrack.ai"
            className="h-9 w-9 rounded-full bg-white object-cover ring-1 ring-primary/40 transition-transform duration-300 group-hover:scale-110"
          />
          <span className="font-display text-lg tracking-tight text-foreground">
            greentrack<span className="text-primary">.ai</span>
          </span>
        </Link>

        <nav className="flex items-center gap-2">
          {!user && (
            <>
              <a
                href="/#how"
                className="hidden sm:inline-block px-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors duration-200"
                data-testid="nav-how"
              >
                How it works
              </a>
              <a
                href="/#impact"
                className="hidden sm:inline-block px-3 py-2 text-sm text-muted-foreground hover:text-foreground transition-colors duration-200"
                data-testid="nav-impact"
              >
                Impact
              </a>
              <Button
                onClick={() => nav("/auth")}
                className="rounded-full bg-primary text-primary-foreground hover:bg-primary/85"
                data-testid="nav-login-btn"
              >
                Sign in
              </Button>
            </>
          )}
          {user && (
            <>
              {pathname !== "/dashboard" && (
                <Button
                  variant="ghost"
                  onClick={() => nav("/dashboard")}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5"
                  data-testid="nav-dashboard-btn"
                >
                  <LayoutDashboard className="h-4 w-4 mr-2" /> Dashboard
                </Button>
              )}
              {user.role === "admin" && pathname !== "/admin" && (
                <Button
                  variant="ghost"
                  onClick={() => nav("/admin")}
                  className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5"
                  data-testid="nav-admin-btn"
                >
                  <ShieldCheck className="h-4 w-4 mr-2" /> Admin
                </Button>
              )}
              <span className="hidden md:block text-xs text-muted-foreground pl-2" data-testid="nav-user-email">
                {user.email}
              </span>
              <Button
                variant="ghost"
                onClick={() => {
                  logout();
                  // Full-page navigation: react-router defers programmatic navigations via
                  // startTransition, so the still-mounted Guard would win the race and land on /auth.
                  window.location.assign("/");
                }}
                className="rounded-full text-muted-foreground hover:text-foreground hover:bg-white/5"
                data-testid="nav-logout-btn"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            </>
          )}
        </nav>
      </div>
    </motion.header>
  );
};
