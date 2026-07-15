import api from "./axios";

export type Task = {
    id: string;
    title: string;
    status: boolean;
    userId: string;
    createdAt?: string;
    completedAt?: string | null;
};

export type TaskPayload = {
    title: string;
};

export type TasksResponse = {
    success: boolean;
    message: string;
    tasks: Task[];
};

export type TaskResponse = {
    success: boolean;
    message: string;
};

export type TaskLoggedDatesResponse = {
    success: boolean;
    message: string;
    startDate: string;
    endDate: string;
    dates: string[];
};

export const getTasks = async (
    token: string,
    date?: string,
    currentDate?: string
): Promise<TasksResponse> => {
    const response = await api.get("/tasks/get-tasks", {
        headers: { Authorization: `Bearer ${token}` },
        params: date ? { date, currentDate } : undefined,
    });
    return response.data;
};

export const getTaskLoggedDates = async (
    token: string,
    startDate: string,
    endDate: string,
): Promise<TaskLoggedDatesResponse> => {
    const response = await api.get("/tasks/logged-dates", {
        headers: { Authorization: `Bearer ${token}` },
        params: {
            startDate,
            endDate,
        },
    });

    return response.data;
};

export const addTask = async (token: string, data: TaskPayload): Promise<TaskResponse> => {
    const response = await api.post(`/tasks/add-task`, data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const updateTask = async (
    token: string,
    taskId: string,
    status: boolean,
    date?: string,
    currentDate?: string,
    timezoneOffsetMinutes?: number
): Promise<TaskResponse> => {
    const response = await api.put(`/tasks/update-task/${taskId}`, {
        status, date, currentDate, timezoneOffsetMinutes,
    }, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const editTask = async (
    token: string,
    taskId: string,
    data: { title: string }
): Promise<TaskResponse> => {
    const response = await api.put(`/tasks/edit-task/${taskId}`, data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const deleteTask = async (token: string, taskId: string): Promise<TaskResponse> => {
    const response = await api.delete(`/tasks/delete-task/${taskId}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

export const resetDaily = async (token: string): Promise<TaskResponse> => {
    const response = await api.post(`/tasks/reset-daily`, {}, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};
