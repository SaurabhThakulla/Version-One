import express from "express";

import { workoutCatalogRouter } from "./catalog.controller.js";
import { workoutMusclesRouter } from "./muscles.controller.js";
import { workoutSessionsRouter } from "./sessions.controller.js";
import { workoutSplitsRouter } from "./splits.controller.js";
import { workoutSummariesRouter } from "./summaries.controller.js";

export const workoutRouter = express.Router();

workoutRouter.use(workoutMusclesRouter);
workoutRouter.use(workoutCatalogRouter);
workoutRouter.use(workoutSummariesRouter);
workoutRouter.use(workoutSplitsRouter);
workoutRouter.use(workoutSessionsRouter);
