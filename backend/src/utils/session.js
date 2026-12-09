const jwt = require('jsonwebtoken');

const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;
const COOKIE_NAME = 'token';

const MIN_PASSWORD_LENGTH = 8;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// clearCookie only works if path/sameSite/secure match the options used to set it
function cookieOptions() {
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
    };
}

function issueSession(res, accountId) {
    const token = jwt.sign({ id: accountId }, process.env.JWT_SECRET, { expiresIn: `${SESSION_DAYS}d` });
    res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: SESSION_MS });
}

function clearSession(res) {
    res.clearCookie(COOKIE_NAME, cookieOptions());
}

/* returns an error message, or null when the password is acceptable */
function passwordProblem(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
        return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return 'Password must include at least one letter and one number';
    }
    return null;
}

function isValidEmail(email) {
    return typeof email === 'string' && EMAIL_PATTERN.test(email);
}

module.exports = {
    COOKIE_NAME,
    SESSION_DAYS,
    MIN_PASSWORD_LENGTH,
    issueSession,
    clearSession,
    passwordProblem,
    isValidEmail,
};
