import { useEffect, useState, type FormEvent } from "react";
import { Workspace } from "./workspace";
import { csrfToken } from "./api";

type Category = { id: number; name: string };
type Ticket = {
  public_id: string;
  title: string;
  status: keyof typeof labels;
  category: Category;
  created_at: string;
  updated_at: string;
};
type Detail = Ticket & { description: string };
type TicketPage = { items: Ticket[]; page: number; total: number; page_size: number };
type View =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "form"; categories: Category[] }
  | { kind: "detail"; ticket: Detail }
  | { kind: "list"; data: TicketPage };

const labels = {
  OPEN: "ثبت‌شده",
  IN_PROGRESS: "در حال بررسی",
  WAITING_FOR_STUDENT: "نیازمند پاسخ دانشجو",
  RESOLVED: "حل‌شده",
  CLOSED: "بسته‌شده",
};
const dateFormat = new Intl.DateTimeFormat("fa-IR", { dateStyle: "long", timeStyle: "short" });

function dateLabel(value: string) {
  return dateFormat.format(new Date(value));
}

function useHash() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setHash(window.location.hash);
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  return hash;
}

export function StudentTickets() {
  const route = useHash();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ route: string; attempt: number; view: View }>();
  const [created, setCreated] = useState<string>();
  const view: View = result?.route === route && result.attempt === attempt ? result.view : { kind: "loading" };

  useEffect(() => {
    const controller = new AbortController();
    async function read<T>(path: string): Promise<T> {
      const response = await fetch(`/api/v1/${path}`, { signal: controller.signal });
      if (response.status === 404) throw new Error("تیکت در دسترس نیست.");
      if (response.status === 401) throw new Error("نشست شما پایان یافته است. دوباره وارد شوید.");
      if (!response.ok) throw new Error("دریافت اطلاعات انجام نشد.");
      return response.json() as Promise<T>;
    }
    async function load() {
      const id = /^#tickets\/([\da-f-]{36})$/i.exec(route)?.[1];
      const page = /^#tickets\?page=([1-9]\d{0,7})$/.exec(route)?.[1] ?? "1";
      try {
        let next: View;
        if (route === "#new-ticket") next = { kind: "form", categories: await read<Category[]>("categories/") };
        else if (id) next = { kind: "detail", ticket: await read<Detail>(`tickets/${id}/`) };
        else next = { kind: "list", data: await read<TicketPage>(`tickets/?page=${page}`) };
        if (!controller.signal.aborted) setResult({ route, attempt, view: next });
      } catch (reason) {
        if (!controller.signal.aborted) setResult({ route, attempt, view: {
          kind: "error", message: reason instanceof Error ? reason.message : "دریافت اطلاعات انجام نشد.",
        } });
      }
    }
    void load();
    return () => controller.abort();
  }, [route, attempt]);

  if (route.startsWith("#work/")) return <Workspace account={{ username: "", role: "STUDENT" }} />;

  return (
    <section className="tickets">
      <nav aria-label="تیکت‌ها">
        <a href="#tickets">تیکت‌های من</a>
        <a href="#new-ticket">ثبت تیکت</a>
      </nav>
      {view.kind === "loading" && <p role="status">در حال دریافت اطلاعات…</p>}
      {view.kind === "error" && (
        <><p role="alert" className="error">{view.message}</p><button onClick={() => setAttempt(attempt + 1)}>تلاش دوباره</button></>
      )}
      {view.kind === "form" && <TicketForm categories={view.categories} onCreated={(id) => {
        setCreated(id);
        window.location.hash = `tickets/${id}`;
      }} />}
      {view.kind === "list" && (
        <>
          <h2>تیکت‌های من</h2>
          {view.data.items.length === 0 && <p>{view.data.total ? "این صفحه تیکتی ندارد." : "هنوز تیکتی ثبت نکرده‌اید."}</p>}
          <ul className="ticket-list">
            {view.data.items.map((ticket) => <li key={ticket.public_id}>
              <a href={`#tickets/${ticket.public_id}`}>{ticket.title}</a>
              <small>{ticket.category.name} · {labels[ticket.status]} · {dateLabel(ticket.updated_at)}</small>
            </li>)}
          </ul>
          {view.data.page > 1 && <a href={`#tickets?page=${view.data.page - 1}`}>صفحهٔ قبل</a>}
          {view.data.page * view.data.page_size < view.data.total && <a href={`#tickets?page=${view.data.page + 1}`}>صفحهٔ بعد</a>}
        </>
      )}
      {view.kind === "detail" && (
        <>
          {created === view.ticket.public_id && <p role="status">تیکت ثبت شد.</p>}
          <h2>{view.ticket.title}</h2>
          <dl>
            <dt>شمارهٔ پیگیری</dt><dd><bdi>{view.ticket.public_id}</bdi></dd>
            <dt>دسته</dt><dd>{view.ticket.category.name}</dd>
            <dt>وضعیت</dt><dd>{labels[view.ticket.status]}</dd>
            <dt>زمان ثبت</dt><dd>{dateLabel(view.ticket.created_at)}</dd>
          </dl>
          <p className="description">{view.ticket.description}</p>
          <a href={`#work/${view.ticket.public_id}`}>گفتگو و تاریخچه</a>
        </>
      )}
    </section>
  );
}

function TicketForm({ categories, onCreated }: { categories: Category[]; onCreated: (id: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>({});

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    setFields({});
    try {
      const file = values.get("attachment");
      let attachment;
      if (file instanceof File && file.size > 0) {
        if (file.size > 2097152 || !["application/pdf", "image/png", "image/jpeg"].includes(file.type)) {
          throw new Error("پیوست باید PDF، PNG یا JPEG و حداکثر ۲ مگابایت باشد.");
        }
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(new Error("خواندن پیوست انجام نشد."));
          reader.readAsDataURL(file);
        });
        attachment = { name: file.name, type: file.type, data };
      }
      const response = await fetch("/api/v1/tickets/", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-CSRF-Token": await csrfToken() },
        body: JSON.stringify({
          category_id: Number(values.get("category")),
          title: values.get("title"),
          description: values.get("description"),
          priority: values.get("priority") || "NORMAL", attachment,
        }),
      });
      if (!response.ok) {
        const problem = await response.json() as { detail?: string; fields?: Record<string, string[]> };
        setFields(problem.fields ?? {});
        throw new Error(problem.detail ?? "ثبت تیکت انجام نشد.");
      }
      const ticket = await response.json() as Detail;
      onCreated(ticket.public_id);
    } catch (reason) {
      setError(reason instanceof TypeError ? "نتیجهٔ ثبت مشخص نیست. ابتدا فهرست تیکت‌ها را بررسی کنید."
        : reason instanceof Error ? reason.message : "ثبت تیکت انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h2>ثبت تیکت جدید</h2>
      {categories.length === 0 && <p>در حال حاضر دستهٔ فعالی برای ثبت تیکت وجود ندارد.</p>}
      <form onSubmit={(event) => void submit(event)}>
        <label htmlFor="ticket-category">دستهٔ درخواست</label>
        <select id="ticket-category" name="category" defaultValue="" required aria-invalid={Boolean(fields.category_id)} aria-describedby={fields.category_id ? "category-error" : undefined}>
          <option value="" disabled>انتخاب کنید</option>
          {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
        </select>
        {fields.category_id && <span id="category-error" className="error">{fields.category_id.join(" ")}</span>}
        <label htmlFor="ticket-title">عنوان</label>
        <input id="ticket-title" name="title" maxLength={150} required aria-invalid={Boolean(fields.title)} aria-describedby={fields.title ? "title-error" : undefined} />
        {fields.title && <span id="title-error" className="error">{fields.title.join(" ")}</span>}
        <label htmlFor="ticket-description">شرح درخواست</label>
        <textarea id="ticket-description" name="description" rows={5} maxLength={5000} required aria-invalid={Boolean(fields.description)} aria-describedby={fields.description ? "description-error" : undefined} />
        {fields.description && <span id="description-error" className="error">{fields.description.join(" ")}</span>}
        <label htmlFor="priority">اولویت</label>
        <select id="priority" name="priority" defaultValue="NORMAL">
          <option value="LOW">کم</option><option value="NORMAL">عادی</option><option value="HIGH">زیاد</option>
        </select>
        <label htmlFor="attachment">پیوست اختیاری</label>
        <input id="attachment" name="attachment" type="file" accept=".pdf,.png,.jpg,.jpeg" />
        {error && <p role="alert" className="error">{error}</p>}
        <button disabled={busy || categories.length === 0}>{busy ? "در حال ثبت…" : "ثبت تیکت"}</button>
      </form>
    </>
  );
}
