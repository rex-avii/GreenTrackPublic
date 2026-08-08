import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Navbar } from "./components/Navbar";
import Landing from "./pages/Landing";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Calculator from "./pages/Calculator";
import Admin from "./pages/Admin";
import AdminUserDetail from "./pages/AdminUserDetail";

const Spinner = () => (
  <div className="min-h-screen flex items-center justify-center" data-testid="auth-loading">
    <div className="h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin" />
  </div>
);

const Guard = ({ children, adminOnly }) => {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/auth" replace />;
  if (adminOnly && user.role !== "admin") return <Navigate to="/dashboard" replace />;
  return children;
};

// Unknown URLs land on the right home for who you are, not always the marketing page.
const CatchAll = () => {
  const { user, loading } = useAuth();
  if (loading) return <Spinner />;
  if (!user) return <Navigate to="/" replace />;
  return <Navigate to={user.role === "admin" ? "/admin" : "/dashboard"} replace />;
};

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Navbar />
          <Toaster theme="dark" position="top-right" richColors />
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/auth" element={<Auth />} />
            <Route
              path="/dashboard"
              element={
                <Guard>
                  <Dashboard />
                </Guard>
              }
            />
            <Route
              path="/calculator"
              element={
                <Guard>
                  <Calculator />
                </Guard>
              }
            />
            <Route
              path="/admin"
              element={
                <Guard adminOnly>
                  <Admin />
                </Guard>
              }
            />
            <Route
              path="/admin/users/:userId"
              element={
                <Guard adminOnly>
                  <AdminUserDetail />
                </Guard>
              }
            />
            <Route path="*" element={<CatchAll />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
