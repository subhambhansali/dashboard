'use strict';
// Adds an eye button that shows or hides the password to every password box on the page.
const eye = slash => '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
  + '<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.2"/>' + (slash ? '<path d="M4 3l16 18"/>' : '') + '</svg>';
for (const input of document.querySelectorAll('input[type=password]')) {
  const name = input.closest('label').textContent.trim();
  const box = document.createElement('span');
  const button = document.createElement('button');
  box.className = 'pw';
  button.type = 'button';
  const set = shown => {
    input.type = shown ? 'text' : 'password';
    button.innerHTML = eye(shown);
    button.title = (shown ? 'Hide ' : 'Show ') + name.toLowerCase();
    button.setAttribute('aria-label', button.title);
  };
  input.setAttribute('aria-label', name);
  input.spellcheck = false;
  input.autocapitalize = 'none';
  input.before(box);
  box.append(input, button);
  set(false);
  button.addEventListener('click', () => { set(input.type === 'password'); input.focus(); });
  // Hidden again before sending, so the browser does not remember it as ordinary text.
  input.form.addEventListener('submit', () => set(false));
}
