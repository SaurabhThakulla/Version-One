import api from "./axios";

import type { AuthRole, AuthUser } from "@/contexts/AuthContext";
import type { DashboardData } from "@/types/dashboard";

export type Category = {
    id: string;
    userid: string;
    title: string;
    createdAt: string;
};

export type Task = {
    id: string;
    userId: string;
    categoryId: string;
    title: string;
    description: string;
    status: boolean;
    createdAt?: string;
};

export type FeedPost = {
    id: string;
    title: string;
    description: string;
    userId: string;
    username: string | null;
    authorRole: AuthRole | null;
    votes: number;
    score: number;
    userVoted: boolean;
    createdAt: string;
    updatedAt: string;
};

export type OwnPost = Pick<
    FeedPost,
    "id" | "title" | "description" | "userId" | "votes" | "createdAt" | "updatedAt"
>;

export type Profile = AuthUser & {
    xp: number;
    level: number;
    xpForNextLevel: number;
    tasksDoneToday: number;
    currentStreak: number;
    longestStreak: number;
    weeklyActivity: Array<{ day: string; count: number }>;
    posts: Array<{
        id: string;
        title: string;
        description: string;
        votes: number;
        createdAt: string;
        updatedAt: string;
    }>;
};

export type DiaryMeal = {
    id: string;
    name: string;
    mealType: "breakfast" | "lunch" | "dinner" | "snack";
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    quantity: number;
    unit: string;
};

export type NutritionSummary = {
    date: string;
    caloriesConsumed: number;
    calorieGoal: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
};

export type FoodRecord = {
    id: string;
    name: string;
    brandname: string | null;
    foodCategory: string | null;
    source: "admin" | "user" | "open_food_facts";
    verification: "verified" | "rejected" | "pending";
    visibility: "private" | "public";
    servingSize: string;
    servingUnit: string;
    nutrients: {
        macro: {
            calories: number;
            protein: number;
            carbs: number;
            fat: number;
        };
    };
    createdAt: string;
    creator?: {
        id: string;
        username: string;
    } | null;
};

export type AdminFood = {
    food: FoodRecord;
    submittedBy: {
        id: string;
        username: string;
        email: string;
        approvedFoodCount: number;
    } | null;
};

export type MembershipPlan = {
    id: string;
    title: string;
    priceMinor: number;
    currency: string;
    priceCoins: number;
    durationDays: number;
    benefits: string[];
    badge: string | null;
};

export type Shop = {
    userRole: AuthRole;
    cashCheckoutEnabled: boolean;
    wallet: { balance: number };
    membershipPlans: MembershipPlan[];
    activeSubscription: {
        id: string;
        planId: string;
        status: "active";
        startsAt: string;
        endsAt: string;
        autoRenew: boolean;
    } | null;
};

export async function getProfile() {
    const response = await api.get<{ success: boolean; profile: Profile }>("/profile/me");
    return response.data.profile;
}

export async function updateProfile(payload: Pick<AuthUser, "username" | "email">) {
    const response = await api.patch<{
        success: boolean;
        message: string;
        user: AuthUser;
    }>("/profile/me", payload);
    return response.data;
}

export async function getCategories() {
    const response = await api.get<{ success: boolean; categories: Category[] }>(
        "/categories/get-categories/"
    );
    return response.data.categories;
}

export const createCategory = (title: string) =>
    api.post("/categories/add-categories", { title });

export const updateCategory = (id: string, title: string) =>
    api.put(`/categories/update-categories/${id}`, { title });

export const deleteCategory = (id: string) =>
    api.delete(`/categories/delete-categories/${id}`);

export async function getTasks(categoryId: string) {
    const response = await api.get<{ success: boolean; tasks: Task[] }>(
        `/tasks/get-tasks/${categoryId}`
    );
    return response.data.tasks;
}

export const createTask = (payload: {
    title: string;
    description?: string;
    categoryId: string;
}) => api.post("/tasks/add-task", payload);

export const editTask = (
    id: string,
    payload: { title: string; description: string }
) => api.put(`/tasks/edit-task/${id}`, payload);

export const setTaskStatus = (id: string, status: boolean) =>
    api.put(`/tasks/update-task/${id}`, { status });

export const deleteTask = (id: string) => api.delete(`/tasks/delete-task/${id}`);

export async function getPosts() {
    const response = await api.get<{
        success: boolean;
        posts: FeedPost[];
    }>("/posts/get-posts?limit=100");
    return response.data.posts;
}

export async function getMyPosts() {
    const response = await api.get<{ success: boolean; posts: OwnPost[] }>(
        "/posts/my-posts"
    );
    return response.data.posts;
}

export const createPost = (payload: { title: string; description: string }) =>
    api.post("/posts/add-post", payload);

export const editPost = (
    id: string,
    payload: { title: string; description: string }
) => api.put(`/posts/edit-post/${id}`, payload);

export const deletePost = (id: string) => api.delete(`/posts/delete-post/${id}`);

export const votePost = (id: string) => api.put(`/posts/vote/${id}`, {});

export async function getAdminDashboardData() {
    const response = await api.get<{ success: boolean; dashboard: DashboardData }>(
        "/admin/dashboard"
    );
    return response.data.dashboard;
}

export const updateAdminUserRole = (id: string, role: AuthRole) =>
    api.patch(`/admin/users/${id}/role`, { role });

export const deleteAdminUser = (id: string) => api.delete(`/admin/users/${id}`);

export const deleteAdminPost = (id: string) => api.delete(`/admin/posts/${id}`);

export async function getNutrition(date: string) {
    const [diaryResponse, summaryResponse] = await Promise.all([
        api.get<{ success: boolean; meals: DiaryMeal[] }>("/foods/diary", {
            params: { date },
        }),
        api.get<{ success: boolean } & NutritionSummary>("/foods/nutrition-summary", {
            params: { date },
        }),
    ]);
    return {
        meals: diaryResponse.data.meals,
        summary: summaryResponse.data,
    };
}

export const addDiaryMeal = (payload: {
    name: string;
    calories: number;
    proteinGrams: number;
    carbsGrams: number;
    fatGrams: number;
    mealType: DiaryMeal["mealType"];
    date: string;
}) => api.post("/foods/diary", payload);

export const deleteDiaryMeal = (id: string) => api.delete(`/foods/diary/${id}`);

export const setCalorieGoal = (calories: number, effectiveDate: string) =>
    api.put("/foods/nutrition-goal/calories", { calories, effectiveDate });

export async function getAdminFoods(
    verification?: FoodRecord["verification"],
    q?: string
) {
    const response = await api.get<{ success: boolean; foods: AdminFood[] }>(
        "/foods/admin",
        { params: { verification, q: q || undefined, limit: 200 } }
    );
    return response.data.foods;
}

export const setFoodVerification = (
    id: string,
    verification: "verified" | "rejected"
) => api.patch(`/foods/admin/${id}/verification`, { verification });

export const deleteAdminFood = (id: string) => api.delete(`/foods/admin/${id}`);

export async function getShop() {
    const response = await api.get<{ success: boolean; shop: Shop }>("/shop");
    return response.data.shop;
}

export const purchaseMembershipWithCoins = (planId: string) =>
    api.post(`/shop/memberships/${planId}/purchase`, {
        idempotencyKey: `web-membership-${planId}-${crypto.randomUUID()}`,
    });

export async function getSystemHealth() {
    const response = await api.get<{
        success: boolean;
        status: string;
        uptimeSeconds: number;
        timestamp: string;
    }>("/health");
    return response.data;
}
