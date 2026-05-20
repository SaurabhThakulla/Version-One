import api from "./axios";

export type Category = {
    id: string;
    title: string;
    userid: string;
    createdAt: string;
};

export type CategoryPayload = {
    title: string;
};

export type CategoriesResponse = {
    success: boolean;
    message: string;
    categories: Category[];
};

export type CategoryResponse = {
    success: boolean;
    message: string;
};

// GET /categories/get-categories
export const getCategories = async (token: string): Promise<CategoriesResponse> => {
    const response = await api.get("/categories/get-categories/", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// POST /categories/add-categories
export const addCategory = async (token: string, data: CategoryPayload): Promise<CategoryResponse> => {
    const response = await api.post("/categories/add-categories", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// DELETE /categories/delete-categories/:id
export const deleteCategory = async (token: string, id: string): Promise<CategoryResponse> => {
    const response = await api.delete(`/categories/delete-categories/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// PUT /categories/update-categories/:id
export const updateCategory = async (token: string, id: string, data: CategoryPayload): Promise<CategoryResponse> => {
    const response = await api.put(`/categories/update-categories/${id}`, data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};
