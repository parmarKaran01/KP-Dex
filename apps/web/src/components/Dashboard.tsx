import { Link } from "react-router-dom";
import { authClient } from "../libs/auth-client";

const Dashboard =() => {
  const { data: session, isPending } =
    authClient.useSession();

  if (isPending) {
    return (
      <div className="center-screen">
        <div className="spinner" />
        <p className="muted">Restoring session…</p>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="center-screen">
        <p className="muted">Please sign in</p>
      </div>
    );
  }

  const initial = session.user.name?.charAt(0)?.toUpperCase() ?? "A";

  return (
    <div className="hero-page">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark">❯_</span>
          cloud<span className="brand-dot">.</span>agent
        </span>
        <span className="user-chip">
          <span className="avatar">{initial}</span>
          <span>{session.user.name}</span>
        </span>
      </header>

      <main className="content">
        <div className="panel">
          <div className="panel-head">
            <span className="avatar avatar-lg">{initial}</span>
            <div>
              <h1>Welcome back, {session.user.name}</h1>
              <p className="muted">{session.user.email}</p>
            </div>
          </div>

          <div className="divider" />

          <p className="section-title">Workspace</p>
          <div className="stat-grid">
            <div className="stat">
              <span className="stat-label">Status</span>
              <span className="stat-value">
                <span className="status-dot" />
                Authenticated
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Session</span>
              <span className="stat-value mono">active</span>
            </div>
          </div>

          <div className="panel-actions">
            <Link className="btn btn-primary" to="/chat">
              New chat
            </Link>
            <Link className="btn btn-ghost" to="/authorize-github">
              Connect GitHub
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default Dashboard
