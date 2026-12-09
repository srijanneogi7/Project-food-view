const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startApp, cookieFor, seedUser, seedPartner, seedFood } = require('./support/server');

let api, user, userCookie, partner, partnerCookie, otherPartnerCookie;

before(async () => {
    api = await startApp();
    user = await seedUser(api.db);
    partner = await seedPartner(api.db);
    const otherPartner = await seedPartner(api.db, { name: 'Other Store' });
    userCookie = cookieFor(user);
    partnerCookie = cookieFor(partner);
    otherPartnerCookie = cookieFor(otherPartner);
});
after(() => api.close());

const videoForm = ({ type = 'video/mp4', size = 1024, name = 'Paneer Tikka', fieldName = 'video' } = {}) => {
    const form = new FormData();
    form.append('name', name);
    form.append('description', 'Smoky');
    form.append(fieldName, new Blob([ new Uint8Array(size) ], { type }), 'clip');
    return form;
};

test('feed pages newest-first with a cursor', async () => {
    const created = [];
    for (let i = 0; i < 5; i += 1) created.push(await seedFood(api.db, partner, { name: `Dish ${i}` }));

    const first = await api.request('GET', '/api/food?limit=2', { cookie: userCookie });
    assert.equal(first.status, 200);
    assert.deepEqual(first.json.foodItems.map((f) => f.name), [ 'Dish 4', 'Dish 3' ]);
    assert.ok(first.json.nextCursor);

    const second = await api.request('GET', `/api/food?limit=2&cursor=${first.json.nextCursor}`, { cookie: userCookie });
    assert.deepEqual(second.json.foodItems.map((f) => f.name), [ 'Dish 2', 'Dish 1' ]);

    const third = await api.request('GET', `/api/food?limit=2&cursor=${second.json.nextCursor}`, { cookie: userCookie });
    assert.deepEqual(third.json.foodItems.map((f) => f.name), [ 'Dish 0' ]);
    assert.equal(third.json.nextCursor, null);

    const capped = await api.request('GET', '/api/food?limit=999', { cookie: userCookie });
    assert.equal(capped.json.foodItems.length, 5);

    const createdIds = created.map((f) => String(f._id));
    api.db.foods.docs = api.db.foods.docs.filter((f) => !createdIds.includes(String(f._id)));
});

test('feed rejects a malformed cursor', async () => {
    const res = await api.request('GET', '/api/food?cursor=nope', { cookie: userCookie });
    assert.equal(res.status, 400);
});

test('feed requires login', async () => {
    assert.equal((await api.request('GET', '/api/food')).status, 401);
});

test('like toggles and the feed reports isLiked for that user', async () => {
    const food = await seedFood(api.db, partner);

    const on = await api.request('POST', '/api/food/like', { cookie: userCookie, body: { foodId: food._id } });
    assert.equal(on.status, 201);
    assert.deepEqual(on.json, { liked: true, likeCount: 1 });

    const feed = await api.request('GET', '/api/food', { cookie: userCookie });
    assert.equal(feed.json.foodItems.find((f) => f._id === String(food._id)).isLiked, true);

    const partnerFeed = await api.request('GET', '/api/food', { cookie: partnerCookie });
    assert.equal(partnerFeed.json.foodItems.find((f) => f._id === String(food._id)).isLiked, false);

    const off = await api.request('POST', '/api/food/like', { cookie: userCookie, body: { foodId: food._id } });
    assert.equal(off.status, 200);
    assert.deepEqual(off.json, { liked: false, likeCount: 0 });
});

test('a duplicate-key race on like does not double count', async () => {
    const food = await seedFood(api.db, partner);
    api.db.likes.nextCreateError = Object.assign(new Error('E11000'), { code: 11000 });

    const res = await api.request('POST', '/api/food/like', { cookie: userCookie, body: { foodId: food._id } });
    assert.equal(res.status, 200);
    assert.equal(res.json.liked, true);
    assert.equal(api.db.foods.docs.find((f) => f._id.equals(food._id)).likeCount, 0);
});

test('save toggles and saved list carries the flags', async () => {
    const food = await seedFood(api.db, partner, { name: 'Dosa' });

    const on = await api.request('POST', '/api/food/save', { cookie: userCookie, body: { foodId: food._id } });
    assert.deepEqual(on.json, { saved: true, savesCount: 1 });

    const list = await api.request('GET', '/api/food/save', { cookie: userCookie });
    assert.equal(list.status, 200);
    const entry = list.json.savedFoods.find((s) => s.food._id === String(food._id));
    assert.equal(entry.food.isSaved, true);
    assert.equal(entry.food.name, 'Dosa');
});

test('like and save reject bad ids and partners', async () => {
    assert.equal((await api.request('POST', '/api/food/like', { cookie: userCookie, body: { foodId: 'bad' } })).status, 400);
    assert.equal((await api.request('POST', '/api/food/like', { cookie: userCookie })).status, 400);
    const missing = '0123456789abcdef01234567';
    assert.equal((await api.request('POST', '/api/food/save', { cookie: userCookie, body: { foodId: missing } })).status, 404);
    assert.equal((await api.request('POST', '/api/food/like', { cookie: partnerCookie, body: { foodId: missing } })).status, 403);
});

test('upload stores the video URL and ImageKit file id', async () => {
    const res = await api.request('POST', '/api/food', { cookie: partnerCookie, form: videoForm() });
    assert.equal(res.status, 201);
    assert.match(res.json.food.video, /^https:\/\/ik\.example\//);
    assert.ok(res.json.food.videoFileId);
    assert.equal(api.storage.uploads.at(-1).size, 1024);
});

test('upload rejects non-video files, the old field name, and missing names', async () => {
    let res = await api.request('POST', '/api/food', { cookie: partnerCookie, form: videoForm({ type: 'image/png' }) });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /MP4|WebM|MOV/i);

    res = await api.request('POST', '/api/food', { cookie: partnerCookie, form: videoForm({ fieldName: 'mama' }) });
    assert.equal(res.status, 400);

    res = await api.request('POST', '/api/food', { cookie: partnerCookie, form: videoForm({ name: '   ' }) });
    assert.equal(res.status, 400);
    assert.match(res.json.message, /name is required/);
});

test('upload over 50 MB is refused with 413', async () => {
    const res = await api.request('POST', '/api/food', { cookie: partnerCookie, form: videoForm({ size: 50 * 1024 * 1024 + 1 }) });
    assert.equal(res.status, 413);
});

test('customers cannot upload', async () => {
    const res = await api.request('POST', '/api/food', { cookie: userCookie, form: videoForm() });
    assert.equal(res.status, 403);
});

test('only the owning partner can edit a dish', async () => {
    const food = await seedFood(api.db, partner, { name: 'Old name' });

    const other = await api.request('PATCH', `/api/food/${food._id}`, { cookie: otherPartnerCookie, body: { name: 'Hijacked' } });
    assert.equal(other.status, 403);

    const empty = await api.request('PATCH', `/api/food/${food._id}`, { cookie: partnerCookie, body: {} });
    assert.equal(empty.status, 400);

    const tooLong = await api.request('PATCH', `/api/food/${food._id}`, { cookie: partnerCookie, body: { name: 'x'.repeat(101) } });
    assert.equal(tooLong.status, 400);

    const ok = await api.request('PATCH', `/api/food/${food._id}`, { cookie: partnerCookie, body: { name: '  New name ', description: '' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.json.food.name, 'New name');
    assert.equal(ok.json.food.description, '');
});

test('deleting a dish removes its likes, saves, comments and video file', async () => {
    const food = await seedFood(api.db, partner, { videoFileId: 'file-to-delete' });
    await api.db.likes.create({ user: user._id, food: food._id });
    await api.db.saves.create({ user: user._id, food: food._id });
    await api.db.comments.create({ user: user._id, food: food._id, text: 'yum' });

    const other = await api.request('DELETE', `/api/food/${food._id}`, { cookie: otherPartnerCookie });
    assert.equal(other.status, 403);

    const res = await api.request('DELETE', `/api/food/${food._id}`, { cookie: partnerCookie });
    assert.equal(res.status, 200);

    const sameFood = (doc) => String(doc.food) === String(food._id);
    assert.equal(api.db.foods.docs.some((f) => f._id.equals(food._id)), false);
    assert.equal(api.db.likes.docs.some(sameFood), false);
    assert.equal(api.db.saves.docs.some(sameFood), false);
    assert.equal(api.db.comments.docs.some(sameFood), false);
    assert.ok(api.storage.deleted.includes('file-to-delete'));
});

test('store page lists dishes newest-first', async () => {
    const res = await api.request('GET', `/api/food-partner/${partner._id}`, { cookie: userCookie });
    assert.equal(res.status, 200);
    const ids = res.json.foodPartner.foodItems.map((f) => f._id);
    assert.deepEqual(ids, [ ...ids ].sort().reverse());
    assert.equal(res.json.foodPartner.password, undefined);
});
