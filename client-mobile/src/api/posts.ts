import api from "./axios";

export type Post = {
    id: string;
    title: string;
    description: string;
    userId: string;
    votes: number;  // ✅
    createdAt: string;
    updatedAt: string;
};

export type PostPayload = {
    title: string;
    description: string;
};

export type PostsResponse = {
    success: boolean;
    message: string;
    posts: Post[];
};

export type PostResponse = {
    success: boolean;
    message: string;
};

// GET /posts/get-posts
export const getPosts = async (token: string): Promise<PostsResponse> => {
    const response = await api.get("/posts/get-posts", {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// POST /posts/add-post
export const addPost = async (token: string, data: PostPayload): Promise<PostResponse> => {
    const response = await api.post("/posts/add-post", data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// PUT /posts/edit-post/:id
export const editPost = async (token: string, id: string, data: PostPayload): Promise<PostResponse> => {
    const response = await api.put(`/posts/edit-post/${id}`, data, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};

// DELETE /posts/delete-post/:id
export const deletePost = async (token: string, id: string): Promise<PostResponse> => {
    const response = await api.delete(`/posts/delete-post/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};
export const votePost = async (token: string, id: string, type: "up" | "down"): Promise<PostResponse> => {
    const response = await api.put(`/posts/vote/${id}`, { type }, {
        headers: { Authorization: `Bearer ${token}` },
    });
    return response.data;
};