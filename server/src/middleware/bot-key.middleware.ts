import type { NextFunction, Request, Response } from "express";

import { botKeyMatches, getConfiguredBotKey, readBearerToken } from "../utils/bot-key.js";

// Gate for /internal/bot: server-to-server calls from the admin bot that runs
// on the same host. There is no user session here, only a shared secret, so
// the routes behind it must stay narrow. nginx additionally answers 404 for
// /internal/ on the public domain.
export const requireBotKey = (req: Request, res: Response, next: NextFunction) => {
    const expected = getConfiguredBotKey();
    if (!expected) {
        // Not configured: behave as if the routes do not exist.
        return res.status(404).json({ success: false, message: "Not found" });
    }

    if (!botKeyMatches(readBearerToken(req.headers.authorization), expected)) {
        return res.status(401).json({ success: false, message: "Unauthorized" });
    }

    next();
};
