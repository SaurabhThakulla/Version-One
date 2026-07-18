import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

const getOtpSecret = () => {
    const secret = process.env.OTP_HASH_SECRET?.trim() || process.env.JWT_SECRET?.trim();
    if (!secret || secret.length < 32) {
        throw new Error("OTP_HASH_SECRET or JWT_SECRET must be at least 32 characters");
    }
    return secret;
};

export const generateOtp = (): string => randomInt(100000, 1000000).toString();

export const hashOtp = (email: string, otp: string): string =>
    createHmac("sha256", getOtpSecret())
        .update(`${email.trim().toLowerCase()}:${otp}`)
        .digest("hex");

export const otpMatchesHash = (
    email: string,
    otp: string,
    expectedHash: string
): boolean => {
    const actual = Buffer.from(hashOtp(email, otp), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && timingSafeEqual(actual, expected);
};
