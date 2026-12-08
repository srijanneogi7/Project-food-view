const foodPartnerModel = require("../models/foodpartner.model")
const userModel = require("../models/user.model")
const jwt = require("jsonwebtoken");


function verifyToken(req) {
    const token = req.cookies.token;
    if (!token) return null;
    try {
        return jwt.verify(token, process.env.JWT_SECRET)
    } catch {
        return null
    }
}

async function authFoodPartnerMiddleware(req, res, next) {

    if (!req.cookies.token) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    const decoded = verifyToken(req)
    if (!decoded) {
        return res.status(401).json({
            message: "Invalid token"
        })
    }

    const foodPartner = await foodPartnerModel.findById(decoded.id);
    if (!foodPartner) {
        return res.status(403).json({
            message: "Please login as a food partner"
        })
    }

    req.foodPartner = foodPartner

    next()

}

async function authUserMiddleware(req, res, next) {

    if (!req.cookies.token) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    const decoded = verifyToken(req)
    if (!decoded) {
        return res.status(401).json({
            message: "Invalid token"
        })
    }

    const user = await userModel.findById(decoded.id);
    if (!user) {
        return res.status(403).json({
            message: "Please login as a user"
        })
    }

    req.user = user

    next()

}

/* allows either a user or a food partner */
async function authAnyMiddleware(req, res, next) {

    if (!req.cookies.token) {
        return res.status(401).json({
            message: "Please login first"
        })
    }

    const decoded = verifyToken(req)
    if (!decoded) {
        return res.status(401).json({
            message: "Invalid token"
        })
    }

    const user = await userModel.findById(decoded.id);
    const foodPartner = user ? null : await foodPartnerModel.findById(decoded.id);

    if (!user && !foodPartner) {
        return res.status(401).json({
            message: "Account not found"
        })
    }

    req.user = user
    req.foodPartner = foodPartner

    next()

}

module.exports = {
    authFoodPartnerMiddleware,
    authUserMiddleware,
    authAnyMiddleware,
    verifyToken
}
