const test = require('node:test');
const assert = require('node:assert/strict');
const {
  actorRole, isManager, canAssign, canManage, canReviewOwn, roleChangeError,
} = require('../utils/roles');

const reqAs = (role, id = 'actor', system_role = 'USER') => ({
  user: { id, system_role },
  membership: { role },
});
const member = (role, user_id = 'target') => ({ role, user_id });

test('a super admin has no extra power inside a company', () => {
  assert.equal(actorRole(reqAs('EMPLOYEE', 'x', 'SUPER_ADMIN')), 'EMPLOYEE');
});

test('only owners and admins can invite or assign; managers and employees cannot', () => {
  assert.equal(canAssign(reqAs('OWNER'), 'OWNER'), true);
  assert.equal(canAssign(reqAs('OWNER'), 'ADMIN'), true);
  assert.equal(canAssign(reqAs('ADMIN'), 'ADMIN'), false);
  assert.equal(canAssign(reqAs('ADMIN'), 'OWNER'), false);
  assert.equal(canAssign(reqAs('ADMIN'), 'MANAGER'), true);
  assert.equal(canAssign(reqAs('ADMIN'), 'EMPLOYEE'), true);
  for (const role of ['OWNER', 'ADMIN', 'MANAGER', 'EMPLOYEE']) {
    assert.equal(canAssign(reqAs('MANAGER'), role), false, `manager assigning ${role}`);
    assert.equal(canAssign(reqAs('EMPLOYEE'), role), false, `employee assigning ${role}`);
  }
});

test('owners are never manageable and admins cannot touch admins', () => {
  assert.equal(canManage(reqAs('OWNER'), member('OWNER')), false);
  assert.equal(canManage(reqAs('ADMIN'), member('ADMIN')), false);
  assert.equal(canManage(reqAs('ADMIN'), member('OWNER')), false);
  assert.equal(canManage(reqAs('OWNER'), member('ADMIN')), true);
  assert.equal(canManage(reqAs('ADMIN'), member('EMPLOYEE')), true);
  assert.equal(canManage(reqAs('MANAGER'), member('EMPLOYEE')), false);
});

test('roleChangeError enforces the hierarchy', () => {
  assert.match(roleChangeError(reqAs('OWNER'), member('OWNER'), 'EMPLOYEE'), /cannot be demoted/);
  assert.match(roleChangeError(reqAs('OWNER'), member('EMPLOYEE'), 'BOSS'), /Invalid role/);
  assert.match(roleChangeError(reqAs('OWNER', 'me'), member('ADMIN', 'me'), 'EMPLOYEE'), /own role/);
  assert.match(roleChangeError(reqAs('ADMIN'), member('EMPLOYEE'), 'ADMIN'), /cannot assign/);
  assert.match(roleChangeError(reqAs('ADMIN'), member('ADMIN'), 'EMPLOYEE'), /cannot assign/);
  assert.match(roleChangeError(reqAs('MANAGER'), member('EMPLOYEE'), 'MANAGER'), /cannot assign/);
  assert.equal(roleChangeError(reqAs('OWNER'), member('EMPLOYEE'), 'OWNER'), null);
  assert.equal(roleChangeError(reqAs('ADMIN'), member('EMPLOYEE'), 'MANAGER'), null);
});

test('manager scope and self-review', () => {
  assert.equal(isManager(reqAs('MANAGER')), true);
  assert.equal(isManager(reqAs('EMPLOYEE')), false);
  assert.equal(canReviewOwn(reqAs('OWNER')), true);
  assert.equal(canReviewOwn(reqAs('ADMIN')), false);
  assert.equal(canReviewOwn(reqAs('MANAGER')), false);
});
