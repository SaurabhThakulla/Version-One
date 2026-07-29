const swaggerSpec = {
    openapi: "3.0.3",
    info: {
        title: "Aurax API",
        version: "1.0.0",
        description:
            "REST API for the Aura fitness & health tracking app. All protected endpoints require a Bearer access token obtained from `/login`, `/signup`, or `/auth/refresh`.",
        contact: { name: "Aura" },
    },
    servers: [
        { url: "https://api.aurax.fit", description: "Production" },
    ],
    tags: [
        { name: "Auth", description: "Sign up (with email-verification OTP), log in, social login (Google / Facebook), and password reset via OTP" },
        { name: "Profile", description: "User profile and stats" },
        { name: "Leaderboard", description: "Daily, weekly, and monthly Aura standings" },
        { name: "Tasks", description: "Daily tasks and Aura" },
        { name: "Posts", description: "Community feed" },
        { name: "Hydration", description: "Water intake tracking" },
        { name: "Workouts - Muscles", description: "Muscle group reference data" },
        { name: "Workouts - Catalog", description: "Exercise catalog (admin-managed)" },
        { name: "Workouts - Splits", description: "User workout splits, exercises and planned sets" },
        { name: "Workouts - Sessions", description: "Active and completed workout sessions" },
        { name: "Workouts - Summaries", description: "Aggregate workout stats" },
        { name: "Food", description: "Food database management" },
        { name: "Food Diary", description: "Daily nutrition diary, goals and custom meals" },
        { name: "Food Admin", description: "Admin-only food review, verification and moderation" },
        { name: "Meal Scan", description: "AI meal photo analysis with role-based daily limits" },
        { name: "Shop", description: "Coins, ad rewards and memberships" },
        { name: "Notifications", description: "Push notification device management" },
        { name: "Admin", description: "Admin-only dashboard and moderation endpoints" },
        { name: "System", description: "Health check" },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
            },
        },
        schemas: {
            SuccessMessage: {
                type: "object",
                properties: {
                    success: { type: "boolean", example: true },
                    message: { type: "string" },
                },
            },
            ErrorResponse: {
                type: "object",
                properties: {
                    success: { type: "boolean", example: false },
                    message: { type: "string" },
                },
            },
            AuthUser: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    username: { type: "string" },
                    email: { type: "string", format: "email" },
                    role: { type: "string", enum: ["freemium", "premium", "admin"] },
                },
            },
            AuthResponse: {
                type: "object",
                properties: {
                    success: { type: "boolean", example: true },
                    accessToken: { type: "string", description: "Bearer access JWT" },
                    refreshToken: { type: "string", description: "Longer-lived refresh JWT" },
                    token: { type: "string", description: "Backward-compatible alias for accessToken" },
                    user: { $ref: "#/components/schemas/AuthUser" },
                    message: { type: "string" },
                },
            },
            RefreshResponse: {
                type: "object",
                properties: {
                    success: { type: "boolean", example: true },
                    accessToken: { type: "string", description: "Bearer access JWT" },
                    refreshToken: { type: "string", description: "Longer-lived refresh JWT" },
                    token: { type: "string", description: "Backward-compatible alias for accessToken" },
                    message: { type: "string" },
                },
            },
            Profile: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    username: { type: "string" },
                    email: { type: "string", format: "email" },
                    role: { type: "string" },
                    avatarUrl: { type: "string", nullable: true },
                    bannerUrl: { type: "string", nullable: true },
                    activeFrame: { $ref: "#/components/schemas/ProfileFrame", nullable: true },
                    xp: { type: "integer" },
                    level: { type: "integer" },
                    isPrivate: { type: "boolean" },
                    xpForNextLevel: { type: "integer" },
                    tasksDoneToday: { type: "integer" },
                    currentStreak: { type: "integer" },
                    longestStreak: { type: "integer" },
                    streakResetsRemaining: { type: "integer", minimum: 0, maximum: 2 },
                    streakResetDate: { type: "string", format: "date" },
                    weeklyActivity: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                day: { type: "string", example: "Mon" },
                                count: { type: "integer" },
                            },
                        },
                    },
                    auraActivity: { $ref: "#/components/schemas/ProfileAuraActivity" },
                    posts: { type: "array", items: { $ref: "#/components/schemas/Post" } },
                },
            },
            AuraActivityRange: {
                type: "object",
                properties: {
                    totalAura: { type: "integer", minimum: 0 },
                    points: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                label: { type: "string" },
                                aura: { type: "integer", minimum: 0 },
                            },
                        },
                    },
                },
            },
            ProfileAuraActivity: {
                type: "object",
                description: "Rolling UTC Aura history. Three-month and yearly history are null for freemium users.",
                properties: {
                    weekly: { $ref: "#/components/schemas/AuraActivityRange" },
                    monthly: { $ref: "#/components/schemas/AuraActivityRange" },
                    threeMonths: { $ref: "#/components/schemas/AuraActivityRange", nullable: true },
                    yearly: { $ref: "#/components/schemas/AuraActivityRange", nullable: true },
                },
            },
            ProfileFrame: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    imageUrl: { type: "string" },
                    priceCoins: { type: "integer", minimum: 0 },
                },
            },
            ProfileShopItem: {
                allOf: [
                    { $ref: "#/components/schemas/ProfileFrame" },
                    {
                        type: "object",
                        properties: { owned: { type: "boolean" } },
                    },
                ],
            },
            ProfileCustomization: {
                type: "object",
                properties: {
                    avatarUrl: { type: "string", nullable: true },
                    bannerUrl: { type: "string", nullable: true },
                    activeFrame: { $ref: "#/components/schemas/ProfileFrame", nullable: true },
                },
            },
            Task: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    title: { type: "string" },
                    status: { type: "boolean" },
                    userId: { type: "string", format: "uuid" },
                    createdAt: { type: "string", format: "date-time" },
                },
            },
            Post: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    title: { type: "string" },
                    description: { type: "string" },
                    postType: { type: "string", enum: ["community", "workout"] },
                    workoutSummary: {
                        allOf: [{ $ref: "#/components/schemas/WorkoutPostSummary" }],
                        nullable: true,
                    },
                    userId: { type: "string", format: "uuid" },
                    votes: { type: "integer" },
                    commentsCount: { type: "integer", minimum: 0 },
                    score: { type: "number", description: "HN-style decay score" },
                    userVoted: { type: "boolean" },
                    username: { type: "string" },
                    authorRole: { type: "string" },
                    authorProfile: { $ref: "#/components/schemas/ProfileCustomization" },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            PostComment: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    postId: { type: "string", format: "uuid" },
                    userId: { type: "string", format: "uuid" },
                    content: { type: "string", maxLength: 500 },
                    createdAt: { type: "string", format: "date-time" },
                    username: { type: "string" },
                    authorRole: { type: "string", enum: ["freemium", "premium", "admin"] },
                    authorProfile: {
                        type: "object",
                        properties: {
                            avatarUrl: { type: "string", nullable: true },
                            activeFrame: { $ref: "#/components/schemas/ProfileFrame", nullable: true },
                        },
                    },
                    canDelete: { type: "boolean" },
                },
            },
            WorkoutPostSummary: {
                type: "object",
                properties: {
                    workoutTitle: { type: "string" },
                    durationMinutes: { type: "integer", minimum: 0 },
                    caloriesBurned: { type: "number", minimum: 0 },
                    totalSets: { type: "integer", minimum: 1 },
                    totalVolume: { type: "number", minimum: 0 },
                    totalDistanceKm: { type: "number", minimum: 0 },
                    completedExerciseCount: { type: "integer", minimum: 1 },
                },
            },
            SharedWorkout: {
                allOf: [
                    { $ref: "#/components/schemas/WorkoutPostSummary" },
                    {
                        type: "object",
                        properties: {
                            category: { type: "string" },
                            totalReps: { type: "integer", minimum: 0 },
                            totalCardioMinutes: { type: "integer", minimum: 0 },
                            finishedAt: { type: "string", format: "date-time" },
                            activityDate: { type: "string", format: "date", nullable: true },
                            exercises: {
                                type: "array",
                                description: "Completed exercises containing completed sets only",
                                items: { type: "object" },
                            },
                            muscleGroups: {
                                type: "array",
                                items: { type: "object" },
                            },
                        },
                    },
                ],
            },
            Hydration: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    entryDate: { type: "string", format: "date" },
                    intakeMl: { type: "integer" },
                    goalMl: { type: "integer" },
                    progressPercent: { type: "integer", minimum: 0, maximum: 100 },
                    createdAt: { type: "string", format: "date-time" },
                    updatedAt: { type: "string", format: "date-time" },
                },
            },
            MuscleGroup: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    slug: { type: "string" },
                    parentSlug: { type: "string", nullable: true },
                    level: { type: "string", enum: ["primary", "secondary"] },
                },
            },
            CatalogExercise: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    slug: { type: "string" },
                    equipment: { type: "string" },
                    description: { type: "string", nullable: true },
                    instructions: { type: "string", nullable: true },
                    targets: {
                        type: "array",
                        items: {
                            type: "object",
                            properties: {
                                muscleGroupId: { type: "string", format: "uuid" },
                                percentage: { type: "number" },
                            },
                        },
                    },
                },
            },
            WorkoutSplit: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    title: { type: "string" },
                    description: { type: "string", nullable: true },
                    exercises: {
                        type: "array",
                        items: { $ref: "#/components/schemas/WorkoutExercise" },
                    },
                },
            },
            WorkoutExercise: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    title: { type: "string" },
                    targetMuscle: { type: "string", nullable: true },
                    orderIndex: { type: "integer" },
                    exerciseCatalogId: { type: "string", format: "uuid", nullable: true },
                    sets: {
                        type: "array",
                        items: { $ref: "#/components/schemas/WorkoutSet" },
                    },
                },
            },
            WorkoutSet: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    setNumber: { type: "integer" },
                    reps: { type: "integer" },
                    weight: { type: "number" },
                },
            },
            WorkoutSession: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    splitId: { type: "string", format: "uuid", nullable: true },
                    status: { type: "string", enum: ["active", "completed", "cancelled"] },
                    notes: { type: "string", nullable: true },
                    durationMinutes: { type: "integer", nullable: true },
                    caloriesBurned: { type: "number", nullable: true },
                    startedAt: { type: "string", format: "date-time" },
                    finishedAt: { type: "string", format: "date-time", nullable: true },
                },
            },
            WorkoutDailySummary: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    date: { type: "string", format: "date" },
                    totalSessions: { type: "integer" },
                    totalDurationMinutes: { type: "integer" },
                    totalCaloriesBurned: { type: "number" },
                    totalSets: { type: "integer" },
                    totalReps: { type: "integer" },
                    totalVolume: { type: "number" },
                },
            },
            Food: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    name: { type: "string" },
                    brandname: { type: "string", nullable: true },
                    barcode: { type: "string", nullable: true },
                    foodCategory: {
                        type: "string",
                        enum: ["fruits", "vegetables", "meat", "dairy", "grains", "beverages", "snacks", "sweets", "fast_food", "other"],
                    },
                    source: { type: "string", enum: ["admin", "user", "open_food_facts"] },
                    verification: { type: "string", enum: ["verified", "pending", "rejected"] },
                    isVerified: { type: "boolean" },
                    visibility: { type: "string", enum: ["public", "private"] },
                    nutrients: { type: "object", description: "Macro/micro nutrient data" },
                    servingUnit: { type: "string" },
                    servingSize: { type: "number" },
                },
            },
            DiaryEntry: {
                type: "object",
                properties: {
                    id: { type: "string", format: "uuid" },
                    foodId: { type: "string", format: "uuid", nullable: true },
                    name: { type: "string" },
                    mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
                    diaryDate: { type: "string", format: "date" },
                    quantity: { type: "number" },
                    unit: { type: "string" },
                    calories: { type: "number" },
                    proteinGrams: { type: "number" },
                    carbsGrams: { type: "number" },
                    fatGrams: { type: "number" },
                    createdAt: { type: "string", format: "date-time" },
                },
            },
            Shop: {
                type: "object",
                properties: {
                    coins: { type: "integer" },
                    membership: {
                        type: "object",
                        properties: {
                            planId: { type: "string" },
                            expiresAt: { type: "string", format: "date-time", nullable: true },
                        },
                    },
                    banners: { type: "array", items: { type: "string" } },
                },
            },
        },
        parameters: {
            RangeQuery: {
                name: "range",
                in: "query",
                schema: { type: "string", enum: ["week", "month", "3months", "year", "all"], default: "week" },
            },
        },
    },
    security: [{ bearerAuth: [] }],
    paths: {
        // ── System ──────────────────────────────────────────────────────────
        "/health": {
            get: {
                tags: ["System"],
                summary: "Health check",
                security: [],
                responses: {
                    200: {
                        description: "Server is up",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        status: { type: "string", example: "ok" },
                                        uptimeSeconds: { type: "integer" },
                                        timestamp: { type: "string", format: "date-time" },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },

        // ── Auth ─────────────────────────────────────────────────────────────
        "/": {
            get: {
                tags: ["System"],
                summary: "Server root",
                security: [],
                responses: {
                    200: {
                        description: "Server greeting",
                        content: {
                            "text/html": {
                                schema: { type: "string", example: "Server is Running" },
                            },
                        },
                    },
                },
            },
        },
        "/auth/signup/send-otp": {
            post: {
                tags: ["Auth"],
                summary: "Send a signup email-verification OTP",
                description: "Generates a 6-digit OTP, stores it (expires in **5 minutes**), and emails it to the address via Resend. Must be called before `POST /signup`, which now requires the code. Returns 409 if the email is already registered.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email"],
                                properties: {
                                    email: { type: "string", format: "email" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Verification code sent", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessMessage" } } } },
                    400: { description: "Email is required", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    409: { description: "Email already in use", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Email service not configured / internal error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    502: { description: "Couldn't send the verification email", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/signup": {
            post: {
                tags: ["Auth"],
                summary: "Create a new account",
                description: "Requires a valid `otp` from `POST /auth/signup/send-otp`. The code is single-use and consumed on success.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["username", "email", "password", "otp"],
                                properties: {
                                    username: { type: "string", minLength: 5, maxLength: 50 },
                                    email: { type: "string", format: "email" },
                                    password: { type: "string", minLength: 8 },
                                    otp: { type: "string", minLength: 6, maxLength: 6, example: "482910", description: "6-digit code from /auth/signup/send-otp" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Account created", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
                    400: { description: "Missing, invalid or expired verification code", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    409: { description: "Email already in use", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/login": {
            post: {
                tags: ["Auth"],
                summary: "Log in",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email", "password"],
                                properties: {
                                    email: { type: "string", format: "email" },
                                    password: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login successful", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
                    401: { description: "Invalid credentials", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/auth/refresh": {
            post: {
                tags: ["Auth"],
                summary: "Refresh access token",
                description: "Exchanges a valid refresh token for a fresh access token. The response also includes a new refresh token and the legacy `token` alias for older clients.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["refreshToken"],
                                properties: {
                                    refreshToken: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Token refreshed", content: { "application/json": { schema: { $ref: "#/components/schemas/RefreshResponse" } } } },
                    400: { description: "Missing refresh token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    401: { description: "Invalid or expired refresh token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },

        "/auth/google": {
            post: {
                tags: ["Auth"],
                summary: "Sign in with Google",
                description: "Accepts either an **idToken** (from `@react-native-google-signin/google-signin` or web) or an **accessToken** (from `expo-auth-session`). Creates a new account automatically if the email has never been seen before, otherwise links to an existing account.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    idToken: { type: "string", description: "Google ID token - use with native Google Sign-In" },
                                    accessToken: { type: "string", description: "Google OAuth access token - use with expo-auth-session" },
                                },
                                oneOf: [
                                    { required: ["idToken"] },
                                    { required: ["accessToken"] },
                                ],
                            },
                            examples: {
                                nativeSignIn: {
                                    summary: "Native Google Sign-In (idToken)",
                                    value: { idToken: "eyJhbGci..." },
                                },
                                expoAuthSession: {
                                    summary: "expo-auth-session (accessToken)",
                                    value: { accessToken: "ya29.a0..." },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login successful", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
                    400: { description: "Missing token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    401: { description: "Invalid Google token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Google login failed", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/auth/google/start": {
            get: {
                tags: ["Auth"],
                summary: "Start browser-based Google OAuth",
                description: "Redirects the user to Google's OAuth consent page. The signed state stores the app return URL.",
                security: [],
                parameters: [
                    { name: "return_url", in: "query", required: true, schema: { type: "string" }, description: "Exact allowlisted callback, for example aurax://auth/google/callback." },
                ],
                responses: {
                    302: { description: "Redirect to Google OAuth" },
                    400: { description: "Invalid or missing return_url" },
                    500: { description: "Google OAuth is not configured" },
                },
            },
        },
        "/auth/google/callback": {
            get: {
                tags: ["Auth"],
                summary: "Handle Google OAuth callback",
                description: "Exchanges the Google authorization code and returns a short-lived, single-use login code to the exact allowlisted callback. JWTs are never placed in the URL.",
                security: [],
                parameters: [
                    { name: "code", in: "query", schema: { type: "string" }, description: "Google authorization code" },
                    { name: "state", in: "query", required: true, schema: { type: "string" }, description: "Signed state from /auth/google/start" },
                    { name: "error", in: "query", schema: { type: "string" }, description: "Google OAuth error, when present" },
                ],
                responses: {
                    200: { description: "HTML bridge page that redirects to the app" },
                    400: { description: "Invalid or expired sign-in session" },
                },
            },
        },
        "/auth/google/exchange": {
            post: {
                tags: ["Auth"],
                summary: "Exchange a one-time Google login code",
                description: "Consumes the short-lived code returned by /auth/google/callback and issues Aura access and refresh tokens.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["code"],
                                properties: { code: { type: "string" } },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login successful", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
                    400: { description: "Invalid, expired, or already consumed code" },
                },
            },
        },
        "/auth/facebook": {
            post: {
                tags: ["Auth"],
                summary: "Sign in with Facebook",
                description: "Accepts a Facebook OAuth **accessToken** obtained from the Facebook SDK. Verifies it against the Graph API. Creates a new account if the user is new, otherwise links to an existing account by email.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["accessToken"],
                                properties: {
                                    accessToken: { type: "string", description: "Facebook OAuth access token" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Login successful", content: { "application/json": { schema: { $ref: "#/components/schemas/AuthResponse" } } } },
                    400: { description: "Missing token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    401: { description: "Invalid Facebook token", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Facebook login failed", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/auth/forgot-password": {
            post: {
                tags: ["Auth"],
                summary: "Request a password-reset OTP",
                description: "Sends a 6-digit OTP to the provided email. Always returns 200 to prevent email enumeration. OTP expires in **10 minutes**.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email"],
                                properties: {
                                    email: { type: "string", format: "email" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "OTP sent (or silently ignored if email not found)", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessMessage" } } } },
                    500: { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/auth/verify-otp": {
            post: {
                tags: ["Auth"],
                summary: "Verify password-reset OTP",
                description: "Validates the 6-digit OTP sent to the user's email. On success, returns a short-lived **resetToken** (JWT, 15 min) to be used in `POST /auth/reset-password`. The OTP is immediately invalidated after use.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["email", "otp"],
                                properties: {
                                    email: { type: "string", format: "email" },
                                    otp: { type: "string", minLength: 6, maxLength: 6, example: "482910" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "OTP verified - proceed to reset password",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean", example: true },
                                        resetToken: { type: "string", description: "Short-lived JWT (15 min) - pass this to /auth/reset-password" },
                                        message: { type: "string" },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid or expired OTP", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },
        "/auth/reset-password": {
            post: {
                tags: ["Auth"],
                summary: "Reset password using OTP reset token",
                description: "Sets a new password for the account. Requires the `resetToken` returned by `POST /auth/verify-otp`. The token is single-use and expires after 15 minutes.",
                security: [],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["resetToken", "newPassword"],
                                properties: {
                                    resetToken: { type: "string", description: "Token received from /auth/verify-otp" },
                                    newPassword: { type: "string", minLength: 8, description: "New password (min 8 characters)" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Password reset successfully", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessMessage" } } } },
                    400: { description: "Invalid / expired reset token or password too short", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                    500: { description: "Internal server error", content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } } },
                },
            },
        },

        // -- Leaderboard ----------
        "/leaderboard": {
            get: {
                tags: ["Leaderboard"],
                summary: "Get Aura leaderboards",
                description: "Returns the top 10 users and the authenticated user's position for the current UTC windows. Daily standings reset at 00:00 UTC, weekly standings reset Sunday at 00:00 UTC, and monthly standings reset on the 1st at 00:00 UTC. These windows do not reset a user's lifetime Aura. Each entry includes its equipped profile banner and frame.",
                responses: {
                    200: {
                        description: "Daily, weekly, and monthly leaderboard snapshots",
                    },
                    500: {
                        description: "Failed to fetch leaderboard",
                        content: { "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } } },
                    },
                },
            },
        },

        // -- Profile ----------
        "/profile/me": {
            get: {
                tags: ["Profile"],
                summary: "Get current user profile",
                description: "Returns user info, Aura, level, streaks, weekly task activity, and last 10 posts.",
                responses: {
                    200: {
                        description: "Profile data",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        profile: { $ref: "#/components/schemas/Profile" },
                                    },
                                },
                            },
                        },
                    },
                    404: { description: "User not found" },
                },
            },
            patch: {
                tags: ["Profile"],
                summary: "Update username and email",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["username", "email"],
                                properties: {
                                    username: { type: "string", minLength: 3, maxLength: 50 },
                                    email: { type: "string", format: "email", maxLength: 254 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Profile updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, user: { $ref: "#/components/schemas/AuthUser" } } } } } },
                    409: { description: "Email already in use" },
                },
            },
        },

        "/profile/me/privacy": {
            patch: {
                tags: ["Profile"],
                summary: "Update account privacy",
                description: "Private profiles only expose limited public profile fields to other users.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["isPrivate"],
                                properties: {
                                    isPrivate: { type: "boolean" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Privacy updated",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        message: { type: "string" },
                                        isPrivate: { type: "boolean" },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid privacy payload" },
                    404: { description: "User not found" },
                },
            },
        },
        "/profile/{userId}": {
            get: {
                tags: ["Profile"],
                summary: "Get another user's public profile",
                description: "Returns full public profile data unless the target account is private and the requester is not the owner.",
                parameters: [{ name: "userId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: {
                        description: "Public profile",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        profile: {
                                            allOf: [
                                                { $ref: "#/components/schemas/Profile" },
                                                {
                                                    type: "object",
                                                    properties: {
                                                        isAccessible: { type: "boolean" },
                                                        isOwnProfile: { type: "boolean" },
                                                        joinedAt: { type: "string", format: "date-time" },
                                                    },
                                                },
                                            ],
                                        },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid user id" },
                    404: { description: "User not found" },
                },
            },
        },
        "/profile/avatar": {
            post: {
                tags: ["Profile"],
                summary: "Upload and set the profile avatar",
                description: "Accepts a base64 image (jpeg/png/webp), uploads it to Cloudinary, and stores the URL. Body limit is 10mb.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["image"],
                                properties: {
                                    image: { type: "string", description: "Base64 image or data URL" },
                                    mimeType: { type: "string", maxLength: 100 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Avatar updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, profile: { $ref: "#/components/schemas/ProfileCustomization" } } } } } },
                    400: { description: "Invalid or unsupported image" },
                    503: { description: "Cloudinary is not configured" },
                },
            },
            delete: {
                tags: ["Profile"],
                summary: "Remove the profile avatar",
                description: "Removes the avatar from the profile and deletes its managed Cloudinary asset. The operation is safe to repeat when no avatar is set.",
                responses: {
                    200: { description: "Avatar removed", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, profile: { $ref: "#/components/schemas/ProfileCustomization" } } } } } },
                    503: { description: "Cloudinary deletion is not configured" },
                },
            },
        },
        "/profile/banner": {
            post: {
                tags: ["Profile"],
                summary: "Upload and set the profile banner",
                description: "Accepts a base64 image (jpeg/png/webp), uploads it to Cloudinary, and stores the URL. Body limit is 10mb.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["image"],
                                properties: {
                                    image: { type: "string", description: "Base64 image or data URL" },
                                    mimeType: { type: "string", maxLength: 100 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Banner updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, profile: { $ref: "#/components/schemas/ProfileCustomization" } } } } } },
                    400: { description: "Invalid or unsupported image" },
                    503: { description: "Cloudinary is not configured" },
                },
            },
        },
        "/profile/frame/equip": {
            post: {
                tags: ["Profile"],
                summary: "Equip or remove a profile frame",
                description: "Equips an owned frame. Send `frameId: null` to remove the active frame. Free frames are granted on equip; paid frames must be purchased first.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    frameId: { type: "string", format: "uuid", nullable: true },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Frame updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, profile: { $ref: "#/components/schemas/ProfileCustomization" } } } } } },
                    403: { description: "Frame not owned" },
                    404: { description: "Frame or user not found" },
                },
            },
        },
        // -- Tasks ----------
        "/tasks/get-tasks": {
            get: {
                tags: ["Tasks"],
                summary: "List tasks for the current user",
                responses: {
                    200: {
                        description: "Task list",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        tasks: { type: "array", items: { $ref: "#/components/schemas/Task" } },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/tasks/add-task": {
            post: {
                tags: ["Tasks"],
                summary: "Create a task",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title"],
                                properties: {
                                    title: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Task created" },
                },
            },
        },
        "/tasks/edit-task/{id}": {
            put: {
                tags: ["Tasks"],
                summary: "Edit task title",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title"],
                                properties: {
                                    title: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Task updated" } },
            },
        },
        "/tasks/update-task/{id}": {
            put: {
                tags: ["Tasks"],
                summary: "Toggle task completion (awards / deducts 5 Aura)",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["status"],
                                properties: { status: { type: "boolean" } },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Task status updated and Aura adjusted" },
                    404: { description: "Task not found" },
                },
            },
        },
        "/tasks/delete-task/{id}": {
            delete: {
                tags: ["Tasks"],
                summary: "Delete a task",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Task deleted" }, 404: { description: "Not found" } },
            },
        },
        "/tasks/reset-daily": {
            post: {
                tags: ["Tasks"],
                summary: "Reset all tasks to incomplete for a new day",
                description: "Sets status = false on all user tasks. Does not affect Aura or streaks.",
                responses: { 200: { description: "Tasks reset" } },
            },
        },

        // -- Posts ----------
        "/posts/get-posts": {
            get: {
                tags: ["Posts"],
                summary: "Fetch community feed (ranked, cursor-paginated)",
                parameters: [
                    { name: "limit", in: "query", schema: { type: "integer", default: 20, maximum: 100 } },
                    { name: "cursor", in: "query", description: "Decay score cursor from previous page", schema: { type: "number" } },
                ],
                responses: {
                    200: {
                        description: "Paginated posts",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        posts: { type: "array", items: { $ref: "#/components/schemas/Post" } },
                                        nextCursor: { type: "number", nullable: true },
                                        hasNextPage: { type: "boolean" },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/posts/my-posts": {
            get: {
                tags: ["Posts"],
                summary: "List posts created by the current user",
                responses: {
                    200: {
                        description: "User posts",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, posts: { type: "array", items: { $ref: "#/components/schemas/Post" } } } } } },
                    },
                },
            },
        },
        "/posts/{postId}/comments": {
            get: {
                tags: ["Posts"],
                summary: "List comments on a visible post",
                description: "Returns newest comments first with an opaque stable cursor. Private-post visibility rules are enforced.",
                parameters: [
                    { name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "limit", in: "query", schema: { type: "integer", default: 20, maximum: 50 } },
                    { name: "cursor", in: "query", schema: { type: "string" } },
                ],
                responses: {
                    200: {
                        description: "Paginated comments",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        comments: { type: "array", items: { $ref: "#/components/schemas/PostComment" } },
                                        commentsCount: { type: "integer", minimum: 0 },
                                        nextCursor: { type: "string", nullable: true },
                                        hasNextPage: { type: "boolean" },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid post id or cursor" },
                    404: { description: "Post is missing or not visible" },
                },
            },
            post: {
                tags: ["Posts"],
                summary: "Add a comment",
                parameters: [
                    { name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                ],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["content"],
                                properties: {
                                    content: { type: "string", minLength: 1, maxLength: 500 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Comment added" },
                    400: { description: "Invalid comment" },
                    404: { description: "Post is missing or not visible" },
                    429: { description: "Comment rate limit reached" },
                },
            },
        },
        "/posts/{postId}/comments/{commentId}": {
            patch: {
                tags: ["Posts"],
                summary: "Edit your own comment",
                parameters: [
                    { name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "commentId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                ],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["content"],
                                properties: {
                                    content: { type: "string", minLength: 1, maxLength: 500 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Comment updated" },
                    403: { description: "Only the comment author can edit it" },
                    404: { description: "Comment not found" },
                },
            },
            delete: {
                tags: ["Posts"],
                summary: "Delete a comment",
                description: "Allowed for the comment author, post owner, or an admin.",
                parameters: [
                    { name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "commentId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                ],
                responses: {
                    200: { description: "Comment deleted" },
                    403: { description: "Not allowed to delete this comment" },
                    404: { description: "Comment not found" },
                },
            },
        },
        "/posts/add-post": {
            post: {
                tags: ["Posts"],
                summary: "Create a post",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title", "description"],
                                properties: {
                                    title: { type: "string" },
                                    description: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Post created" },
                    409: { description: "Duplicate post title" },
                },
            },
        },
        "/posts/share-workout": {
            post: {
                tags: ["Posts"],
                summary: "Share a completed workout to the feed",
                description: "Metrics and the expanded log are copied from the owned completed server-side session. Retrying an already shared session returns its existing post.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["sessionId"],
                                properties: {
                                    sessionId: { type: "string", format: "uuid" },
                                    caption: { type: "string", maxLength: 500 },
                                    image: { type: "string", description: "Optional base64 image" },
                                    mimeType: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Workout shared" },
                    200: { description: "Workout was already shared; existing post returned" },
                    400: { description: "Invalid input or no completed set" },
                    404: { description: "Owned completed workout session not found" },
                },
            },
        },
        "/posts/workout/{postId}/caption": {
            patch: {
                tags: ["Posts"],
                summary: "Edit a workout post caption",
                description: "Owner-only. Empty text restores the generated caption; workout metrics and tag remain immutable.",
                parameters: [{ name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["caption"],
                                properties: { caption: { type: "string", maxLength: 500 } },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Caption updated" },
                    400: { description: "Invalid caption or non-workout post" },
                    404: { description: "Owned post not found" },
                },
            },
        },
        "/posts/{postId}/workout-details": {
            get: {
                tags: ["Posts"],
                summary: "Get a workout post's frozen completed log",
                parameters: [{ name: "postId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: {
                        description: "Frozen workout details",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        workout: { $ref: "#/components/schemas/SharedWorkout" },
                                    },
                                },
                            },
                        },
                    },
                    404: { description: "Post not found" },
                },
            },
        },
        "/posts/edit-post/{id}": {
            put: {
                tags: ["Posts"],
                summary: "Edit a post",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title", "description"],
                                properties: {
                                    title: { type: "string" },
                                    description: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Post updated" },
                    404: { description: "Post not found" },
                    409: { description: "Duplicate title" },
                },
            },
        },
        "/posts/vote/{id}": {
            put: {
                tags: ["Posts"],
                summary: "Toggle vote on a post (also awards / deducts 2 Aura from the author)",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: {
                        description: "Vote toggled",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        message: { type: "string" },
                                        userVoted: { type: "boolean" },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/posts/delete-post/{id}": {
            delete: {
                tags: ["Posts"],
                summary: "Delete a post",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Post deleted" }, 404: { description: "Not found" } },
            },
        },

        // -- Hydration ----------
        "/hydration": {
            get: {
                tags: ["Hydration"],
                summary: "Get today's hydration entry (auto-created if missing)",
                responses: {
                    200: {
                        description: "Today's hydration",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, hydration: { $ref: "#/components/schemas/Hydration" } } } } },
                    },
                },
            },
        },
        "/hydration/add": {
            put: {
                tags: ["Hydration"],
                summary: "Add 200 ml to today's intake",
                responses: { 200: { description: "Intake updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, hydration: { $ref: "#/components/schemas/Hydration" } } } } } } },
            },
        },
        "/hydration/remove": {
            put: {
                tags: ["Hydration"],
                summary: "Remove 200 ml from today's intake (floor 0)",
                responses: { 200: { description: "Intake updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, hydration: { $ref: "#/components/schemas/Hydration" } } } } } } },
            },
        },
        "/hydration/update": {
            put: {
                tags: ["Hydration"],
                summary: "Increment or decrement intake by 200 ml",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["action"],
                                properties: {
                                    action: { type: "string", enum: ["increment", "increase", "add", "decrement", "decrease", "remove"] },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Intake updated" } },
            },
        },
        "/hydration/goal": {
            put: {
                tags: ["Hydration"],
                summary: "Set today's water goal",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["goalMl"],
                                properties: { goalMl: { type: "integer", minimum: 0 } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Goal updated" } },
            },
        },

        // -- Workouts - Muscles ----------
        "/workouts/muscles": {
            get: {
                tags: ["Workouts - Muscles"],
                summary: "Get all muscle groups (nested tree)",
                responses: {
                    200: {
                        description: "Muscle groups",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        muscleGroups: { type: "array", items: { $ref: "#/components/schemas/MuscleGroup" } },
                                        muscles: { type: "array", description: "Parent muscles with nested children", items: { allOf: [{ $ref: "#/components/schemas/MuscleGroup" }, { type: "object", properties: { children: { type: "array", items: { $ref: "#/components/schemas/MuscleGroup" } } } }] } },
                                    },
                                },
                            },
                        },
                    },
                },
            },
            post: {
                tags: ["Workouts - Muscles"],
                summary: "Create a muscle group (admin only)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name", "slug", "level"],
                                properties: {
                                    name: { type: "string" },
                                    slug: { type: "string" },
                                    parentSlug: { type: "string" },
                                    level: { type: "string", enum: ["primary", "secondary"] },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Muscle group created" },
                    409: { description: "Slug already exists" },
                },
            },
        },

        // -- Workouts - Catalog ----------
        "/workouts/exercises/catalog": {
            get: {
                tags: ["Workouts - Catalog"],
                summary: "List all catalog exercises with muscle targets",
                responses: {
                    200: {
                        description: "Exercise catalog",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, exercises: { type: "array", items: { $ref: "#/components/schemas/CatalogExercise" } } } } } },
                    },
                },
            },
            post: {
                tags: ["Workouts - Catalog"],
                summary: "Add exercise to catalog (admin only)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name", "slug", "equipment"],
                                properties: {
                                    name: { type: "string" },
                                    slug: { type: "string" },
                                    equipment: { type: "string" },
                                    description: { type: "string" },
                                    instructions: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Exercise created" }, 409: { description: "Slug already exists" } },
            },
        },
        "/workouts/exercises/catalog/{exerciseId}": {
            get: {
                tags: ["Workouts - Catalog"],
                summary: "Get a catalog exercise by ID",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Exercise", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, exercise: { $ref: "#/components/schemas/CatalogExercise" } } } } } }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Workouts - Catalog"],
                summary: "Update a catalog exercise (admin only)",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    name: { type: "string" },
                                    slug: { type: "string" },
                                    equipment: { type: "string" },
                                    description: { type: "string" },
                                    instructions: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Exercise updated" }, 404: { description: "Not found" } },
            },
            delete: {
                tags: ["Workouts - Catalog"],
                summary: "Delete a catalog exercise (admin only)",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" }, 404: { description: "Not found" } },
            },
        },
        "/workouts/exercises/catalog/{exerciseId}/muscle-targets": {
            post: {
                tags: ["Workouts - Catalog"],
                summary: "Set muscle targets for a catalog exercise (admin only, replaces existing)",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["targets"],
                                properties: {
                                    targets: {
                                        type: "array",
                                        items: {
                                            type: "object",
                                            required: ["muscleGroupId", "percentage"],
                                            properties: {
                                                muscleGroupId: { type: "string", format: "uuid" },
                                                percentage: { type: "number", minimum: 0, maximum: 100 },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Targets saved" }, 404: { description: "Exercise or muscle group not found" } },
            },
        },

        // -- Workouts - Splits ----------
        "/workouts/splits": {
            get: {
                tags: ["Workouts - Splits"],
                summary: "List user's workout splits (with exercises and sets)",
                responses: {
                    200: {
                        description: "Splits",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, splits: { type: "array", items: { $ref: "#/components/schemas/WorkoutSplit" } } } } } },
                    },
                },
            },
            post: {
                tags: ["Workouts - Splits"],
                summary: "Create a workout split",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title"],
                                properties: {
                                    title: { type: "string" },
                                    description: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Split created", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, split: { $ref: "#/components/schemas/WorkoutSplit" }, splitId: { type: "string", format: "uuid" } } } } } } },
            },
        },
        "/workouts/splits/{splitId}": {
            get: {
                tags: ["Workouts - Splits"],
                summary: "Get a single workout split",
                parameters: [{ name: "splitId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Split detail" }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Workouts - Splits"],
                summary: "Update a workout split",
                parameters: [{ name: "splitId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", properties: { title: { type: "string" }, description: { type: "string" } } } } },
                },
                responses: { 200: { description: "Split updated" } },
            },
            delete: {
                tags: ["Workouts - Splits"],
                summary: "Delete a workout split",
                parameters: [{ name: "splitId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" } },
            },
        },
        "/workouts/splits/{splitId}/exercises": {
            post: {
                tags: ["Workouts - Splits"],
                summary: "Add an exercise to a split",
                parameters: [{ name: "splitId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title", "orderIndex"],
                                properties: {
                                    title: { type: "string" },
                                    targetMuscle: { type: "string" },
                                    orderIndex: { type: "integer" },
                                    exerciseCatalogId: { type: "string", format: "uuid", description: "Link to catalog exercise (optional)" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Exercise added" } },
            },
        },
        "/workouts/exercises/{exerciseId}": {
            get: {
                tags: ["Workouts - Splits"],
                summary: "Get a workout exercise with planned sets",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Exercise with sets" }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Workouts - Splits"],
                summary: "Update a workout exercise",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    title: { type: "string" },
                                    targetMuscle: { type: "string" },
                                    orderIndex: { type: "integer" },
                                    exerciseCatalogId: { type: "string", format: "uuid" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Exercise updated" } },
            },
            delete: {
                tags: ["Workouts - Splits"],
                summary: "Delete a workout exercise",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" } },
            },
        },
        "/workouts/exercises/{exerciseId}/sets": {
            post: {
                tags: ["Workouts - Splits"],
                summary: "Add a planned set to an exercise",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["setNumber", "reps", "weight"],
                                properties: {
                                    setNumber: { type: "integer" },
                                    reps: { type: "integer" },
                                    weight: { type: "number" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Set created" } },
            },
        },
        "/workouts/sets/{setId}": {
            get: {
                tags: ["Workouts - Splits"],
                summary: "Get a planned set",
                parameters: [{ name: "setId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Set" }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Workouts - Splits"],
                summary: "Update a planned set",
                parameters: [{ name: "setId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", properties: { setNumber: { type: "integer" }, reps: { type: "integer" }, weight: { type: "number" } } } } },
                },
                responses: { 200: { description: "Set updated" } },
            },
            delete: {
                tags: ["Workouts - Splits"],
                summary: "Delete a planned set",
                parameters: [{ name: "setId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" } },
            },
        },

        // -- Workouts - Sessions ----------
        "/workouts/sessions": {
            get: {
                tags: ["Workouts - Sessions"],
                summary: "List all sessions (all statuses)",
                responses: {
                    200: {
                        description: "Sessions",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, sessions: { type: "array", items: { $ref: "#/components/schemas/WorkoutSession" } } } } } },
                    },
                },
            },
        },
        "/workouts/sessions/history": {
            get: {
                tags: ["Workouts - Sessions"],
                summary: "List completed sessions with full exercise detail",
                responses: { 200: { description: "Completed session history" } },
            },
        },
        "/workouts/sessions/start": {
            post: {
                tags: ["Workouts - Sessions"],
                summary: "Start a new workout session",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["splitId"],
                                properties: {
                                    splitId: { type: "string", format: "uuid" },
                                    notes: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Session started", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, session: { $ref: "#/components/schemas/WorkoutSession" } } } } } } },
            },
        },
        "/workouts/sessions/{sessionId}": {
            get: {
                tags: ["Workouts - Sessions"],
                summary: "Get a single workout session",
                parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Session" }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Workouts - Sessions"],
                summary: "Update session notes / status / duration",
                parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    status: { type: "string", enum: ["active", "completed", "cancelled"] },
                                    notes: { type: "string" },
                                    durationMinutes: { type: "integer" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Session updated" } },
            },
            delete: {
                tags: ["Workouts - Sessions"],
                summary: "Delete a session (reverses daily summary stats)",
                parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" } },
            },
        },
        "/workouts/sessions/{sessionId}/cancel": {
            put: {
                tags: ["Workouts - Sessions"],
                summary: "Cancel an active session",
                parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Session cancelled" }, 409: { description: "Session is not active" } },
            },
        },
        "/workouts/sessions/{sessionId}/finish": {
            post: {
                tags: ["Workouts - Sessions"],
                summary: "Finish a session - saves sets, computes muscle impacts and daily summaries",
                parameters: [{ name: "sessionId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["durationMinutes", "exercises"],
                                properties: {
                                    durationMinutes: { type: "integer" },
                                    notes: { type: "string" },
                                    caloriesBurned: { type: "number", description: "Optional override; estimated automatically if omitted" },
                                    exercises: {
                                        type: "array",
                                        items: {
                                            type: "object",
                                            properties: {
                                                exerciseCatalogId: { type: "string", format: "uuid" },
                                                workoutExerciseId: { type: "string", format: "uuid" },
                                                nameSnapshot: { type: "string" },
                                                orderIndex: { type: "integer" },
                                                sets: {
                                                    type: "array",
                                                    items: {
                                                        type: "object",
                                                        properties: {
                                                            setNumber: { type: "integer" },
                                                            reps: { type: "integer" },
                                                            weight: { type: "number" },
                                                            isCompleted: { type: "boolean" },
                                                        },
                                                    },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Session finished" }, 409: { description: "Session is not active" } },
            },
        },

        // -- Workouts - Summaries ----------
        "/workouts/muscle-summary": {
            get: {
                tags: ["Workouts - Summaries"],
                summary: "Aggregated muscle volume by range",
                parameters: [{ $ref: "#/components/parameters/RangeQuery" }],
                responses: {
                    200: {
                        description: "Muscle summary",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        range: { type: "string" },
                                        totalVolume: { type: "number" },
                                        muscles: { type: "array", items: { type: "object", properties: { name: { type: "string" }, sets: { type: "number" }, reps: { type: "number" }, volume: { type: "number" }, percentage: { type: "integer" } } } },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/workouts/daily-summary": {
            get: {
                tags: ["Workouts - Summaries"],
                summary: "Daily workout summaries by range",
                parameters: [{ $ref: "#/components/parameters/RangeQuery" }],
                responses: { 200: { description: "Daily summaries", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, summaries: { type: "array", items: { $ref: "#/components/schemas/WorkoutDailySummary" } } } } } } } },
            },
        },
        "/workouts/profile-summary": {
            get: {
                tags: ["Workouts - Summaries"],
                summary: "Lifetime, monthly, weekly and today workout totals plus last session",
                responses: {
                    200: {
                        description: "Profile summary",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        todayTotal: { type: "object" },
                                        thisWeekTotal: { type: "object" },
                                        thisMonthTotal: { type: "object" },
                                        lifetimeTotal: { type: "object" },
                                        totalSessions: { type: "integer" },
                                        totalVolume: { type: "number" },
                                        totalSets: { type: "integer" },
                                        totalReps: { type: "integer" },
                                        totalDuration: { type: "integer" },
                                        lastWorkout: { $ref: "#/components/schemas/WorkoutSession" },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },

        // -- Food ----------
        "/foods": {
            get: {
                tags: ["Food"],
                summary: "Search food database (own foods + verified public foods)",
                parameters: [
                    { name: "q", in: "query", schema: { type: "string", maxLength: 100 } },
                    { name: "category", in: "query", schema: { type: "string", enum: ["fruits", "vegetables", "meat", "dairy", "grains", "beverages", "snacks", "sweets", "fast_food", "other"] } },
                    { name: "limit", in: "query", schema: { type: "integer", default: 30, maximum: 100 } },
                ],
                responses: {
                    200: {
                        description: "Food list",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, foods: { type: "array", items: { $ref: "#/components/schemas/Food" } } } } } },
                    },
                },
            },
        },
        "/foods/add-food-data": {
            post: {
                tags: ["Food"],
                summary: "Submit a new food. Admins get it verified immediately; users get 'pending'.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name", "foodCategory", "visibility", "nutrients", "servingUnit", "servingSize"],
                                properties: {
                                    name: { type: "string" },
                                    brandname: { type: "string" },
                                    barcode: { type: "string" },
                                    foodCategory: { type: "string", enum: ["fruits", "vegetables", "meat", "dairy", "grains", "beverages", "snacks", "sweets", "fast_food", "other"] },
                                    visibility: { type: "string", enum: ["public", "private"] },
                                    nutrients: { type: "object", description: "{ macro: { calories, protein, carbs, fat }, micro: {...} }" },
                                    servingUnit: { type: "string" },
                                    servingSize: { type: "number" },
                                    servingOptions: { type: "array", items: { type: "object" } },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Food created" },
                    409: { description: "Duplicate food" },
                },
            },
        },
        "/foods/my-submissions": {
            get: {
                tags: ["Food"],
                summary: "List all foods submitted by the current user",
                responses: { 200: { description: "Submissions", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, contributionCount: { type: "integer", description: "Number of manually created user food submissions" }, foods: { type: "array", items: { $ref: "#/components/schemas/Food" } } } } } } } },
            },
        },
        "/foods/{foodId}": {
            get: {
                tags: ["Food"],
                summary: "Get a food by ID",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Food detail" }, 404: { description: "Not found" } },
            },
            put: {
                tags: ["Food"],
                summary: "Update a food (owner or admin)",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", properties: { name: { type: "string" }, brandname: { type: "string" }, barcode: { type: "string" }, foodCategory: { type: "string" }, visibility: { type: "string" }, nutrients: { type: "object" }, servingUnit: { type: "string" }, servingSize: { type: "number" }, servingOptions: { type: "array" } } } } },
                },
                responses: { 200: { description: "Updated" }, 403: { description: "Not your food" } },
            },
            delete: {
                tags: ["Food"],
                summary: "Delete a food (owner or admin)",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" }, 403: { description: "Forbidden" } },
            },
        },

        // -- Food Diary ----------
        "/foods/admin": {
            get: {
                tags: ["Food Admin"],
                summary: "List foods for admin review",
                parameters: [
                    { name: "q", in: "query", schema: { type: "string", maxLength: 100 } },
                    { name: "verification", in: "query", schema: { type: "string", enum: ["verified", "rejected", "pending"] } },
                    { name: "limit", in: "query", schema: { type: "integer", default: 100, maximum: 200 } },
                ],
                responses: {
                    200: {
                        description: "Foods with submitter details",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        foods: {
                                            type: "array",
                                            items: {
                                                type: "object",
                                                properties: {
                                                    food: { $ref: "#/components/schemas/Food" },
                                                    submittedBy: { $ref: "#/components/schemas/AuthUser" },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                    403: { description: "Admin access required" },
                },
            },
        },
        "/foods/admin/pending": {
            get: {
                tags: ["Food Admin"],
                summary: "List pending food submissions",
                responses: {
                    200: { description: "Pending foods with submitter details" },
                    403: { description: "Admin access required" },
                },
            },
        },
        "/foods/admin/{foodId}/verification": {
            patch: {
                tags: ["Food Admin"],
                summary: "Update food verification status",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["verification"],
                                properties: {
                                    verification: { type: "string", enum: ["verified", "rejected"] },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Verification updated",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        message: { type: "string" },
                                        xpAwarded: { type: "integer", example: 15 },
                                        food: { $ref: "#/components/schemas/Food" },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid verification status or id" },
                    403: { description: "Admin access required" },
                    404: { description: "Food not found" },
                },
            },
        },
        "/foods/admin/{foodId}/approve": {
            post: {
                tags: ["Food Admin"],
                summary: "Approve a food submission",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: { description: "Food verified; creator may receive Aura" },
                    403: { description: "Admin access required" },
                    404: { description: "Food not found" },
                },
            },
        },
        "/foods/admin/{foodId}/reject": {
            post: {
                tags: ["Food Admin"],
                summary: "Reject a food submission",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: { description: "Food rejected" },
                    403: { description: "Admin access required" },
                    404: { description: "Food not found" },
                },
            },
        },
        "/foods/admin/{foodId}": {
            patch: {
                tags: ["Food Admin"],
                summary: "Update any food as admin",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    name: { type: "string" },
                                    brandname: { type: "string", nullable: true },
                                    foodCategory: { type: "string", nullable: true },
                                    servingSize: { oneOf: [{ type: "number" }, { type: "string" }] },
                                    servingUnit: { type: "string" },
                                    nutrients: {
                                        type: "object",
                                        properties: {
                                            macro: {
                                                type: "object",
                                                properties: {
                                                    calories: { type: "number", minimum: 0 },
                                                    protein: { type: "number", minimum: 0 },
                                                    carbs: { type: "number", minimum: 0 },
                                                    fat: { type: "number", minimum: 0 },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Food updated" },
                    400: { description: "Invalid input" },
                    403: { description: "Admin access required" },
                    404: { description: "Food not found" },
                },
            },
            delete: {
                tags: ["Food Admin"],
                summary: "Delete any food as admin",
                parameters: [{ name: "foodId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: { description: "Food deleted" },
                    403: { description: "Admin access required" },
                    404: { description: "Food not found" },
                },
            },
        },
        "/food/diary/search": {
            get: {
                tags: ["Food Diary"],
                summary: "Search foods to add to diary (Open Food Facts + local DB)",
                parameters: [{ name: "query", in: "query", required: true, schema: { type: "string", minLength: 2 } }],
                responses: { 200: { description: "Matching foods" } },
            },
        },
        "/food/diary/add-selected": {
            post: {
                tags: ["Food Diary"],
                summary: "Add a selected food search result to the diary",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["food", "mealType", "diaryDate"],
                                properties: {
                                    food: {
                                        oneOf: [
                                            { type: "object", properties: { source: { type: "string", enum: ["open_food_facts"] }, id: { type: "string" } } },
                                            { type: "object", properties: { source: { type: "string", enum: ["food_storage"] }, id: { type: "string", format: "uuid" } } },
                                        ],
                                    },
                                    quantity: { type: "number" },
                                    servingSize: { type: "number" },
                                    servingUnit: { type: "string" },
                                    servingOptionId: { type: "string", format: "uuid" },
                                    mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
                                    diaryDate: { type: "string", format: "date" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Food added to diary" } },
            },
        },
        "/food/diary/search-add": {
            post: {
                tags: ["Food Diary"],
                summary: "Search for a food by name and immediately add it to the diary",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["query", "servingUnit", "mealType"],
                                properties: {
                                    query: { type: "string" },
                                    quantity: { type: "number" },
                                    servingSize: { type: "number" },
                                    servingUnit: { type: "string" },
                                    servingOptionId: { type: "string", format: "uuid" },
                                    mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
                                    diaryDate: { type: "string", format: "date" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Food found and added to diary" } },
            },
        },
        "/food/barcode/{barcode}": {
            get: {
                tags: ["Food Diary"],
                summary: "Look up a food by barcode (local DB first, then Open Food Facts)",
                parameters: [{ name: "barcode", in: "path", required: true, schema: { type: "string" } }],
                responses: {
                    200: { description: "Food found" },
                    404: { description: "Not found - client should offer custom food creation", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, shouldCreateCustomFood: { type: "boolean" } } } } } },
                },
            },
        },
        "/food/meal-scan": {
            post: {
                tags: ["Meal Scan"],
                summary: "Scan a meal photo",
                description: "Authenticated users can submit a base64 image for AI nutrition analysis. The role-based daily scan limit is enforced server-side.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["image"],
                                properties: {
                                    image: { type: "string", description: "Base64 image payload, optionally as a data URL" },
                                    mimeType: { type: "string", maxLength: 100, example: "image/jpeg" },
                                    imageUrl: { type: "string", format: "uri", maxLength: 2048 },
                                    userHint: {
                                        type: "string",
                                        maxLength: 500,
                                        description: "Optional user context to clarify ingredients, quantity, serving size, or preparation",
                                        example: "2 rotis, dal, paneer, homemade",
                                    },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: {
                        description: "Meal scanned",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        message: { type: "string" },
                                        data: {
                                            type: "object",
                                            properties: {
                                                scanId: { type: "string", format: "uuid" },
                                                status: { type: "string" },
                                                provider: { type: "string" },
                                                result: { type: "object" },
                                                usage: { type: "object" },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                    400: { description: "Invalid meal scan request" },
                    403: { description: "Premium or admin role required" },
                    429: { description: "Daily meal scan limit reached" },
                    502: { description: "Meal scan provider failed" },
                },
            },
        },
        "/food/meal-scan/usage": {
            get: {
                tags: ["Meal Scan"],
                summary: "Get today's meal scan usage",
                responses: {
                    200: { description: "Daily scan usage" },
                    403: { description: "Premium or admin role required" },
                },
            },
        },
        "/food/meal-scan/history": {
            get: {
                tags: ["Meal Scan"],
                summary: "List meal scan history",
                responses: {
                    200: { description: "Meal scan history" },
                    403: { description: "Premium or admin role required" },
                },
            },
        },
        "/foods/diary": {
            get: {
                tags: ["Food Diary"],
                summary: "Get diary entries for a date",
                parameters: [{ name: "date", in: "query", schema: { type: "string", format: "date" }, description: "Defaults to today" }],
                responses: { 200: { description: "Diary entries grouped by meal type" } },
            },
            post: {
                tags: ["Food Diary"],
                summary: "Add a diary entry directly (manual entry)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["foodId", "mealType", "diaryDate", "quantity", "unit"],
                                properties: {
                                    foodId: { type: "string", format: "uuid" },
                                    mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] },
                                    diaryDate: { type: "string", format: "date" },
                                    quantity: { type: "number" },
                                    unit: { type: "string" },
                                    servingOptionId: { type: "string", format: "uuid" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Entry added" } },
            },
        },
        "/foods/diary/{diaryId}": {
            put: {
                tags: ["Food Diary"],
                summary: "Update a diary entry (quantity / unit / meal type)",
                parameters: [{ name: "diaryId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", properties: { quantity: { type: "number" }, unit: { type: "string" }, mealType: { type: "string" }, servingOptionId: { type: "string", format: "uuid" } } } } },
                },
                responses: { 200: { description: "Entry updated" } },
            },
            delete: {
                tags: ["Food Diary"],
                summary: "Remove a diary entry",
                parameters: [{ name: "diaryId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Entry deleted" } },
            },
        },
        "/foods/nutrition-summary": {
            get: {
                tags: ["Food Diary"],
                summary: "Aggregated nutrition totals for a date",
                parameters: [{ name: "date", in: "query", schema: { type: "string", format: "date" } }],
                responses: { 200: { description: "Nutrition summary with personal calorie/macros and app-wide nutrient targets" } },
            },
        },
        "/foods/nutrition-goal": {
            get: {
                tags: ["Food Diary"],
                summary: "Get the user's nutrition goal",
                responses: { 200: { description: "Nutrition goal" } },
            },
            put: {
                tags: ["Food Diary"],
                summary: "Set personal calorie and macro targets; detailed nutrient limits remain app-wide",
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", properties: { calories: { type: "number" }, protein: { type: "number" }, carbs: { type: "number" }, fat: { type: "number" } } } } },
                },
                responses: { 200: { description: "Goal updated" } },
            },
        },
        "/foods/nutrition-goal/calories": {
            put: {
                tags: ["Food Diary"],
                summary: "Update just the calorie goal",
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["calories"], properties: { calories: { type: "number" } } } } },
                },
                responses: { 200: { description: "Calorie goal updated" } },
            },
        },
        "/foods/custom-meals": {
            get: {
                tags: ["Food Diary"],
                summary: "List user's custom meals",
                responses: { 200: { description: "Custom meals" } },
            },
            post: {
                tags: ["Food Diary"],
                summary: "Create a custom meal (optionally with ingredients)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name"],
                                properties: {
                                    name: { type: "string" },
                                    description: { type: "string" },
                                    items: { type: "array", description: "Up to 30 food ingredients", items: { type: "object" } },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Custom meal created" } },
            },
        },
        "/foods/custom-meals/{mealId}": {
            put: {
                tags: ["Food Diary"],
                summary: "Update a custom meal",
                parameters: [{ name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { name: { type: "string" }, description: { type: "string" } } } } } },
                responses: { 200: { description: "Meal updated" } },
            },
            delete: {
                tags: ["Food Diary"],
                summary: "Delete a custom meal",
                parameters: [{ name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Deleted" } },
            },
        },
        "/foods/custom-meals/{mealId}/log": {
            post: {
                tags: ["Food Diary"],
                summary: "Log a custom meal to the diary",
                parameters: [{ name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["mealType", "diaryDate"], properties: { mealType: { type: "string", enum: ["breakfast", "lunch", "dinner", "snack"] }, diaryDate: { type: "string", format: "date" } } } } },
                },
                responses: { 201: { description: "Meal logged to diary" } },
            },
        },
        "/foods/custom-meals/{mealId}/items": {
            post: {
                tags: ["Food Diary"],
                summary: "Add an ingredient to a custom meal",
                parameters: [{ name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["food", "quantity", "unit"],
                                properties: {
                                    food: { type: "object", description: "{ source: 'food_storage'|'open_food_facts', id: string }" },
                                    quantity: { type: "number" },
                                    unit: { type: "string" },
                                    servingOptionId: { type: "string", format: "uuid" },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Ingredient added" } },
            },
        },
        "/foods/custom-meals/{mealId}/items/{itemId}": {
            put: {
                tags: ["Food Diary"],
                summary: "Update a custom meal ingredient",
                parameters: [
                    { name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "itemId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                ],
                requestBody: { required: true, content: { "application/json": { schema: { type: "object", properties: { quantity: { type: "number" }, unit: { type: "string" }, servingOptionId: { type: "string", format: "uuid" } } } } } },
                responses: { 200: { description: "Ingredient updated" } },
            },
            delete: {
                tags: ["Food Diary"],
                summary: "Remove a custom meal ingredient",
                parameters: [
                    { name: "mealId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "itemId", in: "path", required: true, schema: { type: "string", format: "uuid" } },
                ],
                responses: { 200: { description: "Ingredient removed" } },
            },
        },

        // -- Shop ----------
        "/shop": {
            get: {
                tags: ["Shop"],
                summary: "Get the user's shop state (coins, membership, owned banners)",
                responses: {
                    200: {
                        description: "Shop state",
                        content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, shop: { $ref: "#/components/schemas/Shop" } } } } },
                    },
                },
            },
        },
        "/shop/rewards/ads/session": {
            post: {
                tags: ["Shop"],
                summary: "Create an ad reward session (idempotency key for claiming reward)",
                responses: { 200: { description: "Session created with idempotency key" } },
            },
        },
        "/shop/rewards/ads/claim": {
            post: {
                tags: ["Shop"],
                summary: "Claim coins after watching a rewarded ad",
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["idempotencyKey"], properties: { idempotencyKey: { type: "string" } } } } },
                },
                responses: {
                    200: { description: "Coins awarded" },
                    409: { description: "Already claimed" },
                },
            },
        },
        "/shop/rewards/ads/ssv": {
            get: {
                tags: ["Shop"],
                summary: "AdMob server-side reward callback",
                description: "Public callback used by AdMob SSV. The server verifies the signed query, validates the reward session, and credits the user id in the callback.",
                security: [],
                parameters: [
                    { name: "user_id", in: "query", required: true, schema: { type: "string", format: "uuid" } },
                    { name: "custom_data", in: "query", required: true, schema: { type: "string" }, description: "Signed reward session token created by /shop/rewards/ads/session" },
                    { name: "transaction_id", in: "query", required: true, schema: { type: "string" } },
                    { name: "timestamp", in: "query", required: true, schema: { type: "string" } },
                    { name: "signature", in: "query", required: true, schema: { type: "string" } },
                    { name: "key_id", in: "query", required: true, schema: { type: "integer" } },
                    { name: "ad_unit", in: "query", schema: { type: "string" } },
                ],
                responses: {
                    200: { description: "Reward accepted or already processed", content: { "text/plain": { schema: { type: "string", example: "OK" } } } },
                    400: { description: "Invalid callback query or signature" },
                    503: { description: "Ad reward verification is not configured" },
                },
            },
        },
        "/shop/banners/{bannerId}/purchase": {
            post: {
                tags: ["Shop"],
                summary: "Purchase a banner with coins",
                parameters: [{ name: "bannerId", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["idempotencyKey"], properties: { idempotencyKey: { type: "string" } } } } },
                },
                responses: { 200: { description: "Banner unlocked" } },
            },
        },
        "/shop/frames": {
            get: {
                tags: ["Shop"],
                summary: "List purchasable profile frames",
                description: "Returns the active frame catalog with ownership flags for the current user.",
                responses: {
                    200: {
                        description: "Frame catalog",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        userRole: { type: "string", enum: ["freemium", "premium", "admin"] },
                                        frames: { type: "array", items: { $ref: "#/components/schemas/ProfileShopItem" } },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/shop/frames/{id}/buy": {
            post: {
                tags: ["Shop"],
                summary: "Purchase a profile frame with coins",
                description: "Debits the wallet atomically using idempotency key `profile-frame:<id>`. Already-owned and free frames are no-ops.",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: { description: "Frame unlocked", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, userRole: { type: "string" }, frames: { type: "array", items: { $ref: "#/components/schemas/ProfileShopItem" } } } } } } },
                    404: { description: "Frame or user not found" },
                    409: { description: "Insufficient coins or idempotency conflict" },
                },
            },
        },
        "/shop/memberships/{planId}/orders": {
            post: {
                tags: ["Shop"],
                summary: "Create a membership order (Stripe checkout - not yet configured)",
                parameters: [{ name: "planId", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["idempotencyKey"], properties: { idempotencyKey: { type: "string" } } } } },
                },
                responses: { 201: { description: "Order created" } },
            },
        },
        "/shop/memberships/{planId}/purchase": {
            post: {
                tags: ["Shop"],
                summary: "Purchase a membership with coins",
                parameters: [{ name: "planId", in: "path", required: true, schema: { type: "string" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["idempotencyKey"], properties: { idempotencyKey: { type: "string" } } } } },
                },
                responses: { 200: { description: "Membership activated" } },
            },
        },

        // -- Notifications ----------
        "/notifications/register": {
            post: {
                tags: ["Notifications"],
                summary: "Register a device for push notifications",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["token", "platform"],
                                properties: {
                                    token: { type: "string", description: "Expo push token" },
                                    platform: { type: "string", enum: ["android", "ios"] },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Device registered" } },
            },
            delete: {
                tags: ["Notifications"],
                summary: "Unregister a device from push notifications",
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["token"], properties: { token: { type: "string" } } } } },
                },
                responses: { 200: { description: "Device unregistered" } },
            },
        },

        // -- Admin ----------
        "/dashboard/stats": {
            get: {
                tags: ["Admin"],
                summary: "Dashboard stats (admin)",
                responses: { 200: { description: "Aggregate stats" } },
            },
        },
        "/admin/dashboard": {
            get: {
                tags: ["Admin"],
                summary: "Admin dashboard overview",
                responses: { 200: { description: "Admin dashboard data" } },
            },
        },
        "/admin/notifications/broadcast": {
            post: {
                tags: ["Admin"],
                summary: "Broadcast push notification to all registered devices",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["title", "description"],
                                properties: {
                                    title: { type: "string", maxLength: 100 },
                                    description: { type: "string", maxLength: 240 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: {
                        description: "Notification queued",
                        content: {
                            "application/json": {
                                schema: {
                                    type: "object",
                                    properties: {
                                        success: { type: "boolean" },
                                        message: { type: "string" },
                                        result: {
                                            type: "object",
                                            properties: {
                                                registeredDevices: { type: "integer" },
                                                attempted: { type: "integer" },
                                                queued: { type: "integer" },
                                                failed: { type: "integer" },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
        },
        "/admin/users/{id}/role": {
            patch: {
                tags: ["Admin"],
                summary: "Update a user's role",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: { "application/json": { schema: { type: "object", required: ["role"], properties: { role: { type: "string", enum: ["freemium", "premium", "admin"] } } } } },
                },
                responses: { 200: { description: "Role updated" } },
            },
        },
        "/admin/users/{id}": {
            delete: {
                tags: ["Admin"],
                summary: "Delete a user account",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "User deleted" } },
            },
        },
        "/admin/posts/{id}": {
            delete: {
                tags: ["Admin"],
                summary: "Delete any post (moderation)",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: { 200: { description: "Post deleted" } },
            },
        },
        "/admin/exercises/{exerciseId}/gif": {
            post: {
                tags: ["Admin"],
                summary: "Upload an animated GIF for one exercise",
                description: "Admin-only. Uploads an image/gif to Cloudinary and stores its URL in exercise_catalog.workout_gif. Body limit is 25mb.",
                parameters: [{ name: "exerciseId", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["gif"],
                                properties: {
                                    gif: { type: "string", description: "Base64 GIF or data:image/gif;base64 data URL" },
                                    mimeType: { type: "string", enum: ["image/gif"], default: "image/gif" },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Exercise GIF uploaded" },
                    400: { description: "Invalid exercise id or GIF" },
                    403: { description: "Admin access required" },
                    404: { description: "Exercise not found" },
                },
            },
        },
        "/admin/profile-frames": {
            post: {
                tags: ["Admin"],
                summary: "Create a profile frame (catalog)",
                description: "Provide either an uploaded `image` (png/webp, base64) or a direct `imageUrl`. Body limit is 10mb.",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["name"],
                                properties: {
                                    name: { type: "string", minLength: 2, maxLength: 80 },
                                    priceCoins: { type: "integer", minimum: 0, default: 0 },
                                    isActive: { type: "boolean", default: true },
                                    image: { type: "string", description: "Base64 image or data URL (png/webp)" },
                                    mimeType: { type: "string", maxLength: 100 },
                                    imageUrl: { type: "string", format: "uri", maxLength: 2048 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    201: { description: "Frame created", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, frame: { $ref: "#/components/schemas/ProfileFrame" } } } } } },
                    400: { description: "Invalid catalog request" },
                },
            },
        },
        "/admin/profile-frames/{id}": {
            patch: {
                tags: ["Admin"],
                summary: "Update a profile frame (catalog)",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                properties: {
                                    name: { type: "string", minLength: 2, maxLength: 80 },
                                    priceCoins: { type: "integer", minimum: 0 },
                                    isActive: { type: "boolean" },
                                    image: { type: "string", description: "Base64 image or data URL (png/webp)" },
                                    mimeType: { type: "string", maxLength: 100 },
                                    imageUrl: { type: "string", format: "uri", maxLength: 2048 },
                                },
                            },
                        },
                    },
                },
                responses: {
                    200: { description: "Frame updated", content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean" }, message: { type: "string" }, frame: { $ref: "#/components/schemas/ProfileFrame" } } } } } },
                    400: { description: "Invalid frame id or catalog request" },
                    404: { description: "Frame not found" },
                },
            },
            delete: {
                tags: ["Admin"],
                summary: "Delete a profile frame (catalog)",
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string", format: "uuid" } }],
                responses: {
                    200: { description: "Frame deleted" },
                    400: { description: "Invalid frame id" },
                    404: { description: "Frame not found" },
                },
            },
        },
    },
};

export default swaggerSpec;
