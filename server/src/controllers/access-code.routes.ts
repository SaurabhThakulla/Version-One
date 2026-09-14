import { Router } from "express";

import {
    createAdminAccessCode,
    createAdminAccessGrant,
    getAdminAccessCodes,
    getAdminAccessGrants,
    updateAdminAccessCode,
    updateAdminAccessGrant,
} from "./admin/access-code.controller.js";
import { redeemAccessCode } from "./access-code.controller.js";
import { authmiddleware } from "../middleware/auth.middleware.js";
import { requireAdmin } from "../middleware/role.middleware.js";
import {
    adminRateLimiter,
    apiRateLimiter,
    readRateLimiter,
    strictWriteRateLimiter,
    writeRateLimiter,
} from "../middleware/rateLimiter.js";

export const subscriptionAccessCodeRouter = Router();
subscriptionAccessCodeRouter.post(
    "/access-codes/redeem",
    authmiddleware,
    apiRateLimiter,
    strictWriteRateLimiter,
    redeemAccessCode
);

export const adminAccessCodeRouter = Router();
adminAccessCodeRouter.use(
    authmiddleware,
    requireAdmin,
    apiRateLimiter,
    adminRateLimiter
);
adminAccessCodeRouter.get(
    "/access-codes",
    readRateLimiter,
    getAdminAccessCodes
);
adminAccessCodeRouter.post(
    "/access-codes",
    strictWriteRateLimiter,
    writeRateLimiter,
    createAdminAccessCode
);
adminAccessCodeRouter.patch(
    "/access-codes/:id",
    strictWriteRateLimiter,
    writeRateLimiter,
    updateAdminAccessCode
);
adminAccessCodeRouter.get(
    "/access-grants",
    readRateLimiter,
    getAdminAccessGrants
);
adminAccessCodeRouter.post(
    "/access-grants",
    strictWriteRateLimiter,
    writeRateLimiter,
    createAdminAccessGrant
);
adminAccessCodeRouter.patch(
    "/access-grants/:id",
    strictWriteRateLimiter,
    writeRateLimiter,
    updateAdminAccessGrant
);
