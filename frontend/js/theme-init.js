// Skrip blocking di <head> agar tema tersimpan diterapkan sebelum CSS dirender.
(function () {
  var preference = 'system';
  try {
    var saved = window.localStorage.getItem('vault-theme');
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      preference = saved;
    }
  } catch (error) {}
  var prefersDark = false;
  try {
    prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (error) {}
  var resolved =
    preference === 'dark' || (preference === 'system' && prefersDark)
      ? 'dark'
      : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.setAttribute(
    'data-theme-preference',
    preference,
  );
  var themeColorMeta = document.getElementById('theme-color-meta');
  if (themeColorMeta) {
    themeColorMeta.setAttribute(
      'content',
      resolved === 'dark' ? '#1d1b18' : '#fbf8f2',
    );
  }
})();
