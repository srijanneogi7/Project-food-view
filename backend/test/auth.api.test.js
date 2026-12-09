const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp } = require('./support/server');

let api;
before(async () => { api = await startApp(); });
after(() => api.close());

const tokenCookie = (res) => res.headers.getSetCookie().find((c) => c.startsWith('token='));
const cookieValue = (setCookie) => setCookie.split(';')[ 0 ];

const newUser = { fullName: 'Asha Rao', email: 'asha@test.dev', password: 'biryani42' };

test('register rejects bad email and weak passwords', async () => {
    let res = await api.request('POST', '/api/auth/user/register', { body: { ...newUser, email: 'not-an-email' } });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /valid email/);

    res = await api.request('POST', '/api/auth/user/register', { body: { ...newUser, password: 'short1' } });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /at least 8/);

    res = await api.request('POST', '/api/auth/food-partner/register', {
        body: { name: 'S', email: 's@test.dev', password: 'onlyletters', phone: '1', address: 'a', contactName: 'c' },
    });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /letter and one number/);
});

test('register sets a 7-day httpOnly SameSite=Lax cookie and hashes the password', async () => {
    const res = await api.request('POST', '/api/auth/user/register', { body: { ...newUser, email: '  asha@test.dev ' } });
    assert.equal(res.status, 201);
    assert.equal(res.json.user.email, 'asha@test.dev');

    const cookie = tokenCookie(res);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, /Max-Age=604800/);

    const stored = api.db.users.docs.find((u) => u.email === 'asha@test.dev');
    assert.notEqual(stored.password, newUser.password);
});

test('duplicate registration is refused', async () => {
    const res = await api.request('POST', '/api/auth/user/register', { body: newUser });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /already exists/);
});

test('login gives the same message for an unknown email and a wrong password', async () => {
    const unknown = await api.request('POST', '/api/auth/user/login', { body: { email: 'nobody@test.dev', password: 'biryani42' } });
    const wrong = await api.request('POST', '/api/auth/user/login', { body: { email: newUser.email, password: 'wrongpass1' } });
    assert.equal(unknown.status, 400);
    assert.equal(wrong.status, 400);
    assert.equal(unknown.json.message, wrong.json.message);
});

test('login, /me, and POST logout work together', async () => {
    const login = await api.request('POST', '/api/auth/user/login', { body: { email: newUser.email, password: newUser.password } });
    assert.equal(login.status, 200);
    const cookie = cookieValue(tokenCookie(login));

    const me = await api.request('GET', '/api/auth/me', { cookie });
    assert.equal(me.status, 200);
    assert.equal(me.json.role, 'user');
    assert.equal(me.json.account.password, undefined);

    const logout = await api.request('POST', '/api/auth/user/logout', { cookie });
    assert.equal(logout.status, 200);
    assert.match(tokenCookie(logout), /Expires=Thu, 01 Jan 1970/);
});

test('logout no longer works over GET', async () => {
    const res = await api.request('GET', '/api/auth/user/logout');
    assert.equal(res.status, 404);
});

test('/me rejects missing and tampered tokens', async () => {
    assert.equal((await api.request('GET', '/api/auth/me')).status, 401);
    assert.equal((await api.request('GET', '/api/auth/me', { cookie: 'token=not.a.jwt' })).status, 401);
});

test('malformed JSON gets a 400, not a 500', async () => {
    const res = await api.request('POST', '/api/auth/user/login', { body: '{"email":' });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /not valid JSON/);
});

test('login and register are rate limited per IP', async () => {
    let last;
    for (let i = 0; i < 25 && last?.status !== 429; i += 1) {
        last = await api.request('POST', '/api/auth/user/login', { body: { email: 'nobody@test.dev', password: 'biryani42' } });
    }
    assert.equal(last.status, 429);
    assert.ok(last.headers.get('retry-after'));
});
