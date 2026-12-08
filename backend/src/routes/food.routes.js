const express = require('express');
const foodController = require("../controllers/food.controller")
const commentController = require("../controllers/comment.controller")
const authMiddleware = require("../middlewares/auth.middleware")
const router = express.Router();
const multer = require('multer');


const upload = multer({
    storage: multer.memoryStorage(),
})


/* POST /api/food/ [protected]*/
router.post('/',
    authMiddleware.authFoodPartnerMiddleware,
    upload.single("mama"),
    foodController.createFood)


/* GET /api/food/ [protected: user or food partner] */
router.get("/",
    authMiddleware.authAnyMiddleware,
    foodController.getFoodItems)


router.post('/like',
    authMiddleware.authUserMiddleware,
    foodController.likeFood)


router.post('/save',
    authMiddleware.authUserMiddleware,
    foodController.saveFood
)


router.get('/save',
    authMiddleware.authUserMiddleware,
    foodController.getSaveFood
)


/* GET /api/food/:foodId/comments [protected: user or food partner] */
router.get('/:foodId/comments',
    authMiddleware.authAnyMiddleware,
    commentController.getComments)

/* POST /api/food/:foodId/comments [protected: user] */
router.post('/:foodId/comments',
    authMiddleware.authUserMiddleware,
    commentController.addComment)

/* DELETE /api/food/comments/:commentId [protected: comment author] */
router.delete('/comments/:commentId',
    authMiddleware.authUserMiddleware,
    commentController.deleteComment)



module.exports = router