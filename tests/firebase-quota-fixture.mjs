import assert from 'node:assert/strict';

export function database() {
  const rows = new Map();
  let pending = Promise.resolve(), failure;
  const snapshot = path => ({exists: rows.has(path), data: () => structuredClone(rows.get(path))});
  const reference = path => ({path, async get() { if (failure) throw failure; return snapshot(path); }});
  return {
    rows,
    fail(error) { failure = error; },
    collection: name => ({doc: id => reference(`${name}/${id}`)}),
    runTransaction(fn) {
      const result = pending.then(async () => {
        if (failure) throw failure;
        const staged = new Map();
        let writing = false;
        const value = await fn({
          async get(ref) { assert.equal(writing, false, 'all reads precede writes'); return snapshot(ref.path); },
          create(ref, data) { assert.ok(!rows.has(ref.path)); this.set(ref, data); },
          set(ref, data) { writing = true; staged.set(ref.path, structuredClone(data)); },
        });
        for (const [path, data] of staged) rows.set(path, data);
        return value;
      });
      pending = result.catch(() => {});
      return result;
    },
  };
}
