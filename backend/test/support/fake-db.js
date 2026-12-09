// In-memory stand-in for the Mongoose models, implementing only the query
// methods the controllers and middleware actually call.

const { Types } = require('mongoose');

const asKey = (value) => (value == null ? value : String(value));

const isOperatorObject = (value) =>
    value !== null &&
    typeof value === 'object' &&
    !(value instanceof Types.ObjectId) &&
    !(value instanceof Date) &&
    !Array.isArray(value);

function compare(a, b) {
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    const x = asKey(a);
    const y = asKey(b);
    return x < y ? -1 : x > y ? 1 : 0;
}

function matches(doc, filter = {}) {
    return Object.entries(filter).every(([ field, condition ]) => {
        const value = doc[ field ];
        if (!isOperatorObject(condition)) return asKey(value) === asKey(condition);
        return Object.entries(condition).every(([ op, arg ]) => {
            if (op === '$lt') return value != null && compare(value, arg) < 0;
            if (op === '$gt') return value != null && compare(value, arg) > 0;
            if (op === '$in') return arg.map(asKey).includes(asKey(value));
            throw new Error(`fake-db: unsupported operator ${op}`);
        });
    });
}

function pickFields(source, select) {
    if (!source) return source;
    const copy = { ...source };
    if (typeof select !== 'string' || !select.trim()) return copy;
    const fields = select.trim().split(/\s+/);
    if (fields.every((f) => f.startsWith('-'))) {
        for (const f of fields) delete copy[ f.slice(1) ];
        return copy;
    }
    const picked = { _id: source._id };
    for (const f of fields) picked[ f ] = source[ f ];
    return picked;
}

function applyUpdate(doc, update) {
    for (const [ field, amount ] of Object.entries(update.$inc ?? {})) {
        doc[ field ] = (doc[ field ] ?? 0) + amount;
    }
    for (const [ field, value ] of Object.entries(update.$set ?? {})) {
        doc[ field ] = value;
    }
}

class FakeQuery {
    constructor(db, resolve) {
        this.db = db;
        this.resolve = resolve;
        this.ops = { sort: null, limit: null, select: null, populate: [], lean: false };
    }

    sort(spec) { this.ops.sort = spec; return this; }
    limit(n) { this.ops.limit = n; return this; }
    select(spec) { this.ops.select = spec; return this; }
    populate(path, select) { this.ops.populate.push({ path, select }); return this; }
    lean() { this.ops.lean = true; return this; }

    shape(doc) {
        if (!doc) return doc;
        const { select, populate, lean } = this.ops;
        if (!lean && !select && populate.length === 0) return doc;
        const out = pickFields(doc, select);
        for (const { path, select: refSelect } of populate) {
            out[ path ] = this.db.resolveRef(path, out[ path ], refSelect);
        }
        if (!lean) this.db.attachMethods(out);
        return out;
    }

    exec() {
        let result = this.resolve();
        if (Array.isArray(result)) {
            if (this.ops.sort) {
                const [ [ field, direction ] ] = Object.entries(this.ops.sort);
                result = [ ...result ].sort((a, b) => compare(a[ field ], b[ field ]) * direction);
            }
            if (this.ops.limit != null) result = result.slice(0, this.ops.limit);
            return result.map((doc) => this.shape(doc));
        }
        return this.shape(result);
    }

    then(onFulfilled, onRejected) {
        return Promise.resolve().then(() => this.exec()).then(onFulfilled, onRejected);
    }
}

class FakeModel {
    constructor(db, name, { defaults = {}, unique = null } = {}) {
        this.db = db;
        this.name = name;
        this.defaults = defaults;
        this.unique = unique;
        this.docs = [];
        this.nextCreateError = null;
    }

    query(resolve) { return new FakeQuery(this.db, resolve); }
    first(filter) { return this.docs.find((doc) => matches(doc, filter)) ?? null; }

    find(filter = {}) { return this.query(() => this.docs.filter((doc) => matches(doc, filter))); }
    findById(id) { return this.query(() => this.first({ _id: id })); }
    findOne(filter = {}) { return this.query(() => this.first(filter)); }

    async create(data) {
        if (this.nextCreateError) {
            const err = this.nextCreateError;
            this.nextCreateError = null;
            throw err;
        }
        if (this.unique && this.first(Object.fromEntries(this.unique.map((f) => [ f, data[ f ] ])))) {
            throw Object.assign(new Error(`E11000 duplicate key in ${this.name}`), { code: 11000 });
        }
        const doc = { _id: new Types.ObjectId(), ...this.defaults };
        for (const [ field, value ] of Object.entries(data)) {
            if (value !== undefined) doc[ field ] = value;
        }
        doc.createdAt = new Date();
        doc.updatedAt = doc.createdAt;
        this.db.attachMethods(doc);
        this.docs.push(doc);
        // like Mongoose, populate() on the returned document must not touch what's stored
        return this.db.attachMethods({ ...doc });
    }

    async findOneAndDelete(filter) {
        const doc = this.first(filter);
        if (doc) this.docs = this.docs.filter((d) => d !== doc);
        return doc;
    }

    async findOneAndUpdate(filter, update) {
        const doc = this.first(filter);
        if (doc) applyUpdate(doc, update);
        return doc;
    }

    async findByIdAndUpdate(id, update) {
        return this.findOneAndUpdate({ _id: id }, update);
    }

    async deleteMany(filter = {}) {
        const before = this.docs.length;
        this.docs = this.docs.filter((doc) => !matches(doc, filter));
        return { deletedCount: before - this.docs.length };
    }

    async deleteOne(filter = {}) {
        const doc = this.first(filter);
        if (doc) this.docs = this.docs.filter((d) => d !== doc);
        return { deletedCount: doc ? 1 : 0 };
    }
}

function createFakeDb() {
    const db = {
        refs: {},
        resolveRef(path, value, select) {
            const model = db.refs[ path ];
            if (!model || value == null) return value;
            if (typeof value === 'object' && !(value instanceof Types.ObjectId)) return value;
            return pickFields(model.first({ _id: value }), select);
        },
        attachMethods(doc) {
            const methods = {
                async save() { doc.updatedAt = new Date(); return doc; },
                async populate(specs) {
                    for (const { path, select } of [].concat(specs)) {
                        doc[ path ] = db.resolveRef(path, doc[ path ], select);
                    }
                    return doc;
                },
                toObject() { return { ...doc }; },
                toJSON() { return { ...doc }; },
            };
            for (const [ name, fn ] of Object.entries(methods)) {
                Object.defineProperty(doc, name, { value: fn, enumerable: false, configurable: true });
            }
            return doc;
        },
    };

    db.users = new FakeModel(db, 'users');
    db.foodPartners = new FakeModel(db, 'foodpartners');
    db.foods = new FakeModel(db, 'foods', { defaults: { likeCount: 0, savesCount: 0, commentsCount: 0 } });
    db.likes = new FakeModel(db, 'likes', { unique: [ 'user', 'food' ] });
    db.saves = new FakeModel(db, 'saves', { unique: [ 'user', 'food' ] });
    db.comments = new FakeModel(db, 'comments');

    db.refs = { user: db.users, foodPartner: db.foodPartners, food: db.foods };
    return db;
}

module.exports = { createFakeDb };
