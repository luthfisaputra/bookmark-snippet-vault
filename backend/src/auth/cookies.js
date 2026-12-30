const config = require('../config');

const SESSION_COOKIE_NAME = 'vault_session';

function parseCookies(request) {
  const header =
    typeof request === 'string' ? request : request?.headers?.cookie || '';
  const cookies = {};

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) {
      continue;
    }

    const name = part.slice(0, separator).trim();
    if (!name || Object.hasOwn(cookies, name)) {
      continue;
    }

    const rawValue = part.slice(separator + 1).trim();
    try {
      cookies[name] = decodeURIComponent(rawValue);
    } catch {
      cookies[name] = rawValue;
    }
  }

  return cookies;
}

function getCookie(request, name) {
  return parseCookies(request)[name];
}

function writeSessionCookie(response, token, maxAge) {
  const cookie = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (config.cookieSecure) {
    cookie.push('Secure');
  }

  if (typeof response.append === 'function') {
    response.append('Set-Cookie', cookie.join('; '));
  } else {
    response.setHeader('Set-Cookie', cookie.join('; '));
  }
}

function setSessionCookie(
  response,
  token,
  maxAge = config.sessionTtlDays * 24 * 60 * 60,
) {
  writeSessionCookie(response, token, maxAge);
}

function clearSessionCookie(response) {
  writeSessionCookie(response, '', 0);
}

module.exports = {
  SESSION_COOKIE_NAME,
  parseCookies,
  getCookie,
  setSessionCookie,
  clearSessionCookie,
};
