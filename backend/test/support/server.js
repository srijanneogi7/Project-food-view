// Boots the real Express app with the database and ImageKit swapped for in-memory fakes.
// Each test file runs in its own process, so every file gets a fresh app and fresh data.

const path = require('path');
const Module = require('module');
const jwt = require('jsonwebtoken');
const { createFakeDb } = require('./fake-db');

process.env.JWT_SECRET ||= 'test-secret';

const SRC = path.join(__dirname, '..', '..', 'src');

function stubModule(relativePath, exports) {
    const filename = require.resolve(path.join(SRC, relativePath));
    const stub = new Module(filename);
    stub.filename = filename;
    stub.loaded = true;
    stub.exports = exports;
    require.cache[ filename ] = stub;
}

function createStorage() {
    let counter = 0;
    const storage = {
        uploads: [],
        deleted: [],
        async uploadFile(buffer, fileName) {
            counter += 1;
            storage.uploads.push({ size: buffer.length, fileName });
            return { url: `https://ik.example/video-${counter}.mp4`, fileId: `file-${counter}` };
        },
        async deleteFile(fileId) {
            storage.deleted.push(fileId);
        },
    };
    return storage;
}

async function startApp() {
    const db = createFakeDb();
    const storage = createStorage();

    stubModule('models/user.model', db.users);
    stubModule('models/foodpartner.model', db.foodPartners);
    stubModule('models/food.model', db.foods);
    stubModule('models/likes.model', db.likes);
    stubModule('models/save.model', db.saves);
    stubModule('models/comment.model', db.comments);
    stubModule('services/storage.service', storage);

    const app = require(path.join(SRC, 'app'));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const baseUrl = `http://127.0.0.1:${server.address().port}`;

    function request(method, url, { body, cookie, form, headers = {} } = {}) {
        const init = { method, headers: { ...headers } };
        if (cookie) init.headers.cookie = cookie;
        if (form) {
            init.body = form;
        } else if (body !== undefined) {
            init.headers[ 'content-type' ] = 'application/json';
            init.body = typeof body === 'string' ? body : JSON.stringify(body);
        }
        return fetch(baseUrl + url, init).then(async (res) => {
            const text = await res.text();
            let json = null;
            try { json = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
            return { status: res.status, headers: res.headers, json, text };
        });
    }

    const close = () => new Promise((resolve) => server.close(resolve));

    return { db, storage, request, close };
}

const cookieFor = (account) => `token=${jwt.sign({ id: String(account._id) }, process.env.JWT_SECRET, { expiresIn: '1h' })}`;

async function seedUser(db, fields = {}) {
    return db.users.create({ fullName: 'Asha Rao', email: `user${db.users.docs.length}@test.dev`, password: 'x', ...fields });
}

async function seedPartner(db, fields = {}) {
    return db.foodPartners.create({
        name: 'Spice Hub',
        email: `store${db.foodPartners.docs.length}@test.dev`,
        password: 'x',
        phone: '9999999999',
        address: '1 MG Road',
        contactName: 'Ravi',
        ...fields,
    });
}

async function seedFood(db, partner, fields = {}) {
    return db.foods.create({ name: 'Biryani', description: 'Spicy', video: 'https://ik.example/v.mp4', videoFileId: 'seed-file', foodPartner: partner._id, ...fields });
}

module.exports = { startApp, cookieFor, seedUser, seedPartner, seedFood };
