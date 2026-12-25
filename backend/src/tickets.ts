import { Router } from "express";
import { z } from "zod";
import { activeAccount, csrf } from "./auth.js";
import type { Prisma, PrismaClient } from "./generated/prisma/client.js";

const pageSize = 20;
const categoryVisible = { isActive: true, department: { isActive: true } } as const;

const ticketInput = z.strictObject({
  category_id: z.number().int().min(1).max(2_147_483_647),
  title: z.string().trim().min(1).max(150),
  description: z.string().trim().min(1).max(5000),
  priority: z.enum(["NORMAL", "HIGH", "LOW"]).default("NORMAL"),
  attachment: z.strictObject({
    name: z.string().min(1).max(150).regex(/^[^\\/\x00-\x1f]+$/),
    type: z.enum(["application/pdf", "image/png", "image/jpeg"]),
    data: z.string().max(2796204).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }).optional(),
});
const pageInput = z.string().regex(/^[1-9]\d{0,7}$/).default("1").transform(Number);
const ticketSelect = {
  publicId: true, title: true, status: true, priority: true, attachmentName: true, createdAt: true, updatedAt: true,
  category: { select: { id: true, name: true } },
} satisfies Prisma.TicketSelect;

type TicketSummary = Prisma.TicketGetPayload<{ select: typeof ticketSelect }>;

function summary(ticket: TicketSummary) {
  return {
    public_id: ticket.publicId,
    title: ticket.title,
    status: ticket.status,
    priority: ticket.priority,
    attachment_name: ticket.attachmentName,
    created_at: ticket.createdAt,
    updated_at: ticket.updatedAt,
    category: ticket.category,
  };
}

export function ticketRouter(db: PrismaClient) {
  const router = Router();

  router.get("/categories/", async (req, res) => {
    if (!await activeAccount(db, req)) {
      res.status(401).json({ code: "unauthenticated", detail: "لطفاً وارد شوید." });
      return;
    }
    const categories = await db.category.findMany({
      where: categoryVisible,
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true },
    });
    res.json(categories);
  });

  const tickets = Router();
  tickets.use(async (req, res, next) => {
    const account = await activeAccount(db, req);
    if (!account) {
      res.status(401).json({ code: "unauthenticated", detail: "لطفاً وارد شوید." });
      return;
    }
    if (account.role !== "STUDENT") {
      res.status(403).json({ code: "forbidden", detail: "این مسیر برای حساب دانشجو است." });
      return;
    }
    res.locals.studentId = account.id;
    next();
  });

  tickets.get("/", async (req, res) => {
    const page = pageInput.safeParse(req.query.page);
    if (!page.success) {
      res.status(400).json({ code: "invalid_input", detail: "شمارهٔ صفحه معتبر نیست." });
      return;
    }
    const where = { creatorId: res.locals.studentId as number };
    const [tickets, total] = await db.$transaction([
      db.ticket.findMany({
        where,
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        skip: (page.data - 1) * pageSize,
        take: pageSize,
        select: ticketSelect,
      }),
      db.ticket.count({ where }),
    ]);
    res.json({ items: tickets.map(summary), page: page.data, page_size: pageSize, total });
  });

  tickets.post("/", csrf, async (req, res) => {
    const input = ticketInput.safeParse(req.body);
    if (!input.success) {
      const knownFields = z.flattenError(input.error).fieldErrors;
      res.status(400).json({
        code: "validation_error",
        detail: "ورودی معتبر نیست.",
        fields: {
          ...(knownFields.title && { title: ["عنوان باید بین ۱ تا ۱۵۰ نویسه باشد."] }),
          ...(knownFields.description && { description: ["شرح باید بین ۱ تا ۵۰۰۰ نویسه باشد."] }),
          ...(knownFields.category_id && { category_id: ["یک دستهٔ معتبر انتخاب کنید."] }),
        },
      });
      return;
    }
    const { category_id, title, description, priority, attachment } = input.data;
    const bytes = attachment ? Buffer.from(attachment.data, "base64") : undefined;
    if (attachment && bytes) {
      const signature = attachment.type === "application/pdf" ? "255044462d" :
        attachment.type === "image/png" ? "89504e470d0a1a0a" : "ffd8ff";
      if (bytes.length > 2097152 || bytes.length < 8 || !bytes.subarray(0, signature.length / 2).equals(Buffer.from(signature, "hex"))
        || bytes.toString("base64") !== attachment.data) {
        res.status(400).json({ code: "invalid_attachment", detail: "پیوست معتبر نیست." });
        return;
      }
    }
    const ticket = await db.$transaction(async (tx) => {
      const category = await tx.category.findFirst({
        where: { id: category_id, ...categoryVisible },
        select: { id: true, departmentId: true },
      });
      if (!category) return null;
      const created = await tx.ticket.create({
        data: {
          title, description, priority,
          ...(attachment && bytes && { attachmentName: attachment.name, attachmentType: attachment.type, attachmentData: bytes }),
          creatorId: res.locals.studentId as number,
          categoryId: category.id,
          departmentId: category.departmentId,
        },
        select: { ...ticketSelect, id: true, description: true },
      });
      await tx.ticketEvent.create({ data: { ticketId: created.id, actorId: res.locals.studentId as number, kind: "created", newStatus: "OPEN" } });
      return created;
    });
    if (!ticket) {
      res.status(400).json({
        code: "validation_error", detail: "دستهٔ درخواست در دسترس نیست.",
        fields: { category_id: ["یک دستهٔ فعال انتخاب کنید."] },
      });
      return;
    }
    res.status(201).location(`/api/v1/tickets/${ticket.publicId}/`)
      .json({ ...summary(ticket), description: ticket.description });
  });

  tickets.get("/:publicId/", async (req, res) => {
    const id = z.uuid().safeParse(req.params.publicId);
    const ticket = id.success ? await db.ticket.findFirst({
      where: { publicId: id.data, creatorId: res.locals.studentId as number },
      select: { ...ticketSelect, description: true },
    }) : null;
    if (!ticket) {
      res.status(404).json({ code: "not_found", detail: "تیکت در دسترس نیست." });
      return;
    }
    res.json({ ...summary(ticket), description: ticket.description });
  });

  router.use("/tickets", tickets);
  return router;
}
