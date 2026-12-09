// Fixed-window, in-memory rate limiter keyed by client IP.
// Counts live in this process only, so limits reset on restart and aren't shared between instances.

const limiters = [];

function rateLimit({ name, windowMs, max, message = "Too many requests. Please try again later." }) {
    const hits = new Map();
    limiters.push(hits);

    return function rateLimitMiddleware(req, res, next) {
        const now = Date.now();
        const key = req.ip || req.socket?.remoteAddress || 'unknown';
        let entry = hits.get(key);

        if (!entry || entry.resetAt <= now) {
            entry = { count: 0, resetAt: now + windowMs };
            hits.set(key, entry);
        }

        entry.count += 1;

        res.setHeader('RateLimit-Limit', String(max));
        res.setHeader('RateLimit-Remaining', String(Math.max(0, max - entry.count)));

        if (entry.count > max) {
            res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
            return res.status(429).json({ message, limiter: name });
        }

        next();
    };
}

// drop expired windows so the maps don't grow without bound
const sweeper = setInterval(() => {
    const now = Date.now();
    for (const hits of limiters) {
        for (const [ key, entry ] of hits) {
            if (entry.resetAt <= now) hits.delete(key);
        }
    }
}, 60 * 1000);
sweeper.unref();

const MINUTE = 60 * 1000;

const limits = {
    auth: rateLimit({ name: 'auth', windowMs: 15 * MINUTE, max: 20, message: "Too many login attempts. Please wait a few minutes and try again." }),
    upload: rateLimit({ name: 'upload', windowMs: 60 * MINUTE, max: 20, message: "Upload limit reached. Please try again later." }),
    comment: rateLimit({ name: 'comment', windowMs: MINUTE, max: 10, message: "You're commenting too fast. Please slow down." }),
    reaction: rateLimit({ name: 'reaction', windowMs: MINUTE, max: 120 }),
    api: rateLimit({ name: 'api', windowMs: MINUTE, max: 300 }),
};

module.exports = { rateLimit, limits };
