const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '../data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

class Collection {
  constructor(name) {
    this.name = name;
    this.filePath = path.join(DATA_DIR, `${name}.json`);
    if (!fs.existsSync(this.filePath)) {
      fs.writeFileSync(this.filePath, JSON.stringify([], null, 2), 'utf-8');
    }
  }

  _read() {
    try {
      const data = fs.readFileSync(this.filePath, 'utf-8');
      return JSON.parse(data || '[]');
    } catch {
      return [];
    }
  }

  _write(items) {
    fs.writeFileSync(this.filePath, JSON.stringify(items, null, 2), 'utf-8');
  }

  _matches(item, query = {}) {
    for (const [key, val] of Object.entries(query)) {
      if (val === undefined || val === null) continue;
      if (key === 'isActive' && val === true) {
        if (item.isActive === false) return false;
        continue;
      }
      if (key === '_id') {
        if (item._id !== String(val) && item._id !== val?._id) return false;
      } else if (typeof val === 'object' && val.$in && Array.isArray(val.$in)) {
        const itemVal = String(item[key]);
        const inVals = val.$in.map(v => String(v._id || v));
        if (!inVals.includes(itemVal)) return false;
      } else {
        if (item[key] !== val) return false;
      }
    }
    return true;
  }

  _wrapDoc(doc) {
    if (!doc) return null;
    const cloned = { ...doc };
    if (this.name === 'users') {
      cloned.matchPassword = async function (entered) {
        return await bcrypt.compare(entered, this.password);
      };
    }
    return cloned;
  }

  async countDocuments(query = {}) {
    const items = this._read();
    return items.filter(it => this._matches(it, query)).length;
  }

  async deleteMany(query = {}) {
    if (Object.keys(query).length === 0) {
      this._write([]);
      return { acknowledged: true, deletedCount: 0 };
    }
    const items = this._read();
    const kept = items.filter(it => !this._matches(it, query));
    this._write(kept);
    return { acknowledged: true, deletedCount: items.length - kept.length };
  }

  async create(doc) {
    const items = this._read();
    const newDoc = {
      ...doc,
      _id: doc._id ? String(doc._id) : uuidv4(),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Auto hash password for users if plain text
    if (this.name === 'users' && newDoc.password && !newDoc.password.startsWith('$2a$') && !newDoc.password.startsWith('$2b$')) {
      const salt = await bcrypt.genSalt(10);
      newDoc.password = await bcrypt.hash(newDoc.password, salt);
    }

    // Defaults for equipment
    if (this.name === 'equipments') {
      if (newDoc.isActive === undefined) newDoc.isActive = true;
      if (!newDoc.assetId) {
        const deptCount = items.filter(it => it.department === newDoc.department).length;
        newDoc.assetId = `${newDoc.department}-${String(deptCount + 1).padStart(3, '0')}`;
      }
    }

    // Defaults for user
    if (this.name === 'users') {
      if (newDoc.isActive === undefined) newDoc.isActive = true;
    }

    // Auto stickerEligible for inspections
    if (this.name === 'inspections') {
      if (doc.overallResult) {
        newDoc.stickerEligible = doc.overallResult === 'pass';
      }
      if (newDoc.hasDefect === undefined) newDoc.hasDefect = false;
      if (newDoc.stickerIssued === undefined) newDoc.stickerIssued = false;
      if (newDoc.stickerAffixed === undefined) newDoc.stickerAffixed = false;
    }

    items.push(newDoc);
    this._write(items);
    return this._wrapDoc(newDoc);
  }

  async findByIdAndUpdate(id, update, options = {}) {
    const items = this._read();
    const sid = String(id);
    const idx = items.findIndex(it => it._id === sid);
    if (idx === -1) return null;

    if (update.password && !update.password.startsWith('$2a$') && !update.password.startsWith('$2b$')) {
      const salt = await bcrypt.genSalt(10);
      update.password = await bcrypt.hash(update.password, salt);
    }

    items[idx] = {
      ...items[idx],
      ...update,
      updatedAt: new Date().toISOString()
    };
    this._write(items);
    return this._wrapDoc(items[idx]);
  }

  async updateMany(query, update) {
    const items = this._read();
    let modifiedCount = 0;
    for (let i = 0; i < items.length; i++) {
      if (this._matches(items[i], query)) {
        items[i] = { ...items[i], ...update, updatedAt: new Date().toISOString() };
        modifiedCount++;
      }
    }
    this._write(items);
    return { acknowledged: true, modifiedCount };
  }

  find(query = {}) {
    return new QueryBuilder(this, query, false);
  }

  findOne(query = {}) {
    return new QueryBuilder(this, query, true);
  }

  findById(id) {
    return new QueryBuilder(this, { _id: String(id) }, true);
  }
}

class QueryBuilder {
  constructor(collection, query, isSingle = false) {
    this.collection = collection;
    this.query = query;
    this.isSingle = isSingle;
    this._sort = null;
    this._select = null;
    this._populates = [];
    this._limit = null;
  }

  sort(sortObj) {
    this._sort = sortObj;
    return this;
  }

  select(selectStr) {
    this._select = selectStr;
    return this;
  }

  populate(field, selectStr) {
    this._populates.push({ field, selectStr });
    return this;
  }

  limit(num) {
    this._limit = num;
    return this;
  }

  async _exec() {
    let items = this.collection._read().filter(it => this.collection._matches(it, this.query));

    // Sort
    if (this._sort) {
      const [field, direction] = Object.entries(this._sort)[0];
      const dir = direction === -1 || direction === 'desc' ? -1 : 1;
      items.sort((a, b) => {
        if (a[field] < b[field]) return -1 * dir;
        if (a[field] > b[field]) return 1 * dir;
        return 0;
      });
    }

    // Limit
    if (this._limit) {
      items = items.slice(0, this._limit);
    }

    // Populate
    if (this._populates.length > 0) {
      const eqCol = new Collection('equipments');
      const userCol = new Collection('users');
      const allEq = eqCol._read();
      const allUsers = userCol._read();

      items = items.map(it => {
        const itemCopy = { ...it };
        for (const pop of this._populates) {
          if (pop.field === 'equipment' && itemCopy.equipment) {
            const eq = allEq.find(e => e._id === String(itemCopy.equipment));
            itemCopy.equipment = eq || null;
          } else if (pop.field === 'inspector' && itemCopy.inspector) {
            const u = allUsers.find(u => u._id === String(itemCopy.inspector));
            itemCopy.inspector = u ? { _id: u._id, name: u.name, employeeId: u.employeeId, department: u.department } : null;
          } else if (pop.field === 'requestedBy' && itemCopy.requestedBy) {
            const u = allUsers.find(u => u._id === String(itemCopy.requestedBy));
            itemCopy.requestedBy = u ? { _id: u._id, name: u.name } : null;
          } else if (pop.field === 'approvedBy' && itemCopy.approvedBy) {
            const u = allUsers.find(u => u._id === String(itemCopy.approvedBy));
            itemCopy.approvedBy = u ? { _id: u._id, name: u.name } : null;
          }
        }
        return itemCopy;
      });
    }

    // Single or Multiple
    if (this.isSingle) {
      const single = items[0] ? this.collection._wrapDoc(items[0]) : null;
      if (single && this._select && this._select.includes('-password')) {
        delete single.password;
      }
      return single;
    }

    return items.map(it => {
      const wrapped = this.collection._wrapDoc(it);
      if (this._select && this._select.includes('-password')) {
        delete wrapped.password;
      }
      return wrapped;
    });
  }

  // Promise support
  then(resolve, reject) {
    return this._exec().then(resolve, reject);
  }

  catch(reject) {
    return this._exec().catch(reject);
  }
}

const collections = {
  User: new Collection('users'),
  Equipment: new Collection('equipments'),
  Inspection: new Collection('inspections'),
  StickerRecord: new Collection('stickers'),
};

module.exports = {
  getCollection: (name) => collections[name],
  collections
};
