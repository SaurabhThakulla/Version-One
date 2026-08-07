import type { Request, Response } from "express";

import {
    getRevenueCatSignatureToleranceSeconds,
    getRevenueCatWebhookAuthorization,
    getRevenueCatWebhookSigningSecret,
    isRevenueCatWebhookEnabled,
    processRevenueCatWebhook,
} from "../services/revenuecat.service.js";
import {
    parseRevenueCatWebhookPayload,
    RevenueCatWebhookError,
    verifyRevenueCatAuthorization,
    verifyRevenueCatHmacSignature,
} from "../services/revenuecat-webhook.utils.js";

const sendWebhookError = (
    res: Response,
    statusCode: number,
    message: string
) =>
    res.status(statusCode).json({
        success: false,
        message,
    });

export const handleRevenueCatWebhook = async (
    req: Request,
    res: Response
) => {
    try {
        if (!isRevenueCatWebhookEnabled()) {
            throw new RevenueCatWebhookError(
                "RevenueCat webhooks are disabled",
                503,
                "disabled"
            );
        }

        const expectedAuthorization = getRevenueCatWebhookAuthorization();
        if (
            !expectedAuthorization ||
            !verifyRevenueCatAuthorization(
                req.headers.authorization,
                expectedAuthorization
            )
        ) {
            throw new RevenueCatWebhookError(
                "RevenueCat webhook authentication failed",
                401,
                "authentication"
            );
        }

        if (!Buffer.isBuffer(req.body)) {
            throw new RevenueCatWebhookError(
                "RevenueCat webhook raw body was not captured",
                500,
                "configuration"
            );
        }

        const signingSecret = getRevenueCatWebhookSigningSecret();
        if (
            signingSecret &&
            !verifyRevenueCatHmacSignature({
                rawBody: req.body,
                signatureHeader:
                    req.headers["x-revenuecat-webhook-signature"],
                signingSecret,
                toleranceSeconds: getRevenueCatSignatureToleranceSeconds(),
            })
        ) {
            throw new RevenueCatWebhookError(
                "RevenueCat webhook signature verification failed",
                401,
                "signature"
            );
        }

        const payload = parseRevenueCatWebhookPayload(req.body);
        const result = await processRevenueCatWebhook(payload);

        return res.status(200).json({
            success: true,
            outcome: result.outcome,
        });
    } catch (error) {
        if (error instanceof RevenueCatWebhookError) {
            if (
                error.code === "processing" ||
                error.code === "configuration"
            ) {
                console.error("Failed to process RevenueCat webhook", {
                    code: error.code,
                    message: error.message,
                });
            }

            const publicMessage =
                error.code === "authentication" || error.code === "signature"
                    ? "Unauthorized"
                    : error.message;
            return sendWebhookError(res, error.statusCode, publicMessage);
        }

        console.error("Failed to process RevenueCat webhook", error);
        return sendWebhookError(
            res,
            500,
            "Failed to process RevenueCat webhook"
        );
    }
};
