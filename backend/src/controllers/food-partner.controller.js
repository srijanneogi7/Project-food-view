const foodPartnerModel = require('../models/foodpartner.model');
const foodModel = require('../models/food.model');
const mongoose = require('mongoose');

async function getFoodPartnerById(req, res) {

    const foodPartnerId = req.params.id;

    if (!mongoose.isValidObjectId(foodPartnerId)) {
        return res.status(404).json({ message: "Food partner not found" });
    }

    const foodPartner = await foodPartnerModel.findById(foodPartnerId).select('-password')

    if (!foodPartner) {
        return res.status(404).json({ message: "Food partner not found" });
    }

    const foodItemsByFoodPartner = await foodModel.find({ foodPartner: foodPartnerId }).sort({ _id: -1 })

    res.status(200).json({
        message: "Food partner retrieved successfully",
        foodPartner: {
            ...foodPartner.toObject(),
            foodItems: foodItemsByFoodPartner
        }

    });
}

module.exports = {
    getFoodPartnerById
};