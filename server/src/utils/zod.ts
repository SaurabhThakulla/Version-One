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

export const refreshTokenSchema = z.object({
    refreshToken: z.string().trim().min(1),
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
    status: z.boolean(),
    date: z.string().trim().optional(),
    currentDate: z.string().trim().optional(),
})
// Fixed set of post tags. A post no longer has a free-text title — the user
// picks one of these tags, which is shown highlighted at the top of the post.
// Keep this list in sync with POST_TAGS in client-mobile/src/api/posts.ts.
export const POST_TAGS = [
    "Workout",
    "Nutrition",
    "Progress",
    "Question",
    "Motivation",
    "Recipe",
    "Milestone",
    "Advice",
    "Recovery",
    "General",
] as const;

export const Posts = z.object({
    title: z.enum(POST_TAGS),
    description: z.string().trim().min(2),
    image: z.string().trim().min(1).optional(),
    mimeType: z.string().trim().max(100).optional(),
})

export const WorkoutPostShare = z.object({
    sessionId: z.string().uuid(),
    caption: z.string().trim().max(500).optional(),
    image: z.string().trim().min(1).optional(),
    mimeType: z.string().trim().max(100).optional(),
}).strict();

export const WorkoutPostCaption = z.object({
    caption: z.string().trim().max(500),
}).strict();
