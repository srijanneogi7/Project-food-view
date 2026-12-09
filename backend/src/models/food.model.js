const mongoose = require('mongoose');

const foodSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
    },
    video: {
        type: String,
        required: true,
    },
    // ImageKit file id, needed to delete the file; missing on videos uploaded before it was stored
    videoFileId: {
        type: String,
    },
    description: {
        type: String,
    },
    foodPartner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "foodpartner"
    },
    likeCount: {
        type: Number,
        default: 0
    },
    savesCount: {
        type: Number,
        default: 0
    },
    commentsCount: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
})

// store pages list a partner's dishes newest first
foodSchema.index({ foodPartner: 1, _id: -1 })


const foodModel = mongoose.model("food", foodSchema);


module.exports = foodModel;