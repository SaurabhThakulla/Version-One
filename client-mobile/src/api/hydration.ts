import api from "./axios";

export type Hydration = {
    id: string;
    entryDate: string;
    intakeMl: number;
    goalMl: number;
    progressPercent: number;
    createdAt: string;
    updatedAt: string;
};

export type HydrationResponse = {
    success: boolean;
    message: string;
    hydration: Hydration;
};

export type HydrationLoggedDatesResponse = {
    success: boolean;
    message: string;
    startDate: string;
    endDate: string;
    dates: string[];
};

export type HydrationAction = "increment" | "decrement";

export const getHydration = async (
    token: string,
    date: string
): Promise<HydrationResponse> => {
    const response = await api.get("/hydration", {
        params: { date },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const getHydrationLoggedDates = async (
    token: string,
    startDate: string,
    endDate: string
): Promise<HydrationLoggedDatesResponse> => {
    const response = await api.get("/hydration/logged-dates", {
        params: { startDate, endDate },
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const updateHydration = async (
    token: string,
    action: HydrationAction,
    date: string,
    clientMutationId?: string
): Promise<HydrationResponse> => {
    const response = await api.put("/hydration/update", {
        action,
        date,
        ...(clientMutationId ? { clientMutationId } : {}),
    }, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const setHydrationGoal = async (
    token: string,
    goalMl: number,
    date: string,
    clientMutationId?: string
): Promise<HydrationResponse> => {
    const response = await api.put("/hydration/goal", {
        goalMl,
        date,
        ...(clientMutationId ? { clientMutationId } : {}),
    }, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
