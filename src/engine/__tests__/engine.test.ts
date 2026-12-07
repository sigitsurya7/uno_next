import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runEngineSelfTests } from '../selfTests';

for (const r of runEngineSelfTests()) {
  test(r.name, () => {
    assert.ok(r.pass, r.detail);
  });
}
