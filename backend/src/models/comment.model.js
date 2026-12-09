const mongoose = require('mongoose');


// Written either by a customer (user) or by the food partner who owns the dish (a store reply).
// Exactly one of user / foodPartner is set.
const commentSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'user'
    },
    foodPartner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'foodpartner'
    },
    food: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'food',
        required: true
    },
    text: {
        type: String,
        required: true,
        trim: true,
        maxlength: 500
    }
}, {
    timestamps: true
})

commentSchema.pre('validate', function () {
    if (Boolean(this.user) === Boolean(this.foodPartner)) {
        this.invalidate('user', 'A comment needs exactly one author')
    }
})

// newest-first pages of a dish's comments
commentSchema.index({ food: 1, _id: -1 })

const Comment = mongoose.model('comment', commentSchema);
module.exports = Comment;
