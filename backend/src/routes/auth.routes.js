const express = require('express');
const authController = require("../controllers/auth.controller")
const { limits } = require("../middlewares/rate-limit.middleware")

const router = express.Router();

// current session (user or food partner)
router.get('/me', authController.getMe)

// user auth APIs
router.post('/user/register', limits.auth, authController.registerUser)
router.post('/user/login', limits.auth, authController.loginUser)
router.post('/user/logout', authController.logoutUser)



// food partner auth APIs
router.post('/food-partner/register', limits.auth, authController.registerFoodPartner)
router.post('/food-partner/login', limits.auth, authController.loginFoodPartner)
router.post('/food-partner/logout', authController.logoutFoodPartner)



module.exports = router;
