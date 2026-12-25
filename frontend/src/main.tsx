import { useEffect, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { csrfToken } from "./api";
import { Workspace } from "./workspace";
import { StudentTickets } from "./student-tickets";
import "./style.css";

type Account = { id: number; username: string; role: string };

function App() {
  const [account, setAccount] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function checkSession() {
      try {
        const response = await fetch("/api/v1/auth/me/", { signal: controller.signal });
        if (response.ok) setAccount(await response.json() as Account);
        else if (response.status !== 401) throw new Error("Request failed");
      } catch {
        if (!controller.signal.aborted) setError("ارتباط با سرور برقرار نشد.");
      } finally {
        if (!controller.signal.aborted) setChecking(false);
      }
    }
    void checkSession();
    return () => controller.abort();
  }, []);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/v1/auth/login/", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": await csrfToken() },
        body: JSON.stringify({ username: values.get("username"), password: values.get("password") }),
      });
      if (response.status === 401) throw new Error("شناسه یا رمز عبور درست نیست.");
      if (!response.ok) throw new Error("ورود انجام نشد. دوباره تلاش کنید.");
      setAccount(await response.json() as Account);
      form.reset();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "ورود انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/auth/logout/", {
        method: "POST",
        headers: { "X-CSRF-Token": await csrfToken() },
      });
      if (!response.ok && response.status !== 401) throw new Error("خروج انجام نشد. دوباره تلاش کنید.");
      setAccount(null);
      window.history.replaceState(null, "", window.location.pathname + window.location.search);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "خروج انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <h1>راهیار</h1>
      {error && <p className="error" role="alert">{error}</p>}
      {checking ? <p role="status">در حال بررسی نشست…</p> : account ? (
        <>
          <p>با حساب <bdi>{account.username}</bdi> وارد شده‌اید.</p>
          <button type="button" disabled={busy} onClick={() => void logout()}>{busy ? "در حال خروج…" : "خروج"}</button>
          {account.role === "STUDENT" && <StudentTickets key={account.username} />}
          {account.role !== "STUDENT" && <Workspace key={account.username} account={account} />}
        </>
      ) : (
        <form onSubmit={(event) => void login(event)}>
          <p>برای ادامه با حساب راهیار وارد شوید.</p>
          <label htmlFor="username">شناسهٔ کاربری</label>
          <input id="username" name="username" dir="ltr" autoComplete="username" maxLength={150} required />
          <label htmlFor="password">رمز عبور</label>
          <input id="password" name="password" type="password" dir="ltr" autoComplete="current-password" maxLength={256} required />
          <button type="submit" disabled={busy}>{busy ? "در حال ورود…" : "ورود"}</button>
        </form>
      )}
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing");
createRoot(root).render(<App />);
