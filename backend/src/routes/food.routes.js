const express = require('express');
const foodController = require("../controllers/food.controller")
const commentController = require("../controllers/comment.controller")
const authMiddleware = require("../middlewares/auth.middleware")
const { uploadVideo } = require("../middlewares/upload.middleware")
const { limits } = require("../middlewares/rate-limit.middleware")
const router = express.Router();


/* POST /api/food/ [protected: food partner] multipart: video, name, description */
router.post('/',
    authMiddleware.authFoodPartnerMiddleware,
    limits.upload,
    uploadVideo,
    foodController.createFood)


/* GET /api/food/?limit=&cursor= [protected: user or food partner] */
router.get("/",
    authMiddleware.authAnyMiddleware,
    foodController.getFoodItems)


router.post('/like',
    authMiddleware.authUserMiddleware,
    limits.reaction,
    foodController.likeFood)


router.post('/save',
    authMiddleware.authUserMiddleware,
    limits.reaction,
    foodController.saveFood
)


router.get('/save',
    authMiddleware.authUserMiddleware,
    foodController.getSaveFood
)


/* GET /api/food/:foodId/comments?limit=&before= [protected: user or food partner] */
router.get('/:foodId/comments',
    authMiddleware.authAnyMiddleware,
    commentController.getComments)

/* POST /api/food/:foodId/comments [protected: user, or the partner who owns the dish] */
router.post('/:foodId/comments',
    authMiddleware.authAnyMiddleware,
    limits.comment,
    commentController.addComment)

/* DELETE /api/food/comments/:commentId [protected: comment author or dish owner] */
router.delete('/comments/:commentId',
    authMiddleware.authAnyMiddleware,
    commentController.deleteComment)


/* PATCH /api/food/:foodId [protected: owning food partner] */
router.patch('/:foodId',
    authMiddleware.authFoodPartnerMiddleware,
    foodController.updateFood)

/* DELETE /api/food/:foodId [protected: owning food partner] */
router.delete('/:foodId',
    authMiddleware.authFoodPartnerMiddleware,
    foodController.deleteFood)


module.exports = router
