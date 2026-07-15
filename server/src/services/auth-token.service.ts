import jwt from "jsonwebtoken";
import type { JwtPayload, SignOptions } from "jsonwebtoken";

export type AuthTokenUser = {
    id: string;
    email: string;
    role: string;
    tokenVersion?: number;
};

type TokenPayload = Omit<AuthTokenUser, "tokenVersion"> & {
    tokenVersion: number;
    type: "access" | "refresh";
};

type TokenExpiresIn = NonNullable<SignOptions["expiresIn"]>;

const getSecret = (name: string, fallback?: string) => {
    const secret = process.env[name]?.trim() || fallback;
    if (!secret) {
        throw new Error(`${name} is not configured`);
    }

    return secret;
};

const getAccessTokenSecret = () => getSecret("JWT_SECRET");

const getRefreshTokenSecret = () =>
    getSecret("JWT_REFRESH_SECRET", process.env.JWT_SECRET?.trim());

const getAccessTokenExpiresIn = (): TokenExpiresIn =>
    (process.env.JWT_ACCESS_TOKEN_EXPIRES_IN?.trim() || "60m") as TokenExpiresIn;

const getRefreshTokenExpiresIn = (): TokenExpiresIn =>
    (process.env.JWT_REFRESH_TOKEN_EXPIRES_IN?.trim() || "30d") as TokenExpiresIn;

export function issueAccessToken(user: AuthTokenUser) {
    const payload: TokenPayload = {
        id: user.id,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
        type: "access",
    };

    return jwt.sign(payload, getAccessTokenSecret(), {
        expiresIn: getAccessTokenExpiresIn(),
    });
}

export function issueRefreshToken(user: AuthTokenUser) {
    const payload: TokenPayload = {
        id: user.id,
        email: user.email,
        role: user.role,
        tokenVersion: user.tokenVersion ?? 0,
        type: "refresh",
    };

    return jwt.sign(payload, getRefreshTokenSecret(), {
        expiresIn: getRefreshTokenExpiresIn(),
    });
}

export function issueAuthTokens(user: AuthTokenUser) {
    const accessToken = issueAccessToken(user);
    const refreshToken = issueRefreshToken(user);

    return {
        accessToken,
        refreshToken,
        // Backward-compatible alias for existing clients.
        token: accessToken,
    };
}

export function verifyRefreshToken(refreshToken: string): AuthTokenUser {
    const decoded = jwt.verify(refreshToken, getRefreshTokenSecret());

    if (
        typeof decoded === "string" ||
        !isRefreshPayload(decoded)
    ) {
        throw new Error("Invalid refresh token");
    }

    return {
        id: decoded.id,
        email: decoded.email,
        role: decoded.role,
        tokenVersion: decoded.tokenVersion,
    };
}

function isRefreshPayload(decoded: JwtPayload): decoded is JwtPayload & TokenPayload {
    return (
        decoded.type === "refresh" &&
        typeof decoded.id === "string" &&
        decoded.id.length > 0 &&
        typeof decoded.email === "string" &&
        decoded.email.length > 0 &&
        typeof decoded.role === "string" &&
        decoded.role.length > 0 &&
        typeof decoded.tokenVersion === "number" &&
        Number.isInteger(decoded.tokenVersion) &&
        decoded.tokenVersion >= 0
    );
}
