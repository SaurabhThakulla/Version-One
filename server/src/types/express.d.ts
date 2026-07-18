declare namespace Express{
    interface Request{
        userId?: { id: string; role: "freemium" | "premium" | "admin" }
    }
}
