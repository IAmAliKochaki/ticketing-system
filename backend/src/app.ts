import express, { type ErrorRequestHandler } from "express";
import { authRouter, type AuthOptions } from "./auth.js";

export function createApp(auth?: AuthOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.get("/api/v1/health/", (_request, response) => {
    response.json({ status: "ok" });
  });

  if (auth) {
    if (auth.secure) app.set("trust proxy", "loopback");
    app.use("/api/v1/auth", express.json({ limit: "16kb" }), authRouter(auth));
  }

  app.use("/api", (_request, response) => {
    response.status(404).json({
      code: "not_found",
      detail: "مسیر درخواستی پیدا نشد.",
    });
  });

  const handleError: ErrorRequestHandler = (error, _request, response, next) => {
    if (response.headersSent) {
      next(error);
      return;
    }
    const invalidBody = error.type === "entity.parse.failed" || error.type === "entity.too.large";
    response.status(invalidBody ? 400 : 500).json({
      code: invalidBody ? "invalid_input" : "internal_error",
      detail: invalidBody ? "بدنهٔ درخواست معتبر نیست." : "خطایی در سرور رخ داد.",
    });
  };
  app.use(handleError);
  return app;
}
