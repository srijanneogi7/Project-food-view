const multer = require('multer');

const MAX_VIDEO_MB = 50;
const ALLOWED_VIDEO_TYPES = [ 'video/mp4', 'video/webm', 'video/quicktime' ];

function videoOnly(req, file, cb) {
    if (ALLOWED_VIDEO_TYPES.includes(file.mimetype)) return cb(null, true);
    const error = new Error("Only MP4, WebM or MOV videos are allowed");
    error.status = 400;
    cb(error);
}

// Files are held in memory while they are forwarded to ImageKit, so the size cap also caps RAM per upload.
const uploadVideo = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024, files: 1 },
    fileFilter: videoOnly,
}).single('video');

module.exports = { uploadVideo, MAX_VIDEO_MB, ALLOWED_VIDEO_TYPES };
