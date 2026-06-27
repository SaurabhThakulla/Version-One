import * as Sentry from "@sentry/node";

/**
 * Logs a recoverable warning to both the server console (visible in local dev and
 * host stdout) and Sentry's structured logs. Use it for expected-but-notable
 * degradations — e.g. an external API failing and the request falling back to
 * local data. Routing through `Sentry.logger.warn` keeps these out of the issue
 * stream so a flaky upstream doesn't generate noisy alerts, while still making
 * sure the diagnostic isn't silently dropped.
 */
export const logWarning = (message: string, error?: unknown): void => {
    if (error === undefined) {
        console.warn(message);
        Sentry.logger.warn(message);
        return;
    }

    console.warn(message, error);
    Sentry.logger.warn(message, {
        error: error instanceof Error ? error.message : String(error),
    });
};
