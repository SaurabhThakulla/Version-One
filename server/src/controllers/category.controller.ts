import { db } from "../db/index.js";
import { category } from "../db/schema.js";
import express from "express"
import type { Request, Response } from "express"
import { and, eq } from "drizzle-orm";
import { Category } from "../utils/zod.js";
import { ZodError } from "zod";
import { parseUuidParam } from "../utils/params.zod.js";

export const categoriesRouter = express.Router()

type CategoryParams = {
    id: string
}

categoriesRouter.post('/add-categories', async (req: Request, res: Response) => {
    try {
       const parsed = Category.parse(req.body)
        const { title } = parsed;
        const userId = req.userId!.id;
        const existing = await db.select().from(category).where(and(
            eq(category.title, title),
            eq(category.userid, userId)
        ))

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Category already exist"
            })
        }

        await db.insert(category).values({
           title,
           userid: userId
       })
        console.log(`User ${userId} created category`)
       return res.status(201).json({
           success: true,
           message:"Category has been Created"
       })
    } catch (error) {
        console.error("Failed to create category:", error) 
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            })
        }
        return res.status(500).json({
           success: false,
           message: "Failed to create category"
       })
   }
})

categoriesRouter.put("/update-categories/:id", async (req: Request<CategoryParams>, res: Response) => {
    try {
        const parse = Category.parse(req.body)
        const { title } = parse;
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id;

        const existing = await db.select().from(category).where(
            and(
                eq(category.id, id),
                eq(category.userid, userId)
            )
        )

        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            })
        }

        const duplicateTitle = await db.select().from(category).where(
            and(
                eq(category.userid, userId),
                eq(category.title, title)
            )
        )

        const duplicateExists = duplicateTitle.some((item) => item.id !== id)

        if (duplicateExists) {
            return res.status(409).json({
                success: false,
                message: "Category already exist"
            })
        }

        await db.update(category).set({ title }).where(
            and(
                eq(category.id, id),
                eq(category.userid, userId)
            )
        )

        console.log(`User ${userId} updated category ${id}`)
        return res.status(200).json({
            success: true,
            message: "Edited the category"
        })

    } catch (error) {
        console.error("Failed to update category:", error)
        if (error instanceof ZodError) {
            return res.status(400).json({
                success: false,
                message: "Invalid Input"
            })
        }
        return res.status(500).json({
            success: false,
            message: "Failed to update category"
        })
    }
})

categoriesRouter.delete("/delete-categories/:id", async (req: Request<CategoryParams>, res: Response) => {
    try {
        const id = parseUuidParam(req.params.id);
        if (!id) {
            return res.status(400).json({ success: false, message: "Invalid id" });
        }

        const userId = req.userId!.id
        const existing = await db.select().from(category).where(and(
            eq(category.id, id),
            eq(category.userid, userId)
        ))
        if (existing.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Category not found"
            })
        }
        await db.delete(category).where(
            and(
                eq(category.id, id),
                eq(category.userid, userId)
                
            )
        )
        console.log(`User ${userId} deleted category ${id}`)
        return res.status(200).json({
            success: true,
            message: 'Deleted the category'
        })

    } catch (error) {
        console.error("Failed to delete category:", error) 
        return res.status(500).json({
            success: false,
            message: "Failed to delete category"
        })
    }
})

categoriesRouter.get("/get-categories/", async (req: Request, res: Response) => {
    try {
        const userId = req.userId!.id
        const categories = await db.select().from(category).where(eq(category.userid, userId))
        return res.status(200).json({
            success: true,
            categories,
            message: 'fetched the category of user'
        })

    } catch (error) {
        console.error("Failed to get category:", error) 
        return res.status(500).json({
            success: false,
            message: "Failed to get category"
        })
    }
})
