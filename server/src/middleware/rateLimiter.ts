import type { Request, Response } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import type { Options, RateLimitRequestHandler } from "express-rate-limit";

const SECOND_MS = 1000;
const MINUTE_MS = 60 * SECOND_MS;
const HOUR_MS = 60 * MINUTE_MS;

type RateLimitConfig = {
    identifier: string;
    windowMs: number;
    limit: number;
    context: string;
    keyGenerator?: Options["keyGenerator"];
    skip?: Options["skip"];
    skipSuccessfulRequests?: boolean;
};

const READ_METHODS = new Set(["GET", "HEAD"]);
const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

const sharedOptions: Partial<Options> = {
    standardHeaders: "draft-8",
    legacyHeaders: false,
    statusCode: 429,
};

const pluralize = (value: number, word: string) =>
    `${value} ${word}${value === 1 ? "" : "s"}`;

const getWindowLabel = (windowMs: number) => {
    if (windowMs % HOUR_MS === 0) {
        return pluralize(windowMs / HOUR_MS, "hour");
    }

    if (windowMs % MINUTE_MS === 0) {
        return pluralize(windowMs / MINUTE_MS, "minute");
    }

    return pluralize(Math.ceil(windowMs / SECOND_MS), "second");
};

const getRetryAfterSeconds = (res: Response, windowMs: number) => {
    const retryAfter = res.getHeader("Retry-After");
    const retryAfterSeconds = Array.isArray(retryAfter)
        ? Number(retryAfter[0])
        : Number(retryAfter);

    if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
        return Math.ceil(retryAfterSeconds);
    }

    return Math.ceil(windowMs / SECOND_MS);
};

const retryMessage = (windowMs: number, context = "requests") =>
    `Too many ${context}. Please try again after ${getWindowLabel(windowMs)}.`;

const getIpKey = (req: Request) => {
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    return ipKeyGenerator(ip);
};

const userOrIpKeyGenerator: Options["keyGenerator"] = (req) => {
    if (req.userId?.id) {
        return `user:${req.userId.id}`;
    }

    return `ip:${getIpKey(req)}`;
};

const authKeyGenerator: Options["keyGenerator"] = (req) => {
    const email = typeof req.body?.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const ipKey = getIpKey(req);

    return email ? `ip:${ipKey}:email:${email}` : `ip:${ipKey}`;
};

const skipPreflightAnd = (skip?: Options["skip"]): Options["skip"] =>
    async (req, res) => {
        if (req.method === "OPTIONS") {
            return true;
        }

        return skip ? await skip(req, res) : false;
    };

const skipNonReadRequests: Options["skip"] = (req) => !READ_METHODS.has(req.method);
const skipNonWriteRequests: Options["skip"] = (req) => !WRITE_METHODS.has(req.method);

export function createRateLimiter({
    identifier,
    windowMs,
    limit,
    context,
    keyGenerator = userOrIpKeyGenerator,
    skip,
    skipSuccessfulRequests = false,
}: RateLimitConfig): RateLimitRequestHandler {
    const message = {
        success: false,
        message: retryMessage(windowMs, context),
    };

    return rateLimit({
        ...sharedOptions,
        identifier,
        windowMs,
        limit,
        keyGenerator,
        skip: skipPreflightAnd(skip),
        skipSuccessfulRequests,
        message,
        handler: (req, res, _next, options) => {
            res.status(options.statusCode).json({
                ...message,
                retryAfterSeconds: getRetryAfterSeconds(res, windowMs),
            });
        },
    });
}

export const globalRateLimiter = createRateLimiter({
    identifier: "global",
    windowMs: 15 * MINUTE_MS,
    limit: 500,
    context: "requests",
});

export const apiRateLimiter = createRateLimiter({
    identifier: "api",
    windowMs: 1 * MINUTE_MS,
    limit: 240,
    context: "API requests",
});

export const readRateLimiter = createRateLimiter({
    identifier: "read",
    windowMs: 1 * MINUTE_MS,
    limit: 180,
    context: "read requests",
    skip: skipNonReadRequests,
});

export const writeRateLimiter = createRateLimiter({
    identifier: "write",
    windowMs: 1 * MINUTE_MS,
    limit: 75,
    context: "write requests",
    skip: skipNonWriteRequests,
});

export const authRateLimiter = createRateLimiter({
    identifier: "auth",
    windowMs: 15 * MINUTE_MS,
    limit: 30,
    context: "authentication requests",
    keyGenerator: authKeyGenerator,
});

export const loginRateLimiter = createRateLimiter({
    identifier: "login",
    windowMs: 10 * MINUTE_MS,
    limit: 5,
    context: "login attempts",
    keyGenerator: authKeyGenerator,
    skipSuccessfulRequests: true,
});

export const signupRateLimiter = createRateLimiter({
    identifier: "signup",
    windowMs: 1 * HOUR_MS,
    limit: 5,
    context: "signup attempts",
    keyGenerator: (req) => `ip:${getIpKey(req)}`,
});

// Dedicated budget for OTP-send (resend) requests across both the signup and
// password-reset flows, so resends don't consume the signup-completion budget
// above. Keyed by IP to bound email-bombing from one source; authRateLimiter
// still caps per IP+email on top of this.
export const sendOtpRateLimiter = createRateLimiter({
    identifier: "send-otp",
    windowMs: 15 * MINUTE_MS,
    limit: 8,
    context: "OTP requests",
    keyGenerator: (req) => `ip:${getIpKey(req)}`,
});

export const taskRateLimiter = createRateLimiter({
    identifier: "tasks",
    windowMs: 1 * MINUTE_MS,
    limit: 90,
    context: "task requests",
});

export const workoutRateLimiter = createRateLimiter({
    identifier: "workouts",
    windowMs: 1 * MINUTE_MS,
    limit: 120,
    context: "workout requests",
});

export const hydrationRateLimiter = createRateLimiter({
    identifier: "hydration",
    windowMs: 1 * MINUTE_MS,
    limit: 80,
    context: "hydration requests",
});

export const postRateLimiter = createRateLimiter({
    identifier: "posts",
    windowMs: 1 * MINUTE_MS,
    limit: 70,
    context: "post requests",
});

export const commentRateLimiter = createRateLimiter({
    identifier: "comments",
    windowMs: 1 * MINUTE_MS,
    limit: 20,
    context: "comment requests",
});

export const voteRateLimiter = createRateLimiter({
    identifier: "votes",
    windowMs: 1 * MINUTE_MS,
    limit: 15,
    context: "vote requests",
});

export const profileRateLimiter = createRateLimiter({
    identifier: "profile",
    windowMs: 1 * MINUTE_MS,
    limit: 60,
    context: "profile requests",
});

export const dashboardRateLimiter = createRateLimiter({
    identifier: "dashboard",
    windowMs: 1 * MINUTE_MS,
    limit: 60,
    context: "dashboard requests",
});

export const adminRateLimiter = createRateLimiter({
    identifier: "admin",
    windowMs: 1 * MINUTE_MS,
    limit: 80,
    context: "admin requests",
});

// Authoritative RevenueCat refresh performs an external API call. Keep a
// narrow per-user budget so purchase/restore can converge immediately without
// allowing clients to turn the endpoint into an unbounded proxy.
export const subscriptionRefreshRateLimiter = createRateLimiter({
    identifier: "subscription-refresh",
    windowMs: 1 * MINUTE_MS,
    limit: 6,
    context: "subscription refresh requests",
});

export const foodRateLimiter = createRateLimiter({
    identifier: "food",
    windowMs: 1 * MINUTE_MS,
    limit: 100,
    context: "food requests",
});

export const foodDiaryRateLimiter = createRateLimiter({
    identifier: "food-diary",
    windowMs: 1 * MINUTE_MS,
    limit: 120,
    context: "food diary requests",
});

export const foodSearchRateLimiter = createRateLimiter({
    identifier: "food-search",
    windowMs: 1 * MINUTE_MS,
    limit: 35,
    context: "food search requests",
});

export const foodSubmissionRateLimiter = createRateLimiter({
    identifier: "food-submissions",
    windowMs: 1 * HOUR_MS,
    limit: 100,
    context: "food submissions",
});

export const mealScanRateLimiter = createRateLimiter({
    identifier: "meal-scan",
    windowMs: 1 * MINUTE_MS,
    limit: 100,
    context: "meal scan requests",
});

export const strictWriteRateLimiter = createRateLimiter({
    identifier: "strict-write",
    windowMs: 1 * MINUTE_MS,
    limit: 25,
    context: "write requests",
    skip: skipNonWriteRequests,
    skipSuccessfulRequests: true,
});

export const watchAdsRateLimiter = createRateLimiter({
    identifier: "shop-ad-rewards",
    windowMs: 1 * MINUTE_MS,
    limit: 20,
    context: "ad reward claims",
});

export const admobSsvRateLimiter = createRateLimiter({
    identifier: "admob-ssv",
    windowMs: 1 * MINUTE_MS,
    limit: 300,
    context: "AdMob callbacks",
});

export const shopRateLimiter = createRateLimiter({
    identifier: "shop",
    windowMs: 1 * MINUTE_MS,
    limit: 30,
    context: "shop requests",
});

export const rateLimiters = {
    global: globalRateLimiter,
    api: apiRateLimiter,
    read: readRateLimiter,
    write: writeRateLimiter,
    auth: authRateLimiter,
    login: loginRateLimiter,
    signup: signupRateLimiter,
    sendOtp: sendOtpRateLimiter,
    tasks: taskRateLimiter,
    workouts: workoutRateLimiter,
    hydration: hydrationRateLimiter,
    posts: postRateLimiter,
    comments: commentRateLimiter,
    votes: voteRateLimiter,
    profile: profileRateLimiter,
    dashboard: dashboardRateLimiter,
    admin: adminRateLimiter,
    food: foodRateLimiter,
    foodDiary: foodDiaryRateLimiter,
    foodSearch: foodSearchRateLimiter,
    foodSubmission: foodSubmissionRateLimiter,
    mealScan: mealScanRateLimiter,
    strictWrite: strictWriteRateLimiter,
    shop: shopRateLimiter,
    watchAds: watchAdsRateLimiter,
    admobSsv: admobSsvRateLimiter,
};
