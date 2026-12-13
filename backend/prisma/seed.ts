import "dotenv/config";
import { hash } from "argon2";
import { createDatabase } from "../src/database.js";

const { DATABASE_URL, DEMO_PASSWORD, NODE_ENV } = process.env;
if (NODE_ENV === "production" || !DATABASE_URL || !DEMO_PASSWORD || DEMO_PASSWORD.length < 12 || DEMO_PASSWORD.length > 256) {
  throw new Error("A non-production DATABASE_URL and DEMO_PASSWORD (12–256 characters) are required");
}

const db = createDatabase(DATABASE_URL);

try {
  const passwordHash = await hash(DEMO_PASSWORD);

  await db.$transaction(async (tx) => {
    const department = await tx.department.upsert({
      where: { name: "آموزش آزمایشی" },
      create: { name: "آموزش آزمایشی" },
      update: {},
    });
    await tx.category.upsert({
      where: { departmentId_name: { departmentId: department.id, name: "ثبت‌نام آزمایشی" } },
      create: { departmentId: department.id, name: "ثبت‌نام آزمایشی" },
      update: {},
    });
    for (const username of ["demo-student", "demo-student-2"]) {
      await tx.account.upsert({
        where: { username },
        create: { username, passwordHash, role: "STUDENT" },
        update: {},
      });
    }
  });

  console.log("Demo accounts: demo-student, demo-student-2");
} finally {
  await db.$disconnect();
}
