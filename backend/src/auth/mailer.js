const nodemailer = require('nodemailer');
const config = require('../config');

const sentMessages = [];

function createTransport() {
  if (config.mailTransport === 'json') {
    return nodemailer.createTransport({ jsonTransport: true });
  }
  if (config.mailTransport === 'memory') {
    return nodemailer.createTransport({
      name: 'bookmark-vault-memory',
      version: '1.0.0',
      send(mail, callback) {
        callback(null, {
          envelope: mail.message.getEnvelope(),
          messageId: mail.message.messageId,
          response: '250 Message accepted',
        });
      },
    });
  }

  const secure = config.smtpPort === 465;
  return nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure,
    requireTLS: !secure,
    tls: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    },
    ...(config.smtpUser
      ? { auth: { user: config.smtpUser, pass: config.smtpPass } }
      : {}),
  });
}

const transport = createTransport();

function emailUrl(path, token) {
  const url = new URL(path, `${config.appBaseUrl}/`);
  url.searchParams.set('token', token);
  return url.toString();
}

async function sendEmail({ to, subject, text }) {
  const message = {
    from: config.smtpFrom,
    to,
    subject,
    text,
  };
  if (['json', 'memory'].includes(config.mailTransport)) {
    sentMessages.push(message);
  }

  try {
    return await transport.sendMail(message);
  } catch (error) {
    // Jangan teruskan detail server SMTP/error mentah ke pemanggil atau log.
    const code =
      typeof error?.code === 'string' && error.code.trim()
        ? error.code.trim()
        : 'EMAIL_SEND_ERROR';
    console.error(`Email delivery failed (${code}).`);
    const safeError = new Error('Gagal mengirim email.');
    safeError.code = code;
    throw safeError;
  }
}

function sendVerificationEmail({ to, token }) {
  const url = emailUrl('/verify-email', token);
  return sendEmail({
    to,
    subject: 'Verifikasi email Bookmark Vault',
    text: `Verifikasi alamat email Anda melalui tautan berikut:\n${url}`,
  });
}

function sendPasswordResetEmail({ to, token }) {
  const url = emailUrl('/reset-password', token);
  return sendEmail({
    to,
    subject: 'Atur ulang kata sandi Bookmark Vault',
    text: `Atur ulang kata sandi melalui tautan berikut:\n${url}`,
  });
}

function sendInviteEmail({ to, token }) {
  const url = new URL('/', `${config.appBaseUrl}/`);
  url.searchParams.set('invite', token);
  return sendEmail({
    to,
    subject: 'Undangan Bookmark Vault',
    text: `Anda diundang bergabung ke Bookmark Vault:\n${url.toString()}`,
  });
}

function getSentMessages() {
  return sentMessages.slice();
}

function clearSentMessages() {
  sentMessages.length = 0;
}

module.exports = {
  createTransport,
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendInviteEmail,
  getSentMessages,
  clearSentMessages,
};
