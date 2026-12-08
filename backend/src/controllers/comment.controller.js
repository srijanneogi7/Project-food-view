const mongoose = require('mongoose');
const commentModel = require('../models/comment.model');
const foodModel = require('../models/food.model');

const MAX_COMMENT_LENGTH = 500;
const COMMENTS_PAGE_SIZE = 100;


async function getComments(req, res) {

    const { foodId } = req.params;

    if (!mongoose.isValidObjectId(foodId)) {
        return res.status(400).json({ message: "A valid foodId is required" })
    }

    const food = await foodModel.findById(foodId)
    if (!food) {
        return res.status(404).json({ message: "Food not found" })
    }

    const comments = await commentModel.find({ food: foodId })
        .sort({ createdAt: -1 })
        .limit(COMMENTS_PAGE_SIZE)
        .populate('user', 'fullName')

    res.status(200).json({
        message: "Comments fetched successfully",
        comments: comments.filter((comment) => comment.user)
    })
}

async function addComment(req, res) {

    const { foodId } = req.params;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!mongoose.isValidObjectId(foodId)) {
        return res.status(400).json({ message: "A valid foodId is required" })
    }
    if (!text) {
        return res.status(400).json({ message: "Comment can't be empty" })
    }
    if (text.length > MAX_COMMENT_LENGTH) {
        return res.status(400).json({ message: `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer` })
    }

    const food = await foodModel.findById(foodId)
    if (!food) {
        return res.status(404).json({ message: "Food not found" })
    }

    const comment = await commentModel.create({
        user: req.user._id,
        food: food._id,
        text
    })

    const updatedFood = await foodModel.findByIdAndUpdate(food._id, {
        $inc: { commentsCount: 1 }
    }, { new: true })

    await comment.populate('user', 'fullName')

    res.status(201).json({
        message: "Comment added successfully",
        comment,
        commentsCount: updatedFood?.commentsCount ?? 0
    })
}

async function deleteComment(req, res) {

    const { commentId } = req.params;

    if (!mongoose.isValidObjectId(commentId)) {
        return res.status(400).json({ message: "A valid commentId is required" })
    }

    const comment = await commentModel.findById(commentId)
    if (!comment) {
        return res.status(404).json({ message: "Comment not found" })
    }

    if (!comment.user.equals(req.user._id)) {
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
    deleteComment
}
