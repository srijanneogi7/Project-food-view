const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Types } = require('mongoose');

const likeModel = require('../src/models/likes.model');
const saveModel = require('../src/models/save.model');
const commentModel = require('../src/models/comment.model');
const foodModel = require('../src/models/food.model');

const hasUniqueUserFoodIndex = (model) =>
    model.schema.indexes().some(([ fields, options ]) =>
        fields.user === 1 && fields.food === 1 && options?.unique === true)

test('likes and saves have a unique (user, food) index', () => {
    assert.equal(hasUniqueUserFoodIndex(likeModel), true);
    assert.equal(hasUniqueUserFoodIndex(saveModel), true);
});

test('a comment needs exactly one author', async () => {
    const food = new Types.ObjectId();

    await assert.rejects(new commentModel({ food, text: 'hi' }).validate(), /exactly one/i);
    await assert.rejects(
        new commentModel({ food, text: 'hi', user: new Types.ObjectId(), foodPartner: new Types.ObjectId() }).validate(),
        /exactly one/i
    );
    await new commentModel({ food, text: 'hi', user: new Types.ObjectId() }).validate();
    await new commentModel({ food, text: 'hi', foodPartner: new Types.ObjectId() }).validate();
});

test('comment text is trimmed and capped at 500 characters', async () => {
    const base = { food: new Types.ObjectId(), user: new Types.ObjectId() };
    await assert.rejects(new commentModel({ ...base, text: 'x'.repeat(501) }).validate());
    assert.equal(new commentModel({ ...base, text: '  tasty  ' }).text, 'tasty');
});

test('food keeps the ImageKit file id and timestamps', () => {
    assert.ok(foodModel.schema.path('videoFileId'));
    assert.ok(foodModel.schema.path('createdAt'));
    assert.ok(foodModel.schema.path('commentsCount'));
});
