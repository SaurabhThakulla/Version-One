export interface DashboardSummary {
    users: number;
    categories: number;
    tasks: number;
    completedTasks: number;
    posts: number;
    votes: number;
    streaks: number;
}

export interface User {
    id: string;
    username: string;
    email: string;
    xp: number;
    level: number;
    createdAt: string;
}

export interface Category {
    id: string;
    userid: string;
    title: string;
    createdAt: string;
}

export interface Task {
    id: string;
    userId: string;
    categoryId: string;
    title: string;
    description: string;
    status: boolean;
    createdAt: string;
}

export interface Post {
    id: string;
    userId: string;
    title: string;
    description: string;
    votes: number;
    createdAt: string;
    updatedAt: string;
}

export interface Streak {
    id: string;
    userId: string;
    taskId: string;
    currentStreak: number;
    longestStreak: number;
}

export interface DashboardData {
    summary: DashboardSummary;
    data: {
        users: User[];
        categories: Category[];
        tasks: Task[];
        posts: Post[];
        streaks: Streak[];
    };
}