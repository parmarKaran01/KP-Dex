import "./App.css";
import { Link } from "react-router-dom";

function App() {
  const onClickHandler = async() => {
    console.log("123")
  //  window.location.href = KP_DEX_APP_URL
  const res = await fetch("http://localhost:8080/api/user", {
    method: "GET",
    credentials: 'include'
  })
  const json = res.json();
  console.log("json", json)
  };
  return (
    <div className="hero-page">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark">❯_</span>
          cloud<span className="brand-dot">.</span>agent
        </span>
        <Link className="btn btn-ghost" to="/signup">
          Get started
        </Link>
      </header>

      <main className="hero">
        <span className="badge">Agent online · v1.0</span>
        <h1>
          Ship code with your <span className="grad">cloud agent</span>
        </h1>
        <p className="lede">
          Point it at a repo, describe the change, and let the agent plan,
          edit and verify — from your browser to the cloud.
        </p>

        <div className="hero-actions">
          <button className="btn btn-primary" onClick={onClickHandler}>
            Get User Details
          </button>
          <Link className="btn btn-ghost" to="/login">
            Sign in
          </Link>
        </div>

        <div className="terminal">
          <div className="terminal-bar">
            <span className="dot red" />
            <span className="dot yellow" />
            <span className="dot green" />
            <span className="terminal-title">cloud-agent — zsh</span>
          </div>
          <div className="terminal-body mono">
            <p>
              <span className="t-prompt">❯</span>agent run "fix the failing tests"
            </p>
            <p className="t-dim">→ scanning 142 files…</p>
            <p className="t-dim">→ editing src/auth/session.ts</p>
            <p className="t-ok">✓ 12 tests passing · 0 failing</p>
            <p>
              <span className="t-prompt">❯</span>
              <span className="caret" />
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
