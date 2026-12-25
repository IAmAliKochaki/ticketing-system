import { useEffect, useState, type FormEvent } from "react";
import { csrfToken } from "./api";

type Account = { username: string; role: string; id?: number };
type Ticket = {
  publicId: string; title: string; description: string; status: string;
  attachmentName: string | null; priority: string; assigneeId: number | null; department: { id: number; name: string };
  category: { name: string }; messages: { id: number; body: string; author: { role: string } }[];
  events: { id: number; kind: string; newStatus: string | null }[];
};
type ListItem = Pick<Ticket, "publicId" | "title" | "status" | "category" | "priority" | "department">;
type Department = { id: number; name: string; isActive: boolean };
type Category = Department & { departmentId: number };
type User = { id: number; username: string; role: string; departmentId: number | null; isActive: boolean };
type Catalog = { departments: Department[]; categories: Category[]; accounts: User[] };
const labels: Record<string, string> = {
  OPEN: "ثبت شده", IN_PROGRESS: "در حال بررسی", WAITING_FOR_STUDENT: "نیازمند پاسخ",
  RESOLVED: "حل شده", CLOSED: "بسته شده",
};
const actions: Record<string, string> = {
  claim: "پذیرش", wait: "درخواست اطلاعات", resolve: "اعلام حل", close: "بستن",
  reopen: "بازگشایی", assign: "ارجاع", message: "پیام", created: "ثبت",
};

async function read<T>(path: string): Promise<T> {
  const response = await fetch("/api/v1/workflow/" + path);
  if (!response.ok) throw new Error("دریافت اطلاعات ممکن نشد.");
  return response.json() as Promise<T>;
}
async function write(path: string, data: unknown) {
  const response = await fetch("/api/v1/workflow/" + path, {
    method: "POST", headers: { "Content-Type": "application/json", "X-CSRF-Token": await csrfToken() },
    body: JSON.stringify(data),
  });
  const result = await response.json() as { detail?: string };
  if (!response.ok) throw new Error(result.detail ?? "عملیات انجام نشد.");
}

export function Workspace({ account }: { account: Account }) {
  const [route, setRoute] = useState(window.location.hash);
  const [revision, refresh] = useState(0);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<ListItem[]>([]);
  const [ticket, setTicket] = useState<Ticket>();
  const [catalog, setCatalog] = useState<Catalog>();
  const [filter, setFilter] = useState("");
  const [priority, setPriority] = useState("");
  const [query, setQuery] = useState("");
  const [success, setSuccess] = useState("");
  const [kind, setKind] = useState("department");
  const [editId, setEditId] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const id = /^#work\/([\da-f-]{36})$/i.exec(route)?.[1];
  const admin = account.role === "ADMIN";
  useEffect(() => {
    const update = () => { setRoute(window.location.hash); setError(""); };
    window.addEventListener("hashchange", update);
    return () => window.removeEventListener("hashchange", update);
  }, []);
  useEffect(() => {
    let current = true;
    setLoading(true); setTicket(undefined); setCatalog(undefined); setError("");
    async function load() {
      try {
        if (id) {
          const result = await read<Ticket>(`tickets/${id}/`);
          if (current) setTicket(result);
          if (admin) { const data = await read<Catalog>("admin/catalog/"); if (current) setCatalog(data); }
        } else if (admin && route === "#admin") {
          const result = await read<Catalog>("admin/catalog/");
          if (current) setCatalog(result);
        } else {
          const params = new URLSearchParams({ page: String(page) });
          if (filter) params.set("status", filter);
          if (priority) params.set("priority", priority);
          if (query.trim()) params.set("q", query.trim());
          const result = await read<{ items: ListItem[]; total: number }>(`tickets/?${params}`);
          if (current) { setList(result.items); setTotal(result.total); }
        }
      } catch (reason) { if (current) setError(reason instanceof Error ? reason.message : "خطا"); }
      finally { if (current) setLoading(false); }
    }
    void load();
    return () => { current = false; };
  }, [route, id, revision, filter, priority, query, page, admin]);

  async function submit(path: string, data: unknown) {
    if (busy) return;
    setBusy(true); setError(""); setSuccess("");
    try { await write(path, data); setSuccess("عملیات با موفقیت انجام شد."); refresh(v => v + 1); return true; }
    catch (reason) { setError(reason instanceof Error ? reason.message : "خطا"); return false; }
    finally { setBusy(false); }
  }
  function message(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const body = new FormData(form).get("body");
    if (typeof body === "string" && id) {
      void submit(`tickets/${id}/actions/`, { action: "message", body }).then(success => {
        if (success) form.reset();
      });
    }
  }
  function saveCatalog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const kind = String(form.get("kind"));
    const data: Record<string, unknown> = { kind, active: form.get("active") === "on" };
    if (form.get("id")) data.id = Number(form.get("id"));
    if (kind === "account") {
      data.username = form.get("name"); data.role = form.get("role");
      data.department_id = form.get("department") ? Number(form.get("department")) : null;
      if (form.get("password")) data.password = form.get("password");
    } else {
      data.name = form.get("name");
      if (kind === "category") data.department_id = Number(form.get("department"));
    }
    void submit("admin/catalog/", data);
  }
  function action(value: string) {
    if (id) void submit(`tickets/${id}/actions/`, { action: value });
  }
  return <section className="tickets">
    <nav>{account.role !== "STUDENT" && <a href="#work">صف تیکت ها</a>}{admin && <a href="#admin">مدیریت سامانه</a>}
      {account.role === "STUDENT" && <a href="#tickets">تیکت های من</a>}</nav>
    {success && <p role="status" className="success">{success}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {loading && <p role="status">در حال دریافت اطلاعات…</p>}
    {!loading && ticket && <article>
      <h2>{ticket.title}</h2><p>{labels[ticket.status]} · {ticket.department.name}</p>
      <p dir="ltr">{ticket.publicId}</p><p>{ticket.description}</p>
      <p>اولویت {({ LOW: "کم", NORMAL: "عادی", HIGH: "زیاد" } as Record<string,string>)[ticket.priority]}</p>
      {ticket.attachmentName && <a href={`/api/v1/workflow/tickets/${ticket.publicId}/attachment/`}>دریافت پیوست {ticket.attachmentName}</a>}
      {account.role === "SUPPORT_AGENT" && ticket.status === "OPEN" &&
        <button disabled={busy} onClick={() => action("claim")}>پذیرش</button>}
      {account.role === "SUPPORT_AGENT" && ticket.assigneeId === account.id && ticket.status === "IN_PROGRESS" && <>
        <button disabled={busy} onClick={() => action("wait")}>درخواست اطلاعات</button>
        <button disabled={busy} onClick={() => action("resolve")}>اعلام حل</button></>}
      {account.role === "STUDENT" && ticket.status === "RESOLVED" && <>
        <button disabled={busy} onClick={() => action("close")}>بستن</button>
        <button disabled={busy} onClick={() => action("reopen")}>بازگشایی</button></>}
      {admin && ["OPEN","IN_PROGRESS","WAITING_FOR_STUDENT"].includes(ticket.status) &&
        <form onSubmit={event => {
          event.preventDefault();
          const department_id = Number(new FormData(event.currentTarget).get("department"));
          void submit(`tickets/${id}/actions/`, { action: "assign", department_id });
        }}><label>واحد مقصد<select name="department" required defaultValue=""><option value="">انتخاب واحد</option>{catalog?.departments.filter(d => d.isActive && d.id !== ticket.department.id).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          <button disabled={busy}>ارجاع</button></form>}
      <h3>گفتگو</h3>
      {ticket.messages.map(m => <p key={m.id}>{m.author.role} · {m.body}</p>)}
      {(account.role === "STUDENT" || (account.role === "SUPPORT_AGENT" && ticket.assigneeId === account.id)) && !["CLOSED","RESOLVED"].includes(ticket.status) &&
        <form onSubmit={message}><label>پیام<textarea name="body" required maxLength={5000} /></label>
          <button disabled={busy}>ارسال پیام</button></form>}
      <h3>تاریخچه</h3>
      {ticket.events.map(e => <p key={e.id}>{actions[e.kind] ?? e.kind} · {labels[e.newStatus ?? ""]}</p>)}
    </article>}
    {!loading && catalog && !id && <section>
      <h2>مدیریت سامانه</h2>
      <form onSubmit={saveCatalog}>
        <label>نوع رکورد<select name="kind" value={kind} onChange={e => { setKind(e.target.value); setEditId(""); }}><option value="department">واحد</option><option value="category">دسته</option><option value="account">حساب</option></select></label>
        <label>رکورد<select name="id" value={editId} onChange={e => setEditId(e.target.value)}><option value="">ایجاد جدید</option>{(kind === "department" ? catalog.departments : kind === "category" ? catalog.categories : catalog.accounts).map(d => <option key={d.id} value={d.id}>{"name" in d ? d.name : d.username}</option>)}</select></label>
        <label>نام یا شناسه کاربری<input key={kind+editId} name="name" required maxLength={150} defaultValue={kind === "account" ? catalog.accounts.find(d => String(d.id) === editId)?.username : (kind === "category" ? catalog.categories : catalog.departments).find(d => String(d.id) === editId)?.name} /></label>
        {kind !== "department" && <label>واحد<select aria-label="واحد" key={kind+editId} name="department" defaultValue={(kind === "account" ? catalog.accounts : catalog.categories).find(d => String(d.id) === editId)?.departmentId ?? ""}><option value="">بدون واحد</option>{catalog.departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>}
        {kind === "account" && <><label>نقش<select key={editId} name="role" defaultValue={catalog.accounts.find(d => String(d.id) === editId)?.role ?? "STUDENT"}><option value="STUDENT">دانشجو</option><option value="SUPPORT_AGENT">کارشناس</option><option value="ADMIN">مدیر</option></select></label>
        <label>رمز حساب جدید<input name="password" type="password" minLength={12} autoComplete="new-password" required={!editId} /></label></>}
        <label><input name="active" type="checkbox" key={kind+editId} defaultChecked={(kind === "account" ? catalog.accounts : kind === "category" ? catalog.categories : catalog.departments).find(d => String(d.id) === editId)?.isActive ?? true} /> فعال</label>
        <button disabled={busy}>ذخیره</button>
      </form>
      <h3>واحدها</h3>{catalog.departments.map(d => <p key={d.id}>{d.id} · {d.name} · {d.isActive ? "فعال" : "غیرفعال"}</p>)}
      <h3>دسته ها</h3>{catalog.categories.map(d => <p key={d.id}>{d.id} · {d.name}</p>)}
      <h3>حساب ها</h3>{catalog.accounts.map(d => <p key={d.id}>{d.id} · {d.username} · {d.role}</p>)}
    </section>}
    {!id && !(admin && route === "#admin") && <>
      <h2>صف تیکت ها</h2>
      <label>جستجو<input value={query} maxLength={150} onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
      <label>اولویت<select value={priority} onChange={e => { setPriority(e.target.value); setPage(1); }}><option value="">همه</option><option value="HIGH">زیاد</option><option value="NORMAL">عادی</option><option value="LOW">کم</option></select></label>
      <label>وضعیت<select value={filter} onChange={event => { setFilter(event.target.value); setPage(1); }}>
        <option value="">همه</option>{Object.entries(labels).map(([k,v]) => <option key={k} value={k}>{v}</option>)}
      </select></label>
      {!loading && list.length === 0 && <p>تیکتی وجود ندارد.</p>}
      <ul className="ticket-list">{!loading && list.map(t => <li key={t.publicId}>
        <a href={`#work/${t.publicId}`}>{t.title}</a><small>{labels[t.status]} · {t.category.name} · {t.department.name} · {({ HIGH:"زیاد", NORMAL:"عادی", LOW:"کم" } as Record<string,string>)[t.priority]}</small>
      </li>)}</ul>
      <button disabled={loading || page <= 1} onClick={() => setPage(p => p - 1)}>قبلی</button>
      <button disabled={loading || page * 20 >= total} onClick={() => setPage(p => p + 1)}>بعدی</button>
    </>}
    <button disabled={busy} onClick={() => refresh(v => v + 1)}>تازه سازی</button>
  </section>;
}
