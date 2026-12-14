// Public login identifiers. Firebase verifies the password and the gateway pins the UID.
export const TEST_USER_NAME = 'TestUser02';
export const TEST_USER_EMAIL = 'testuser02@planview-ecf9b.invalid';
export const TEST_ACCOUNTS = Object.freeze([
  Object.freeze({name: TEST_USER_NAME, email: TEST_USER_EMAIL}),
  Object.freeze({name: 'testuser03', email: 'testuser03@planview-ecf9b.invalid'}),
]);

export function isTestUserName(name) {
  return TEST_ACCOUNTS.some(account => account.name === name);
}

export function pinnedTestAccount(uid, firstUid, thirdUid) {
  if (!uid || firstUid === thirdUid) return null;
  if (uid === firstUid) return TEST_ACCOUNTS[0];
  if (uid === thirdUid) return TEST_ACCOUNTS[1];
  return null;
}

export function reservedTester(token, firstUid, thirdUid) {
  return Boolean(token?.uid && (token.uid === firstUid || token.uid === thirdUid ||
    TEST_ACCOUNTS.some(account => account.email === String(token.email || '').toLowerCase())));
}

export function accessAllowed(token, emails, firstUid = '', thirdUid = '', ownerUid = '') {
  if (!token?.uid) return false;
  if (reservedTester(token, firstUid, thirdUid)) {
    const account = pinnedTestAccount(token.uid, firstUid, thirdUid);
    return Boolean(account && token.uid !== ownerUid && token.email === account.email &&
      token.firebase?.sign_in_provider === 'password');
  }
  return token.email_verified === true && new Set(emails.split(',').map(s => s.trim().toLowerCase()).filter(Boolean))
    .has(String(token.email || '').toLowerCase());
}
