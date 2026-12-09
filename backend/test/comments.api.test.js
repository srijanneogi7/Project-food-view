const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, cookieFor, seedUser, seedPartner, seedFood } = require('./support/server');

let api, food, userCookie, otherUserCookie, ownerCookie, strangerPartnerCookie;

before(async () => {
    api = await startApp();
    const user = await seedUser(api.db, { fullName: 'Asha' });
    const otherUser = await seedUser(api.db, { fullName: 'Vikram' });
    const owner = await seedPartner(api.db, { name: 'Spice Hub' });
    const stranger = await seedPartner(api.db, { name: 'Elsewhere' });
    food = await seedFood(api.db, owner);
    userCookie = cookieFor(user);
    otherUserCookie = cookieFor(otherUser);
    ownerCookie = cookieFor(owner);
    strangerPartnerCookie = cookieFor(stranger);
});
after(() => api.close());

const commentsUrl = () => `/api/food/${food._id}/comments`;

test('customers comment and the count goes up', async () => {
    const res = await api.request('POST', commentsUrl(), { cookie: userCookie, body: { text: '  Looks great  ' } });
    assert.equal(res.status, 201);
    assert.equal(res.json.comment.text, 'Looks great');
    assert.deepEqual(res.json.comment.author.type, 'user');
    assert.equal(res.json.comment.author.name, 'Asha');
    assert.equal(res.json.commentsCount, 1);
});

test('empty and over-long comments are refused', async () => {
    assert.equal((await api.request('POST', commentsUrl(), { cookie: userCookie, body: { text: '   ' } })).status, 400);
    assert.equal((await api.request('POST', commentsUrl(), { cookie: userCookie, body: { text: 'x'.repeat(501) } })).status, 400);
});

test('the owning partner can reply; other partners cannot', async () => {
    const stranger = await api.request('POST', commentsUrl(), { cookie: strangerPartnerCookie, body: { text: 'Try ours' } });
    assert.equal(stranger.status, 403);

    const reply = await api.request('POST', commentsUrl(), { cookie: ownerCookie, body: { text: 'Thanks!' } });
    assert.equal(reply.status, 201);
    assert.equal(reply.json.comment.author.type, 'food-partner');
    assert.equal(reply.json.comment.author.name, 'Spice Hub');
});

test('comments page newest-first with a before cursor', async () => {
    // every POST in this file counts toward the 10-per-minute comment limit, so keep the total at 10
    for (let i = 0; i < 3; i += 1) {
        await api.request('POST', commentsUrl(), { cookie: otherUserCookie, body: { text: `c${i}` } });
    }

    const first = await api.request('GET', `${commentsUrl()}?limit=3`, { cookie: userCookie });
    assert.equal(first.status, 200);
    assert.deepEqual(first.json.comments.map((c) => c.text), [ 'c2', 'c1', 'c0' ]);
    assert.ok(first.json.nextCursor);

    const rest = await api.request('GET', `${commentsUrl()}?limit=3&before=${first.json.nextCursor}`, { cookie: userCookie });
    assert.deepEqual(rest.json.comments.map((c) => c.text), [ 'Thanks!', 'Looks great' ]);
    assert.equal(rest.json.nextCursor, null);

    assert.equal((await api.request('GET', `${commentsUrl()}?before=nope`, { cookie: userCookie })).status, 400);
});

test('only the author or the dish owner can delete a comment', async () => {
    const posted = await api.request('POST', commentsUrl(), { cookie: userCookie, body: { text: 'delete me' } });
    const id = posted.json.comment._id;

    assert.equal((await api.request('DELETE', `/api/food/comments/${id}`, { cookie: otherUserCookie })).status, 403);
    assert.equal((await api.request('DELETE', `/api/food/comments/${id}`, { cookie: strangerPartnerCookie })).status, 403);

    const own = await api.request('DELETE', `/api/food/comments/${id}`, { cookie: userCookie });
    assert.equal(own.status, 200);

    const target = await api.request('POST', commentsUrl(), { cookie: otherUserCookie, body: { text: 'rude' } });
    const before = target.json.commentsCount;
    const moderated = await api.request('DELETE', `/api/food/comments/${target.json.comment._id}`, { cookie: ownerCookie });
    assert.equal(moderated.status, 200);
    assert.equal(moderated.json.commentsCount, before - 1);

    assert.equal((await api.request('DELETE', '/api/food/comments/bad-id', { cookie: userCookie })).status, 400);
    assert.equal((await api.request('DELETE', `/api/food/comments/${id}`, { cookie: userCookie })).status, 404);
});

test('posting is rate limited', async () => {
    let last;
    for (let i = 0; i < 15 && last?.status !== 429; i += 1) {
        last = await api.request('POST', commentsUrl(), { cookie: userCookie, body: { text: `spam ${i}` } });
    }
    assert.equal(last.status, 429);
});
