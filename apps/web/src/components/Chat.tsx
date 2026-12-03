import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import "./Chat.css";

const API_BASE = import.meta.env.VITE_BETTER_AUTH_URL;

type Message = {
  id: string;
  role: "user" | "agent";
  text: string;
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
  const listRef = useRef<HTMLDivElement>(null);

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

  const onSend = async (event: FormEvent) => {
    event.preventDefault();
    const text = prompt.trim();
    if (!text || isSending) return;

    setPrompt("");
    appendMessage("user", text);
    setIsSending(true);

    try {
      const res = await fetch(`${API_BASE}/api/chat/spawn-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ prompt: text }),
      });

      if (!res.ok) {
        throw new Error(`Request failed with status ${res.status}`);
      }

      const data = (await res.json()) as { chatId: string };
      appendMessage("agent", `Task queued — chat ${data.chatId}`);
    } catch (err) {
      appendMessage(
        "agent",
        err instanceof Error ? err.message : "Something went wrong",
      );
    } finally {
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

          {isSending && (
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
            disabled={isSending || prompt.trim().length === 0}
          >
            {isSending ? "Sending…" : "Send"}
          </button>
        </form>
      </main>
    </div>
  );
};

export default Chat;
