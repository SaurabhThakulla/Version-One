// src/instrument.ts — MUST be loaded before any other module (via the `--import`
// flag in the dev/start scripts) so Sentry can instrument HTTP, Express, and DB
// calls. Do not import this from application code; let `--import` load it first.
import "dotenv/config";
import * as Sentry from "@sentry/node";

Sentry.init({
    // Set SENTRY_DSN (in .env locally and in the Render dashboard for prod).
    // Empty string when unset → the SDK initializes in a disabled no-op mode.
    dsn: process.env.SENTRY_DSN ?? "",

    environment: process.env.NODE_ENV ?? "production",

    // Include request headers, IP, and user info on events.
    sendDefaultPii: true,

    // 100% of traces in dev, 10% in production.
    tracesSampleRate: process.env.NODE_ENV === "development" ? 1.0 : 0.1,

    // Attach local variable values to stack frames for easier debugging.
    includeLocalVariables: true,

    // Send structured logs to Sentry (Sentry.logger.*).
    enableLogs: true,
});
