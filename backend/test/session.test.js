const { test } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET ||= 'test-secret';
const { issueSession, clearSession, passwordProblem, isValidEmail, SESSION_DAYS } = require('../src/utils/session');

function fakeRes() {
    const calls = [];
    return {
        calls,
        cookie: (...args) => calls.push([ 'cookie', ...args ]),
        clearCookie: (...args) => calls.push([ 'clearCookie', ...args ]),
    };
}

test('passwordProblem rejects short, letter-only and digit-only passwords', () => {
    assert.match(passwordProblem('a1'), /at least 8/);
    assert.match(passwordProblem('abcdefgh'), /letter and one number/);
    assert.match(passwordProblem('12345678'), /letter and one number/);
    assert.match(passwordProblem(undefined), /at least 8/);
    assert.match(passwordProblem(12345678), /at least 8/);
    assert.equal(passwordProblem('biryani42'), null);
});

test('isValidEmail accepts normal addresses only', () => {
    assert.equal(isValidEmail('a@b.co'), true);
    assert.equal(isValidEmail('no-at-sign.com'), false);
    assert.equal(isValidEmail('a@b'), false);
    assert.equal(isValidEmail('a b@c.com'), false);
    assert.equal(isValidEmail(null), false);
});

test('issueSession sets an httpOnly, sameSite=lax cookie holding a token that expires', () => {
    const res = fakeRes();
    issueSession(res, 'abc123');

    const [ [ kind, name, token, options ] ] = res.calls;
    assert.equal(kind, 'cookie');
    assert.equal(name, 'token');
    assert.equal(options.httpOnly, true);
    assert.equal(options.sameSite, 'lax');
    assert.equal(options.path, '/');
    assert.equal(options.maxAge, SESSION_DAYS * 24 * 60 * 60 * 1000);

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    assert.equal(decoded.id, 'abc123');
    assert.equal(decoded.exp - decoded.iat, SESSION_DAYS * 24 * 60 * 60);
});

test('cookie is marked secure only in production', () => {
    const previous = process.env.NODE_ENV;
    try {
        process.env.NODE_ENV = 'production';
        const res = fakeRes();
        issueSession(res, 'x');
        assert.equal(res.calls[ 0 ][ 3 ].secure, true);

        process.env.NODE_ENV = 'development';
        const dev = fakeRes();
        issueSession(dev, 'x');
        assert.equal(dev.calls[ 0 ][ 3 ].secure, false);
    } finally {
        process.env.NODE_ENV = previous;
    }
});

test('clearSession clears with the same options it was set with', () => {
    const res = fakeRes();
    clearSession(res);
    const [ [ kind, name, options ] ] = res.calls;
    assert.equal(kind, 'clearCookie');
    assert.equal(name, 'token');
    assert.deepEqual(options, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' });
});
