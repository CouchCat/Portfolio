// Loaded before the CSS so the page never flashes the wrong theme.
document.documentElement.dataset.theme =
  localStorage.getItem('demo-zetamac.theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
