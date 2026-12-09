const { test, mock } = require('node:test');
const assert = require('node:assert/strict');
const { rateLimit } = require('../src/middlewares/rate-limit.middleware');

function hit(limiter, ip) {
    const res = {
        statusCode: 200,
        headers: {},
        body: null,
        setHeader(name, value) { this.headers[ name ] = value; },
        status(code) { this.statusCode = code; return this; },
        json(body) { this.body = body; return this; },
    };
    let passed = false;
    limiter({ ip }, res, () => { passed = true; });
    return { passed, res };
}

test('allows up to max requests, then answers 429 with Retry-After', () => {
    const limiter = rateLimit({ name: 'test', windowMs: 60_000, max: 2, message: 'slow down' });

    assert.equal(hit(limiter, '1.1.1.1').passed, true);
    const second = hit(limiter, '1.1.1.1');
    assert.equal(second.passed, true);
    assert.equal(second.res.headers[ 'RateLimit-Remaining' ], '0');

    const third = hit(limiter, '1.1.1.1');
    assert.equal(third.passed, false);
    assert.equal(third.res.statusCode, 429);
    assert.equal(third.res.body.message, 'slow down');
    assert.ok(Number(third.res.headers[ 'Retry-After' ]) > 0);
});

test('counts each IP separately', () => {
    const limiter = rateLimit({ name: 'test', windowMs: 60_000, max: 1 });
    assert.equal(hit(limiter, '2.2.2.2').passed, true);
    assert.equal(hit(limiter, '2.2.2.2').passed, false);
    assert.equal(hit(limiter, '3.3.3.3').passed, true);
});

test('resets once the window has passed', () => {
    let now = 1_000_000;
    mock.method(Date, 'now', () => now);
    try {
        const limiter = rateLimit({ name: 'test', windowMs: 1_000, max: 1 });
        assert.equal(hit(limiter, '4.4.4.4').passed, true);
        assert.equal(hit(limiter, '4.4.4.4').passed, false);
        now += 1_001;
        assert.equal(hit(limiter, '4.4.4.4').passed, true);
    } finally {
        mock.restoreAll();
    }
});
