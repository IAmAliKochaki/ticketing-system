import { Router } from "express";
import { z } from "zod";
import { hash } from "argon2";
import { activeAccount, csrf } from "./auth.js";
import type { Prisma, PrismaClient } from "./generated/prisma/client.js";

const uuid = z.uuid();
const integer = z.number().int().positive().max(2147483647);
const statuses = ["OPEN", "IN_PROGRESS", "WAITING_FOR_STUDENT", "RESOLVED", "CLOSED"] as const;
const actionInput = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("claim") }),
  z.strictObject({ action: z.literal("wait") }),
  z.strictObject({ action: z.literal("resolve") }),
  z.strictObject({ action: z.literal("close") }),
  z.strictObject({ action: z.literal("reopen") }),
  z.strictObject({ action: z.literal("assign"), department_id: integer }),
  z.strictObject({ action: z.literal("message"), body: z.string().trim().min(1).max(5000) }),
]);

class Problem extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}
function missing(): never { throw new Problem(404, "not_found", "تیکت در دسترس نیست."); }
function conflict(): never { throw new Problem(409, "conflict", "وضعیت تغییر کرده است. اطلاعات را تازه کنید."); }
function forbidden(): never { throw new Problem(403, "forbidden", "اجازه انجام این عملیات را ندارید."); }

type Actor = NonNullable<Awaited<ReturnType<typeof activeAccount>>>;
function scope(actor: Actor): Prisma.TicketWhereInput {
  if (actor.role === "STUDENT") return { creatorId: actor.id };
  if (actor.role === "SUPPORT_AGENT" && actor.departmentId) return { departmentId: actor.departmentId };
  if (actor.role === "ADMIN") return {};
  return { id: -1 };
}
const detailSelect = {
  id: true, publicId: true, title: true, description: true, status: true,
  createdAt: true, updatedAt: true, assigneeId: true, priority: true, attachmentName: true,
  department: { select: { id: true, name: true } },
  category: { select: { id: true, name: true } },
  messages: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: {
    id: true, body: true, createdAt: true, author: { select: { role: true } },
  } },
  events: { orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: {
    id: true, kind: true, oldStatus: true, newStatus: true, createdAt: true,
  } },
} satisfies Prisma.TicketSelect;

export function workflowRouter(db: PrismaClient) {
  const router = Router();
  router.use(async (req, res, next) => {
    const actor = await activeAccount(db, req);
    if (!actor) { res.status(401).json({ code: "unauthenticated", detail: "لطفا وارد شوید." }); return; }
    res.locals.actor = actor;
    next();
  });
  router.get("/tickets/", async (req, res) => {
    const actor = res.locals.actor as Actor;
    const filters = z.object({
      status: z.enum(statuses).optional(),
      page: z.coerce.number().int().min(1).max(100000).default(1),
      q: z.string().trim().max(150).optional(),
      priority: z.enum(["NORMAL", "HIGH", "LOW"]).optional(),
    }).safeParse(req.query);
    if (!filters.success) throw new Problem(400, "invalid_input", "فیلتر معتبر نیست.");
    const { status, page, q, priority } = filters.data;
    const where: Prisma.TicketWhereInput = { ...scope(actor), ...(status && { status }), ...(priority && { priority }),
      ...(q && { OR: [{ title: { contains: q } }, ...(uuid.safeParse(q).success ? [{ publicId: q }] : [])] }) };
    const [items, total] = await db.$transaction([
      db.ticket.findMany({ where, skip: (page - 1) * 20, take: 20,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        select: { publicId: true, title: true, status: true, priority: true, updatedAt: true,
          department: { select: { id: true, name: true } }, category: { select: { name: true } } } }),
      db.ticket.count({ where }),
    ]);
    res.json({ items, total, page });
  });
  router.get("/tickets/:id/", async (req, res) => {
    const actor = res.locals.actor as Actor;
    if (!uuid.safeParse(req.params.id).success) missing();
    const ticket = await db.ticket.findFirst({ where: { publicId: req.params.id, ...scope(actor) }, select: detailSelect });
    if (!ticket) missing();
    res.json(ticket);
  });
  router.get("/tickets/:id/attachment/", async (_req, res) => {
    const actor = res.locals.actor as Actor;
    if (!uuid.safeParse(_req.params.id).success) missing();
    const ticket = await db.ticket.findFirst({ where: { publicId: _req.params.id, ...scope(actor) },
      select: { attachmentName: true, attachmentType: true, attachmentData: true } });
    if (!ticket?.attachmentData || !ticket.attachmentType || !ticket.attachmentName) missing();
    res.set("X-Content-Type-Options", "nosniff");
    res.type(ticket.attachmentType).attachment(ticket.attachmentName).send(Buffer.from(ticket.attachmentData));
  });
  router.post("/tickets/:id/actions/", csrf, async (req, res) => {
    const actor = res.locals.actor as Actor;
    const input = actionInput.safeParse(req.body);
    if (!uuid.safeParse(req.params.id).success) missing();
    if (!input.success) throw new Problem(400, "invalid_input", "عملیات معتبر نیست.");
    await db.$transaction(async tx => {
      // Serialize all changes to this ticket, including claims and messages.
      const rows = await tx.$queryRaw<{ id: number }[]>`SELECT id FROM tickets WHERE public_id = ${req.params.id} FOR UPDATE`;
      if (!rows.length) missing();
      const ticket = await tx.ticket.findFirst({ where: { id: rows[0].id, ...scope(actor) } });
      if (!ticket) missing();
      const { action } = input.data;
      let status = ticket.status;
      let departmentId = ticket.departmentId;
      let assigneeId = ticket.assigneeId;
      if (action === "claim") {
        if (actor.role !== "SUPPORT_AGENT") forbidden();
        if (status !== "OPEN" || assigneeId !== null) conflict();
        status = "IN_PROGRESS"; assigneeId = actor.id;
      } else if (action === "assign") {
        if (actor.role !== "ADMIN") forbidden();
        if (!["OPEN", "IN_PROGRESS", "WAITING_FOR_STUDENT"].includes(status)) conflict();
        const target = await tx.department.findFirst({ where: { id: input.data.department_id, isActive: true } });
        if (!target || target.id === departmentId) conflict();
        departmentId = target.id; assigneeId = null; status = "OPEN";
      } else if (action === "message") {
        const student = actor.role === "STUDENT" && ticket.creatorId === actor.id;
        const agent = actor.role === "SUPPORT_AGENT" && assigneeId === actor.id;
        if (!student && !agent) forbidden();
        if (status === "CLOSED" || status === "RESOLVED" || (agent && status === "OPEN")) conflict();
        await tx.ticketMessage.create({ data: { ticketId: ticket.id, authorId: actor.id, body: input.data.body } });
        if (student && status === "WAITING_FOR_STUDENT") status = "IN_PROGRESS";
      } else if (action === "wait" || action === "resolve") {
        if (actor.role !== "SUPPORT_AGENT" || assigneeId !== actor.id) forbidden();
        if (status !== "IN_PROGRESS") conflict();
        status = action === "wait" ? "WAITING_FOR_STUDENT" : "RESOLVED";
      } else {
        if (actor.role !== "STUDENT" || ticket.creatorId !== actor.id) forbidden();
        if (status !== "RESOLVED") conflict();
        status = action === "close" ? "CLOSED" : "IN_PROGRESS";
      }
      await tx.ticket.update({ where: { id: ticket.id }, data: { status, departmentId, assigneeId, updatedAt: new Date() } });
      await tx.ticketEvent.create({ data: { ticketId: ticket.id, actorId: actor.id, kind: action,
        oldStatus: ticket.status, newStatus: status,
        ...(action === "assign" && { oldDepartmentId: ticket.departmentId, newDepartmentId: departmentId }) } });
    });
    res.json({ ok: true });
  });
  router.get("/admin/catalog/", async (_req, res) => {
    if ((res.locals.actor as Actor).role !== "ADMIN") forbidden();
    const [departments, categories, accounts] = await Promise.all([
      db.department.findMany({ orderBy: { id: "asc" } }),
      db.category.findMany({ orderBy: { id: "asc" } }),
      db.account.findMany({ select: { id: true, username: true, role: true, departmentId: true, isActive: true } }),
    ]);
    res.json({ departments, categories, accounts });
  });
  const adminInput = z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("department"), id: integer.optional(), name: z.string().trim().min(1).max(150), active: z.boolean() }),
    z.strictObject({ kind: z.literal("category"), id: integer.optional(), name: z.string().trim().min(1).max(150), department_id: integer, active: z.boolean() }),
    z.strictObject({ kind: z.literal("account"), id: integer.optional(), username: z.string().trim().min(1).max(150),
      role: z.enum(["STUDENT", "SUPPORT_AGENT", "ADMIN"]), department_id: integer.nullable(),
      active: z.boolean(), password: z.string().min(12).max(256).optional() }),
  ]);
  router.post("/admin/catalog/", csrf, async (req, res) => {
    if ((res.locals.actor as Actor).role !== "ADMIN") forbidden();
    const input = adminInput.safeParse(req.body);
    if (!input.success) throw new Problem(400, "invalid_input", "اطلاعات معتبر نیست.");
    const data = input.data;
    await db.$transaction(async tx => {
      if (data.kind === "department") {
        if (data.id && !data.active && await tx.ticket.count({ where: { departmentId: data.id, status: { in: ["OPEN", "IN_PROGRESS", "WAITING_FOR_STUDENT", "RESOLVED"] } } })) conflict();
        const values = { name: data.name, isActive: data.active };
        if (data.id) await tx.department.update({ where: { id: data.id }, data: values });
        else await tx.department.create({ data: values });
      } else if (data.kind === "category") {
        if (!await tx.department.findFirst({ where: { id: data.department_id, isActive: true } })) conflict();
        const values = { name: data.name, departmentId: data.department_id, isActive: data.active };
        if (data.id) await tx.category.update({ where: { id: data.id }, data: values });
        else await tx.category.create({ data: values });
      } else {
        if (data.id === (res.locals.actor as Actor).id && (!data.active || data.role !== "ADMIN")) conflict();
        if (data.role === "SUPPORT_AGENT" && !data.department_id) conflict();
        if (data.department_id && !await tx.department.findFirst({ where: { id: data.department_id, isActive: true } })) conflict();
        if (data.id && await tx.ticket.count({ where: { assigneeId: data.id, status: { in: ["IN_PROGRESS", "WAITING_FOR_STUDENT", "RESOLVED"] } } })) conflict();
        const values = { username: data.username, role: data.role, departmentId: data.department_id, isActive: data.active };
        if (data.id) await tx.account.update({ where: { id: data.id }, data: { ...values, ...(data.password && { passwordHash: await hash(data.password) }) } });
        else {
          if (!data.password) throw new Problem(400, "invalid_input", "رمز عبور لازم است.");
          await tx.account.create({ data: { ...values, passwordHash: await hash(data.password) } });
        }
      }
    });
    res.json({ ok: true });
  });
  router.use((error: unknown, _req: import("express").Request, res: import("express").Response, next: import("express").NextFunction) => {
    if (error instanceof Problem) res.status(error.status).json({ code: error.code, detail: error.message });
    else if (error && typeof error === "object" && "code" in error && error.code === "P2002") res.status(409).json({ code: "conflict", detail: "این رکورد تکراری است." });
    else if (error && typeof error === "object" && "code" in error && error.code === "P2025") res.status(404).json({ code: "not_found", detail: "رکورد پیدا نشد." });
    else next(error);
  });
  return router;
}
