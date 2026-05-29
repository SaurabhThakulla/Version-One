import express from "express";
import "dotenv/config";
import cors from "cors";
import { login, signup } from "./controllers/auth.controller.js";
import { getAdminDashboard } from "./controllers/web/admin.controller.js";
import { getDashboardStats } from "./controllers/dashboard.controller.js";
import { categoriesRouter } from "./controllers/category.controller.js";
import { authmiddleware } from "./middleware/auth.middleware.js";
import { TaskRouter } from "./controllers/task.controller.js";
import { PostsRouter } from "./controllers/posts.controller.js";
import { ProfileRouter } from "./controllers/profile.controller.js";
import { workoutRouter } from "./controllers/workout.controller.js";
import { hydrationRouter } from "./controllers/hydration/hydration.controller.js";

const app = express();

app.use(cors({
    origin: "*",
	credentials: true
}));
app.use(express.json());
app.use((req, res, next) => {
    res.setHeader("ngrok-skip-browser-warning", "true");
    next();
});

// APP
app.post("/signup", signup)
app.post("/login", login)
app.use("/categories", authmiddleware, categoriesRouter)
app.use("/tasks", authmiddleware, TaskRouter)
app.use("/workouts", authmiddleware, workoutRouter)
app.use("/hydration", authmiddleware, hydrationRouter)
app.use("/posts", authmiddleware, PostsRouter)
app.use("/profile", authmiddleware, ProfileRouter);
// app.use("/foods", authmiddleware, );

// Web
app.get("/dashboard/stats", authmiddleware, getDashboardStats)
app.get("/admin/dashboard", getAdminDashboard)

app.get("/", (req, res) => {
    res.send("Server is Running");
})

app.listen(process.env.PORT || 5000, () => {
    console.log("Server is Running on Port " + (process.env.PORT || 5000));
})
