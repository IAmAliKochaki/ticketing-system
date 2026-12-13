import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "./generated/prisma/client.js";

export function createDatabase(connectionString: string) {
  const url = new URL(connectionString);
  if (url.protocol !== "mysql:" || url.pathname.length < 2) {
    throw new Error("DATABASE_URL must be a MySQL URL with a database name");
  }

  return new PrismaClient({
    adapter: new PrismaMariaDb({
      host: url.hostname,
      port: url.port ? Number(url.port) : 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
      socketPath: url.searchParams.get("socket") ?? undefined,
    }),
  });
}
