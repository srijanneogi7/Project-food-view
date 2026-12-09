// create server
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth.routes');
const foodRoutes = require('./routes/food.routes');
const foodPartnerRoutes = require('./routes/food-partner.routes');
const cors = require('cors');
const { limits } = require('./middlewares/rate-limit.middleware');
const { MAX_VIDEO_MB } = require('./middlewares/upload.middleware');

const app = express();

// Render sits behind one proxy; trust it so req.ip is the visitor's IP (used by rate limiting)
app.set('trust proxy', 1);

app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
    credentials: true
}));
app.use(cookieParser());
app.use(express.json());

app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
})

app.use('/api', limits.api);
app.use('/api/auth', authRoutes);
app.use('/api/food', foodRoutes);
app.use('/api/food-partner', foodPartnerRoutes);

// serve the built React app (frontend/dist) in production
const clientDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
});

app.use('/api', (req, res) => {
    res.status(404).json({ message: "Route not found" });
});

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
    if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: `Video is too large. The limit is ${MAX_VIDEO_MB} MB.` });
    }
    if (err.name === 'MulterError') {
        return res.status(400).json({ message: "Invalid upload. Attach one video in the video field." });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: "Request body is not valid JSON" });
    }
    if (err.name === 'CastError') {
        return res.status(400).json({ message: "Invalid id" });
    }
    if (err.name === 'ValidationError') {
        return res.status(400).json({ message: err.message });
    }
    if (err.code === 11000) {
        return res.status(409).json({ message: "Already exists" });
    }
    if (err.status && err.status < 500) {
        return res.status(err.status).json({ message: err.message });
    }
    console.error(err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
});

module.exports = app;
