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

export type HydrationAction = "increment" | "decrement";

export const getHydration = async (token: string): Promise<HydrationResponse> => {
    const response = await api.get("/hydration", {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const updateHydration = async (
    token: string,
    action: HydrationAction
): Promise<HydrationResponse> => {
    const response = await api.put("/hydration/update", { action }, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};

export const setHydrationGoal = async (
    token: string,
    goalMl: number
): Promise<HydrationResponse> => {
    const response = await api.put("/hydration/goal", { goalMl }, {
        headers: { Authorization: `Bearer ${token}` },
    });

    return response.data;
};
