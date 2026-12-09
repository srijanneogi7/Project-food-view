const userModel = require("../models/user.model")
const foodPartnerModel = require("../models/foodpartner.model")
const bcrypt = require('bcryptjs');
const { verifyToken } = require('../middlewares/auth.middleware');
const { issueSession, clearSession, passwordProblem, isValidEmail } = require('../utils/session');

const trimmed = (value) => (typeof value === 'string' ? value.trim() : '');

async function registerUser(req, res) {

    const body = req.body ?? {};
    const fullName = trimmed(body.fullName);
    const email = trimmed(body.email);
    const { password } = body;

    if (!fullName || !email || !password) {
        return res.status(400).json({
            message: "Full name, email and password are required"
        })
    }
    if (!isValidEmail(email)) {
        return res.status(400).json({ message: "Please enter a valid email address" })
    }
    const weakPassword = passwordProblem(password)
    if (weakPassword) {
        return res.status(400).json({ message: weakPassword })
    }

    const isUserAlreadyExists = await userModel.findOne({
        email
    })

    if (isUserAlreadyExists) {
        return res.status(400).json({
            message: "User already exists"
        })
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await userModel.create({
        fullName,
        email,
        password: hashedPassword
    })

    issueSession(res, user._id)

    res.status(201).json({
        message: "User registered successfully",
        user: {
            _id: user._id,
            email: user.email,
            fullName: user.fullName
        }
    })

}

async function loginUser(req, res) {

    const body = req.body ?? {};
    const email = trimmed(body.email);
    const { password } = body;

    if (!email || typeof password !== 'string' || !password) {
        return res.status(400).json({
            message: "Email and password are required"
        })
    }

    const user = await userModel.findOne({
        email
    })

    if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(400).json({
            message: "Invalid email or password"
        })
    }

    issueSession(res, user._id)

    res.status(200).json({
        message: "User logged in successfully",
        user: {
            _id: user._id,
            email: user.email,
            fullName: user.fullName
        }
    })
}

function logoutUser(req, res) {
    clearSession(res);
    res.status(200).json({
        message: "User logged out successfully"
    });
}


async function registerFoodPartner(req, res) {

    const body = req.body ?? {};
    const name = trimmed(body.name);
    const email = trimmed(body.email);
    const phone = trimmed(body.phone);
    const address = trimmed(body.address);
    const contactName = trimmed(body.contactName);
    const { password } = body;

    if (!name || !email || !password || !phone || !address || !contactName) {
        return res.status(400).json({
            message: "All fields are required"
        })
    }
    if (!isValidEmail(email)) {
        return res.status(400).json({ message: "Please enter a valid email address" })
    }
    const weakPassword = passwordProblem(password)
    if (weakPassword) {
        return res.status(400).json({ message: weakPassword })
    }

    const isAccountAlreadyExists = await foodPartnerModel.findOne({
        email
    })

    if (isAccountAlreadyExists) {
        return res.status(400).json({
            message: "Food partner account already exists"
        })
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const foodPartner = await foodPartnerModel.create({
        name,
        email,
        password: hashedPassword,
        phone,
        address,
        contactName
    })

    issueSession(res, foodPartner._id)

    res.status(201).json({
        message: "Food partner registered successfully",
        foodPartner: {
            _id: foodPartner._id,
            email: foodPartner.email,
            name: foodPartner.name,
            address: foodPartner.address,
            contactName: foodPartner.contactName,
            phone: foodPartner.phone
        }
    })

}

async function loginFoodPartner(req, res) {

    const body = req.body ?? {};
    const email = trimmed(body.email);
    const { password } = body;

    if (!email || typeof password !== 'string' || !password) {
        return res.status(400).json({
            message: "Email and password are required"
        })
    }

    const foodPartner = await foodPartnerModel.findOne({
        email
    })

    if (!foodPartner || !(await bcrypt.compare(password, foodPartner.password))) {
        return res.status(400).json({
            message: "Invalid email or password"
        })
    }

    issueSession(res, foodPartner._id)

    res.status(200).json({
        message: "Food partner logged in successfully",
        foodPartner: {
            _id: foodPartner._id,
            email: foodPartner.email,
            name: foodPartner.name
        }
    })
}

function logoutFoodPartner(req, res) {
    clearSession(res);
    res.status(200).json({
        message: "Food partner logged out successfully"
    });
}

async function getMe(req, res) {

    const decoded = verifyToken(req)
    if (!decoded) {
        return res.status(401).json({ message: "Not logged in" })
    }

    const user = await userModel.findById(decoded.id).select('-password')
    if (user) {
        return res.status(200).json({ role: "user", account: user })
    }

    const foodPartner = await foodPartnerModel.findById(decoded.id).select('-password')
    if (foodPartner) {
        return res.status(200).json({ role: "food-partner", account: foodPartner })
    }

    clearSession(res);
    res.status(401).json({ message: "Not logged in" })
}

module.exports = {
    getMe,
    registerUser,
    loginUser,
    logoutUser,
    registerFoodPartner,
    loginFoodPartner,
    logoutFoodPartner
}
