function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function isValidEmail(email) {
  const value = normalizeEmail(email);
  if (value.length > 254) {
    return false;
  }

  const [localPart, ...domainParts] = value.split('@');
  if (
    !localPart ||
    localPart.length > 64 ||
    localPart.startsWith('.') ||
    localPart.endsWith('.') ||
    localPart.includes('..') ||
    domainParts.length !== 1 ||
    !domainParts[0]
  ) {
    return false;
  }

  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/i.test(localPart)) {
    return false;
  }

  const domainLabels = domainParts[0].split('.');
  return (
    domainLabels.length > 1 &&
    domainLabels.every(
      (label) =>
        label.length <= 63 &&
        /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label),
    )
  );
}

function isValidPassword(password) {
  return (
    typeof password === 'string' &&
    password.length >= 10 &&
    password.length <= 128
  );
}

function cleanDisplayName(displayName) {
  if (typeof displayName !== 'string') {
    return '';
  }

  return displayName
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .trim();
}

function isValidDisplayName(displayName) {
  const value = cleanDisplayName(displayName);
  return value.length >= 1 && value.length <= 80;
}

module.exports = {
  normalizeEmail,
  isValidEmail,
  isValidPassword,
  isValidDisplayName,
  cleanDisplayName,
};
