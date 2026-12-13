import express from "express";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.get("/api/v1/health/", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.use("/api", (_request, response) => {
    response.status(404).json({
      code: "not_found",
      detail: "مسیر درخواستی پیدا نشد.",
    });
  });

  return app;
}
