import { fileURLToPath } from "node:url";
import swaggerUi from "swagger-ui-express";
import express, { Router, type ErrorRequestHandler } from "express";
import { authRouter, sessionMiddleware, type AuthOptions } from "./auth.js";
import { workflowRouter } from "./workflow.js";
import { ticketRouter } from "./tickets.js";

const openApiPath = fileURLToPath(new URL("../../docs/openapi.yaml", import.meta.url));

export function createApp(auth?: AuthOptions) {
  const app = express();

  app.disable("x-powered-by");
  app.get("/api/v1/health/", (_request, response) => {
    response.json({ status: "ok" });
  });

  app.get("/api/openapi.yaml", (_request, response) => {
    response.type("application/yaml").sendFile(openApiPath);
  });
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(undefined, {
    customSiteTitle: "RahYar API",
    swaggerOptions: { url: "/api/openapi.yaml", validatorUrl: null },
  }));

  if (auth) {
    if (auth.secure) app.set("trust proxy", "loopback");
    const api = Router();
    api.use((_request, response, next) => {
      response.set("Cache-Control", "private, no-store");
      next();
    });
    api.use(express.json({ limit: "3mb" }), sessionMiddleware(auth));
    api.use("/auth", authRouter(auth));
    api.use(ticketRouter(auth.db));
    api.use("/workflow", workflowRouter(auth.db));
    app.use("/api/v1", api);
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
