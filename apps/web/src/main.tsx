import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import Dashboard from "./components/Dashboard.tsx";
import SignUp from "./components/Signup.tsx";
import AuthGuard from "./components/AuthGuard.tsx";
import Login from "./components/Login.tsx";
import GithubConnection from "./components/GithubConnection.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route index path="/" element={<App />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/login" element={<Login />} />
        <Route element={<AuthGuard />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/authorize-github" element={<GithubConnection />} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
