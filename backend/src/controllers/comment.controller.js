const mongoose = require('mongoose');
const commentModel = require('../models/comment.model');
const foodModel = require('../models/food.model');

const MAX_COMMENT_LENGTH = 500;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 50;


/* flattens either author type into { type, _id, name } so the frontend has one shape */
function serializeComment(comment) {
    const user = comment.user && typeof comment.user === 'object' && comment.user.fullName !== undefined ? comment.user : null
    const partner = comment.foodPartner && typeof comment.foodPartner === 'object' && comment.foodPartner.name !== undefined ? comment.foodPartner : null

    let author = null
    if (user) author = { type: 'user', _id: String(user._id), name: user.fullName }
    else if (partner) author = { type: 'food-partner', _id: String(partner._id), name: partner.name }

    return {
        _id: String(comment._id),
        text: comment.text,
        createdAt: comment.createdAt,
        author
    }
}

function pageSize(raw) {
    const n = Number.parseInt(raw, 10)
    if (!Number.isFinite(n) || n < 1) return DEFAULT_PAGE_SIZE
    return Math.min(n, MAX_PAGE_SIZE)
}

async function loadFood(foodId, res) {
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

const ownsFood = (food, foodPartner) => Boolean(foodPartner && food.foodPartner && food.foodPartner.equals(foodPartner._id))


/* GET /api/food/:foodId/comments?limit=20&before=<oldest comment id already shown> — newest first */
async function getComments(req, res) {

    const food = await loadFood(req.params.foodId, res)
    if (!food) return

    const limit = pageSize(req.query?.limit)
    const { before } = req.query ?? {}
    if (before !== undefined && !mongoose.isValidObjectId(before)) {
        return res.status(400).json({ message: "Invalid cursor" })
    }

    const filter = { food: food._id }
    if (before) filter._id = { $lt: before }

    const page = await commentModel.find(filter)
        .sort({ _id: -1 })
        .limit(limit + 1)
        .populate('user', 'fullName')
        .populate('foodPartner', 'name')
        .lean()

    const hasMore = page.length > limit
    const rows = hasMore ? page.slice(0, limit) : page

    res.status(200).json({
        message: "Comments fetched successfully",
        comments: rows.map(serializeComment).filter((comment) => comment.author),
        nextCursor: hasMore ? String(rows[ rows.length - 1 ]._id) : null
    })
}

/* POST /api/food/:foodId/comments — customers comment; the dish's own partner can reply */
async function addComment(req, res) {

    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!text) {
        return res.status(400).json({ message: "Comment can't be empty" })
    }
    if (text.length > MAX_COMMENT_LENGTH) {
        return res.status(400).json({ message: `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer` })
    }

    const food = await loadFood(req.params.foodId, res)
    if (!food) return

    if (req.foodPartner && !ownsFood(food, req.foodPartner)) {
        return res.status(403).json({ message: "Food partners can only reply on their own dishes" })
    }

    const comment = await commentModel.create({
        user: req.user?._id,
        foodPartner: req.user ? undefined : req.foodPartner._id,
        food: food._id,
        text
    })

    const updatedFood = await foodModel.findByIdAndUpdate(food._id, {
        $inc: { commentsCount: 1 }
    }, { new: true })

    await comment.populate([ { path: 'user', select: 'fullName' }, { path: 'foodPartner', select: 'name' } ])

    res.status(201).json({
        message: "Comment added successfully",
        comment: serializeComment(comment),
        commentsCount: updatedFood?.commentsCount ?? 0
    })
}

/* DELETE /api/food/comments/:commentId — the author, or the partner who owns the dish */
async function deleteComment(req, res) {

    const { commentId } = req.params;

    if (!mongoose.isValidObjectId(commentId)) {
        return res.status(400).json({ message: "A valid commentId is required" })
    }

    const comment = await commentModel.findById(commentId)
    if (!comment) {
        return res.status(404).json({ message: "Comment not found" })
    }

    const isAuthor =
        (req.user && comment.user && comment.user.equals(req.user._id)) ||
        (req.foodPartner && comment.foodPartner && comment.foodPartner.equals(req.foodPartner._id))

    let isDishOwner = false
    if (!isAuthor && req.foodPartner) {
        const food = await foodModel.findById(comment.food)
        isDishOwner = Boolean(food && ownsFood(food, req.foodPartner))
    }

    if (!isAuthor && !isDishOwner) {
        return res.status(403).json({ message: "You can only delete your own comments" })
    }

    await commentModel.deleteOne({ _id: comment._id })

    const updatedFood = await foodModel.findOneAndUpdate(
        { _id: comment.food, commentsCount: { $gt: 0 } },
        { $inc: { commentsCount: -1 } },
        { new: true }
    )

    res.status(200).json({
        message: "Comment deleted successfully",
        commentsCount: updatedFood?.commentsCount ?? 0
    })
}

module.exports = {
    getComments,
    addComment,
    deleteComment,
    serializeComment
}
