import { RoleProvider } from "@/components/dashboard/DashboardContext";
import { MainDashboard } from "@/components/dashboard/MainDashboard";
import LoginPage from "@/pages/LoginPage";
import { AuthProvider, useAuth } from "@/contexts/AuthContext";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";

// ─── Loading spinner shown while token is being validated ─────────────────────
function AppLoader() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
      }}
    >
      {/* Swap this for your own spinner/skeleton component */}
      <span>Loading...</span>
    </div>
  );
}

// ─── Redirects to /login if not authenticated ─────────────────────────────────
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  // Still validating the stored token — don't redirect yet
  if (isLoading) return <AppLoader />;

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

// ─── Redirects already-authenticated users away from /login ──────────────────
function PublicRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <AppLoader />;

  // Already logged in — send them home
  if (isAuthenticated) return <Navigate to="/" replace />;

  return <>{children}</>;
}

// ─── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <RoleProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicRoute>
                  <LoginPage />
                </PublicRoute>
              }
            />
            <Route
              path="/*"
              element={
                <ProtectedRoute>
                  <MainDashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </RoleProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}