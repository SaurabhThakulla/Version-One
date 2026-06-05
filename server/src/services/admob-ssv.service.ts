import { createPublicKey, randomUUID, verify } from "node:crypto";

import jwt from "jsonwebtoken";
import type { JwtPayload } from "jsonwebtoken";

const ADMOB_KEY_URL =
    "https://www.gstatic.com/admob/reward/verifier-keys.json";
const ADMOB_AUDIENCE = "aura-admob-reward";
const KEY_CACHE_MS = 23 * 60 * 60 * 1000;
const MAX_CALLBACK_AGE_MS = 24 * 60 * 60 * 1000;
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

type AdmobPublicKey = {
    keyId: number;
    pem: string;
};

type AdmobKeyResponse = {
    keys: AdmobPublicKey[];
};

type CachedKeys = {
    expiresAt: number;
    keys: Map<number, string>;
};

export type AdRewardVerificationMode = "client" | "ssv";

export type VerifiedAdmobReward = {
    userId: string;
    transactionId: string;
};

export class AdmobSsvError extends Error {
    constructor(
        message: string,
        readonly statusCode: number
    ) {
        super(message);
    }
}

let cachedKeys: CachedKeys | undefined;
let keyRequest: Promise<Map<number, string>> | undefined;

const getSsvSecret = () => {
    const secret =
        process.env.ADMOB_SSV_SECRET?.trim() ||
        process.env.JWT_SECRET?.trim();

    if (!secret || secret.length < 32) {
        throw new AdmobSsvError("Ad reward verification is not configured", 503);
    }

    return secret;
};

export const getAdRewardVerificationMode = (): AdRewardVerificationMode => {
    const explicitlyEnabled = process.env.ADMOB_SSV_ENABLED === "true";
    const explicitlyDisabled = process.env.ADMOB_SSV_ENABLED === "false";
    const allowClientClaims =
        process.env.ALLOW_CLIENT_AD_REWARD_CLAIMS === "true";
    const isDevelopment =
        process.env.NODE_ENV === "development" ||
        process.env.NODE_ENV === "test";

    if (allowClientClaims) {
        return "client";
    }

    if (explicitlyDisabled && isDevelopment) {
        return "client";
    }

    return explicitlyEnabled || !isDevelopment ? "ssv" : "client";
};

export const createAdRewardSession = (userId: string) => {
    const verificationMode = getAdRewardVerificationMode();

    if (verificationMode === "client") {
        return { verificationMode };
    }

    const customData = jwt.sign(
        { jti: randomUUID() },
        getSsvSecret(),
        {
            audience: ADMOB_AUDIENCE,
            subject: userId,
            expiresIn: "1h",
        }
    );

    return {
        verificationMode,
        serverSideVerificationOptions: {
            userId,
            customData,
        },
    };
};

const parseKeyResponse = (value: unknown) => {
    if (!value || typeof value !== "object" || !("keys" in value)) {
        throw new AdmobSsvError("AdMob verification keys were invalid", 503);
    }

    const keys = (value as AdmobKeyResponse).keys;
    if (!Array.isArray(keys)) {
        throw new AdmobSsvError("AdMob verification keys were invalid", 503);
    }

    const parsed = new Map<number, string>();

    for (const key of keys) {
        if (
            key &&
            Number.isInteger(key.keyId) &&
            typeof key.pem === "string" &&
            key.pem.includes("BEGIN PUBLIC KEY")
        ) {
            parsed.set(key.keyId, key.pem);
        }
    }

    if (parsed.size === 0) {
        throw new AdmobSsvError("No AdMob verification keys are available", 503);
    }

    return parsed;
};

const downloadAdmobKeys = async () => {
    const response = await fetch(ADMOB_KEY_URL, {
        signal: AbortSignal.timeout(5000),
        headers: { accept: "application/json" },
    });

    if (!response.ok) {
        throw new AdmobSsvError("Could not fetch AdMob verification keys", 503);
    }

    return parseKeyResponse(await response.json());
};

const getAdmobKeys = async () => {
    const now = Date.now();
    if (cachedKeys && cachedKeys.expiresAt > now) {
        return cachedKeys.keys;
    }

    if (!keyRequest) {
        keyRequest = downloadAdmobKeys()
            .then((keys) => {
                cachedKeys = {
                    keys,
                    expiresAt: Date.now() + KEY_CACHE_MS,
                };
                return keys;
            })
            .finally(() => {
                keyRequest = undefined;
            });
    }

    return keyRequest;
};

const decodeBase64Url = (value: string) => {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) {
        throw new AdmobSsvError("Invalid AdMob callback signature", 400);
    }

    try {
        return Buffer.from(value, "base64url");
    } catch {
        throw new AdmobSsvError("Invalid AdMob callback signature", 400);
    }
};

const extractSignedQuery = (originalUrl: string) => {
    const queryStart = originalUrl.indexOf("?");
    if (queryStart < 0) {
        throw new AdmobSsvError("Missing AdMob callback query", 400);
    }

    const rawQuery = originalUrl.slice(queryStart + 1);
    const signatureMarker = "&signature=";
    const signatureStart = rawQuery.lastIndexOf(signatureMarker);

    if (signatureStart < 0) {
        throw new AdmobSsvError("Missing AdMob callback signature", 400);
    }

    const signedContent = rawQuery.slice(0, signatureStart);
    const signatureAndKey = rawQuery.slice(
        signatureStart + signatureMarker.length
    );
    const keyMarker = "&key_id=";
    const keyStart = signatureAndKey.indexOf(keyMarker);

    if (keyStart < 1) {
        throw new AdmobSsvError("Missing AdMob callback key", 400);
    }

    const signature = signatureAndKey.slice(0, keyStart);
    const keyIdText = signatureAndKey.slice(keyStart + keyMarker.length);

    if (!/^\d+$/.test(keyIdText)) {
        throw new AdmobSsvError("Invalid AdMob callback key", 400);
    }

    return {
        rawQuery,
        signedContent,
        signature,
        keyId: Number(keyIdText),
    };
};

const normalizeTimestamp = (value: string) => {
    const rawTimestamp = Number(value);
    if (!Number.isFinite(rawTimestamp) || rawTimestamp <= 0) {
        throw new AdmobSsvError("Invalid AdMob callback timestamp", 400);
    }

    return rawTimestamp > 10_000_000_000_000
        ? Math.floor(rawTimestamp / 1000)
        : rawTimestamp;
};

const verifySessionToken = (token: string, expectedUserId: string) => {
    let payload: string | JwtPayload;

    try {
        payload = jwt.verify(token, getSsvSecret(), {
            audience: ADMOB_AUDIENCE,
        });
    } catch {
        throw new AdmobSsvError("Invalid or expired ad reward session", 400);
    }

    if (typeof payload === "string" || payload.sub !== expectedUserId) {
        throw new AdmobSsvError("Ad reward session user mismatch", 400);
    }
};

export const verifyAdmobRewardCallback = async (
    originalUrl: string
): Promise<VerifiedAdmobReward> => {
    const {
        rawQuery,
        signedContent,
        signature,
        keyId,
    } = extractSignedQuery(originalUrl);
    let key = (await getAdmobKeys()).get(keyId);

    if (!key) {
        cachedKeys = undefined;
        key = (await getAdmobKeys()).get(keyId);
        if (!key) {
            throw new AdmobSsvError("Unknown AdMob callback key", 400);
        }
    }

    if (
        !verify(
            "sha256",
            Buffer.from(signedContent, "utf8"),
            createPublicKey(key),
            decodeBase64Url(signature)
        )
    ) {
        throw new AdmobSsvError("Invalid AdMob callback signature", 400);
    }

    const params = new URLSearchParams(rawQuery);
    const userId = params.get("user_id") ?? "";
    const customData = params.get("custom_data") ?? "";
    const transactionId = params.get("transaction_id") ?? "";
    const timestamp = normalizeTimestamp(params.get("timestamp") ?? "");

    if (!/^[0-9a-f-]{36}$/i.test(userId)) {
        throw new AdmobSsvError("Invalid AdMob callback user", 400);
    }

    if (!/^[A-Za-z0-9_-]{8,128}$/.test(transactionId)) {
        throw new AdmobSsvError("Invalid AdMob transaction", 400);
    }

    const callbackAge = Date.now() - timestamp;
    if (
        callbackAge > MAX_CALLBACK_AGE_MS ||
        callbackAge < -MAX_CLOCK_SKEW_MS
    ) {
        throw new AdmobSsvError("Expired AdMob callback", 400);
    }

    const expectedAdUnit = process.env.ADMOB_REWARDED_AD_UNIT_ID
        ?.trim()
        .split("/")
        .at(-1);
    const callbackAdUnit = params.get("ad_unit");

    if (
        expectedAdUnit &&
        callbackAdUnit &&
        callbackAdUnit !== expectedAdUnit
    ) {
        throw new AdmobSsvError("Unexpected AdMob ad unit", 400);
    }

    verifySessionToken(customData, userId);

    return { userId, transactionId };
};
