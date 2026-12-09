const foodModel = require('../models/food.model');
const storageService = require('../services/storage.service');
const likeModel = require("../models/likes.model")
const saveModel = require("../models/save.model")
const commentModel = require("../models/comment.model")
const { v4: uuid } = require("uuid")
const mongoose = require("mongoose")

const MAX_NAME_LENGTH = 100;
const MAX_DESCRIPTION_LENGTH = 1000;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 20;


/* returns the food document, or sends 400/404 and returns null */
async function findFoodOrReject(foodId, res) {
    if (!mongoose.isValidObjectId(foodId)) {
        res.status(400).json({ message: "A valid foodId is required" })
        return null
    }

    const food = await foodModel.findById(foodId)
    if (!food) {
        res.status(404).json({ message: "Food not found" })
        return null
    }

    return food
}

/* like findFoodOrReject, but also requires the logged-in partner to own the dish */
async function findOwnedFoodOrReject(req, res) {
    const food = await findFoodOrReject(req.params.foodId, res)
    if (!food) return null

    if (!food.foodPartner || !food.foodPartner.equals(req.foodPartner._id)) {
        res.status(403).json({ message: "You can only change your own dishes" })
        return null
    }

    return food
}

/* returns an error message for invalid name/description, or null */
function dishDetailsProblem({ name, description }, { requireName }) {
    if (requireName || name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) return "Food name is required"
        if (name.trim().length > MAX_NAME_LENGTH) return `Food name must be ${MAX_NAME_LENGTH} characters or fewer`
    }
    if (description !== undefined && description !== null) {
        if (typeof description !== 'string') return "Description must be text"
        if (description.trim().length > MAX_DESCRIPTION_LENGTH) return `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer`
    }
    return null
}

function pageSize(raw) {
    const n = Number.parseInt(raw, 10)
    if (!Number.isFinite(n) || n < 1) return DEFAULT_PAGE_SIZE
    return Math.min(n, MAX_PAGE_SIZE)
}

/* adds isLiked / isSaved for the current customer; partners get false for both */
async function withViewerFlags(foods, user) {
    if (!user || foods.length === 0) {
        return foods.map((food) => ({ ...food, isLiked: false, isSaved: false }))
    }

    const ids = foods.map((food) => food._id)
    const [ likes, saves ] = await Promise.all([
        likeModel.find({ user: user._id, food: { $in: ids } }).select('food').lean(),
        saveModel.find({ user: user._id, food: { $in: ids } }).select('food').lean(),
    ])
    const liked = new Set(likes.map((like) => String(like.food)))
    const saved = new Set(saves.map((save) => String(save.food)))

    return foods.map((food) => ({
        ...food,
        isLiked: liked.has(String(food._id)),
        isSaved: saved.has(String(food._id)),
    }))
}

async function createFood(req, res) {
    const { name, description } = req.body ?? {};

    if (!req.file) {
        return res.status(400).json({ message: "Please attach a video file" })
    }
    const problem = dishDetailsProblem({ name, description }, { requireName: true })
    if (problem) {
        return res.status(400).json({ message: problem })
    }

    const fileUploadResult = await storageService.uploadFile(req.file.buffer, uuid())

    const foodItem = await foodModel.create({
        name: name.trim(),
        description: typeof description === 'string' ? description.trim() : undefined,
        video: fileUploadResult.url,
        videoFileId: fileUploadResult.fileId,
        foodPartner: req.foodPartner._id
    })

    res.status(201).json({
        message: "food created successfully",
        food: foodItem
    })

}

/* GET /api/food?limit=10&cursor=<last _id from previous page> — newest first */
async function getFoodItems(req, res) {
    const limit = pageSize(req.query?.limit)
    const { cursor } = req.query ?? {}

    if (cursor !== undefined && !mongoose.isValidObjectId(cursor)) {
        return res.status(400).json({ message: "Invalid cursor" })
    }

    const filter = cursor ? { _id: { $lt: cursor } } : {}
    const page = await foodModel.find(filter).sort({ _id: -1 }).limit(limit + 1).lean()

    const hasMore = page.length > limit
    const foods = hasMore ? page.slice(0, limit) : page
    const foodItems = await withViewerFlags(foods, req.user)

    res.status(200).json({
        message: "Food items fetched successfully",
        foodItems,
        nextCursor: hasMore ? String(foods[ foods.length - 1 ]._id) : null
    })
}

/* PATCH /api/food/:foodId — owner updates name and/or description */
async function updateFood(req, res) {
    const food = await findOwnedFoodOrReject(req, res)
    if (!food) return

    const { name, description } = req.body ?? {}
    if (name === undefined && description === undefined) {
        return res.status(400).json({ message: "Nothing to update" })
    }
    const problem = dishDetailsProblem({ name, description }, { requireName: false })
    if (problem) {
        return res.status(400).json({ message: problem })
    }

    if (name !== undefined) food.name = name.trim()
    if (description !== undefined) food.description = description ? description.trim() : ''
    await food.save()

    res.status(200).json({ message: "Food updated successfully", food })
}

/* DELETE /api/food/:foodId — owner removes the dish, its likes/saves/comments, and the video file */
async function deleteFood(req, res) {
    const food = await findOwnedFoodOrReject(req, res)
    if (!food) return

    await Promise.all([
        likeModel.deleteMany({ food: food._id }),
        saveModel.deleteMany({ food: food._id }),
        commentModel.deleteMany({ food: food._id }),
    ])
    await foodModel.deleteOne({ _id: food._id })

    if (food.videoFileId) {
        try {
            await storageService.deleteFile(food.videoFileId)
        } catch (err) {
            // the dish is already gone; an orphaned file only costs storage
            console.error("ImageKit delete failed for", food.videoFileId, err?.message)
        }
    }

    res.status(200).json({ message: "Food deleted successfully" })
}

/*
 * Toggle a like or save. Uses findOneAndDelete / unique-index inserts instead of
 * read-then-write so two fast taps can't double-count.
 */
async function toggleReaction({ model, counter, req, res, activeKey }) {
    const food = await findFoodOrReject(req.body?.foodId, res)
    if (!food) return

    const filter = { user: req.user._id, food: food._id }

    const removed = await model.findOneAndDelete(filter)
    if (removed) {
        const updated = await foodModel.findOneAndUpdate(
            { _id: food._id, [ counter ]: { $gt: 0 } },
            { $inc: { [ counter ]: -1 } },
            { new: true }
        )
        return res.status(200).json({ [ activeKey ]: false, [ counter ]: updated?.[ counter ] ?? 0 })
    }

    try {
        await model.create(filter)
    } catch (err) {
        if (err?.code === 11000) {
            // a concurrent request already added it
            const current = await foodModel.findById(food._id)
            return res.status(200).json({ [ activeKey ]: true, [ counter ]: current?.[ counter ] ?? 0 })
        }
        throw err
    }

    const updated = await foodModel.findByIdAndUpdate(food._id, { $inc: { [ counter ]: 1 } }, { new: true })
    res.status(201).json({ [ activeKey ]: true, [ counter ]: updated?.[ counter ] ?? 0 })
}

async function likeFood(req, res) {
    return toggleReaction({ model: likeModel, counter: 'likeCount', activeKey: 'liked', req, res })
}

async function saveFood(req, res) {
    return toggleReaction({ model: saveModel, counter: 'savesCount', activeKey: 'saved', req, res })
}

async function getSaveFood(req, res) {

    const user = req.user;

    const savedFoods = await saveModel.find({ user: user._id }).sort({ _id: -1 }).populate('food').lean();
    const foods = savedFoods.map((item) => item.food).filter(Boolean)
    const foodsWithFlags = await withViewerFlags(foods, user)

    res.status(200).json({
        message: "Saved foods retrieved successfully",
        savedFoods: foodsWithFlags.map((food) => ({ food }))
    });

}


module.exports = {
    createFood,
    getFoodItems,
    updateFood,
    deleteFood,
    likeFood,
    saveFood,
    getSaveFood
}
