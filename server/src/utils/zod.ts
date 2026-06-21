import { z } from "zod"

export const signupSchema = z.object({
    username: z.string().min(5),
    email: z.string().email(),
    password: z.string().min(8) 
})

export const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(8)
})

export const Category = z.object({
    title:z.string().trim().min(2).max(20)
})

export const Task = z.object({
    title: z.string().trim().min(2).max(20),
    description: z.string().trim().min(2).max(50).optional(), 
    categoryId: z.string().uuid(),
})
export const EditTask = z.object({
    title: z.string().trim().min(2).max(20),
    description: z.string().trim().min(2).max(50),
})
export const UpdateTask = z.object({
    status:z.boolean()
})
export const Posts = z.object({
    title: z.string().trim().min(2).max(20),
    description: z.string().trim().min(2),
    image: z.string().trim().min(1).optional(),
    mimeType: z.string().trim().max(100).optional(),
})