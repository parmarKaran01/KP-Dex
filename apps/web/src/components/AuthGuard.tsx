import { Navigate, Outlet, useLocation } from "react-router-dom";
import { authClient } from "../libs/auth-client";

export default function AuthGuard() {
  const { data: session, isPending } = authClient.useSession();
  const location = useLocation();

  // Wait until Better Auth checks the session
  if (isPending) {
    return (
      <div className="center-screen">
        <div className="spinner" />
        <p className="muted">Checking session…</p>
      </div>
    );
  }

  // Redirect unauthenticated users
  if (!session) {
    return (
      <Navigate
        to="/signup"
        replace
        state={{ from: location }}
      />
    );
  }

  // Authenticated: render the nested route
  return <Outlet />;
}