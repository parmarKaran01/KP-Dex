import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import "./Chat.css";

const API_BASE = import.meta.env.VITE_BETTER_AUTH_URL;

type Message = {
  id: string;
  role: "user" | "agent";
  text: string;
};

type Repo = {
  id: number;
  name: string;
  fullName: string;
  private: boolean;
  defaultBranch: string;
};

const SUGGESTIONS = [
  "Fix the failing tests",
  "Add dark mode to settings",
  "Write unit tests for the auth flow",
];

const Chat = () => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [prompt, setPrompt] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [reposStatus, setReposStatus] = useState<
    "loading" | "ready" | "empty" | "error"
  >("loading");
  const listRef = useRef<HTMLDivElement>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${API_BASE}/api/github/repos`, {
          credentials: "include",
        });
        if (!res.ok) {
          throw new Error(
            res.status === 404
              ? "GitHub app not installed"
              : `Failed to load repos (${res.status})`,
          );
        }
        const data = (await res.json()) as Repo[];
        if (cancelled) return;
        setRepos(data);
        setSelectedRepo(data[0]?.fullName ?? "");
        setReposStatus(data.length > 0 ? "ready" : "empty");
      } catch (err) {
        if (cancelled) return;
        setReposStatus("error");
        console.error("Failed to load repos", err);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const appendMessage = (role: Message["role"], text: string) => {
    setMessages((old) => [
      ...old,
      { id: crypto.randomUUID(), role, text },
    ]);
  };

  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages]);

  useEffect(() => {
    return () => {
      esRef.current?.close();
      esRef.current = null;
    };
  }, []);

  const streamRun = (runId: string) => {
    const agentId = crypto.randomUUID();
    setMessages((old) => [...old, { id: agentId, role: "agent", text: "" }]);

    const es = new EventSource(`${API_BASE}/api/runs/${runId}/stream`, {
      withCredentials: true,
    });
    esRef.current = es;
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      es.close();
      esRef.current = null;
      setIsSending(false);
    };

    es.addEventListener("token", (e) => {
      const payload = JSON.parse((e as MessageEvent).data) as {
        text?: string | { content?: string };
      };
      const chunk =
        typeof payload.text === "string"
          ? payload.text
          : payload.text?.content ?? "";
      if (!chunk) return;
      setMessages((old) =>
        old.map((m) =>
          m.id === agentId ? { ...m, text: m.text + chunk } : m,
        ),
      );
    });

    es.addEventListener("tool_call", (e) => {
      const payload = JSON.parse((e as MessageEvent).data) as {
        name?: string;
        args?: string;
      };
      const label = `⚙ ${payload.name ?? "tool"}${
        payload.args ? ` ${payload.args}` : ""
      }`;
      setMessages((old) => [
        ...old,
        { id: crypto.randomUUID(), role: "agent", text: label },
      ]);
    });

    es.addEventListener("result", (e) => {
      const payload = JSON.parse((e as MessageEvent).data) as {
        text?: string;
      };
      const text = payload.text;
      if (!text) return;
      setMessages((old) => [
        ...old,
        { id: crypto.randomUUID(), role: "agent", text },
      ]);
    });

    es.addEventListener("done", (e) => {
      let payload: { error?: string } = {};
      try {
        payload = JSON.parse((e as MessageEvent).data) as typeof payload;
      } catch {
        // done with an empty body is the success path
      }
      if (payload.error) {
        setMessages((old) =>
          old.map((m) =>
            m.id === agentId
              ? {
                  ...m,
                  text: (m.text ? `${m.text}\n\n` : "") + `⚠ ${payload.error}`,
                }
              : m,
          ),
        );
      }
      finish();
    });

    es.onerror = () => {
      // readyState is CLOSED only on a fatal error (e.g. non-2xx response);
      // transient drops stay CONNECTING and the browser retries on its own.
      if (es.readyState === EventSource.CLOSED) {
        setMessages((old) =>
          old.map((m) =>
            m.id === agentId && !m.text
              ? { ...m, text: "⚠ Lost connection to the run stream" }
              : m,
          ),
        );
        finish();
      }
    };
  };

  const onSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || isSending || !selectedRepo) return;

    // the backend/worker only need the bare repo name, not "owner/repo"
    const repoName = selectedRepo.split("/").pop() ?? selectedRepo;

    setPrompt("");
    appendMessage("user", text);
    setIsSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/spawn-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ prompt: text, repoName }),
      });

      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }

      const data = (await res.json()) as { chatId: string; runId: string };
      streamRun(data.runId);
    } catch (err) {
      appendMessage(
        "agent",
        err instanceof Error ? err.message : "Something went wrong",
      );
      setIsSending(false);
    }
  };

  return (
    <div className="chat-page">
      <header className="topbar">
        <span className="brand">
          <span className="brand-mark">❯_</span>
          cloud<span className="brand-dot">.</span>agent
        </span>
        <Link className="btn btn-ghost" to="/dashboard">
          Dashboard
        </Link>
      </header>

      <main className="chat-main">
        <div className="chat-list" ref={listRef}>
          {messages.length === 0 && (
            <div className="chat-empty">
              <span className="brand-mark chat-empty-mark">❯_</span>
              <h2>What should the agent do?</h2>
              <p className="muted">
                Describe a task and it will be queued to run in the cloud.
              </p>
              <div className="chips">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="chip"
                    disabled={isSending}
                    onClick={() => setPrompt(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => (
            <div
              key={message.id}
              className={`msg msg-${message.role}`}
            >
              {message.role === "agent" && (
                <span className="msg-meta mono">agent</span>
              )}
              <span>{message.text}</span>
            </div>
          ))}

          {isSending && messages[messages.length - 1]?.role === "user" && (
            <div className="msg msg-agent">
              <span className="msg-meta mono">agent</span>
              <span className="msg-typing">
                <span className="dot" />
                <span className="dot" />
                <span className="dot" />
              </span>
            </div>
          )}
        </div>

        <form className="composer" onSubmit={onSend}>
          <select
            className="input repo-select"
            value={selectedRepo}
            disabled={
              isSending || reposStatus === "loading" || repos.length === 0
            }
            title={
              reposStatus === "error"
                ? "Could not load repositories"
                : "Repository to work on"
            }
            onChange={(e) => setSelectedRepo(e.target.value)}
          >
            {reposStatus === "loading" && (
              <option value="">Loading repos…</option>
            )}
            {reposStatus === "error" && (
              <option value="">No repositories</option>
            )}
            {reposStatus === "empty" && (
              <option value="">No repositories</option>
            )}
            {repos.map((repo) => (
              <option key={repo.id} value={repo.fullName}>
                {repo.fullName}
                {repo.private ? " (private)" : ""}
              </option>
            ))}
          </select>
          <input
            className="input composer-input"
            type="text"
            value={prompt}
            placeholder="Ask the agent to…"
            disabled={isSending}
            onChange={(e) => setPrompt(e.target.value)}
          />
          <button
            className="btn btn-primary"
            type="submit"
            disabled={isSending || prompt.trim().length === 0 || !selectedRepo}
          >
            {isSending ? "Sending…" : "Send"}
          </button>
        </form>
      </main>
    </div>
  );
};

export default Chat;
