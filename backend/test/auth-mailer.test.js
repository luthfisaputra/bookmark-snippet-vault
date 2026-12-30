const { test } = require('node:test');
const assert = require('node:assert/strict');
require('./helpers/env');
process.env.NODE_ENV = 'test';
process.env.MAIL_TRANSPORT = 'memory';
process.env.APP_BASE_URL = 'https://vault.example';

const {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendInviteEmail,
  getSentMessages,
  clearSentMessages,
} = require('../src/auth/mailer');

test('memory mail transport captures verification, reset, and invite links', async () => {
  clearSentMessages();
  await sendVerificationEmail({ to: 'user@example.com', token: 'verify-token' });
  await sendPasswordResetEmail({ to: 'user@example.com', token: 'reset-token' });
  await sendInviteEmail({ to: 'user@example.com', token: 'invite-token' });

  const messages = getSentMessages();
  assert.equal(messages.length, 3);
  assert.match(messages[0].text, /https:\/\/vault\.example\/verify-email\?token=verify-token/);
  assert.match(messages[1].text, /https:\/\/vault\.example\/reset-password\?token=reset-token/);
  assert.match(messages[2].text, /https:\/\/vault\.example\/\?invite=invite-token/);
  assert.equal(messages[0].to, 'user@example.com');
});
