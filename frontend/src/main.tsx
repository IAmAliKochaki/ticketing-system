import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

function App() {
  const [status, setStatus] = useState("در حال بررسی ارتباط با سرور…");

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/health/", { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Health check failed");
        const result: unknown = await response.json();
        if (!result || typeof result !== "object" || !("status" in result) || result.status !== "ok") {
          throw new Error("Unexpected health response");
        }
        setStatus("ارتباط با سرور برقرار است.");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("ارتباط با سرور برقرار نشد.");
      });

    return () => controller.abort();
  }, []);

  return (
    <main>
      <h1>راهیار</h1>
      <p>سامانهٔ ثبت و پیگیری درخواست‌های دانشگاه</p>
      <p role="status">{status}</p>
    </main>
  );
}

const root = document.getElementById("root");
if (!root) throw new Error("Application root is missing");
createRoot(root).render(<App />);
