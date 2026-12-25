'use strict';
// Adds a Show / Hide button to every password box on the page.
for (const input of document.querySelectorAll('input[type=password]')) {
  const name = input.closest('label').textContent.trim();
  const box = document.createElement('span');
  const button = document.createElement('button');
  box.className = 'pw';
  button.type = 'button';
  const set = shown => {
    input.type = shown ? 'text' : 'password';
    button.textContent = shown ? 'Hide' : 'Show';
    button.setAttribute('aria-label', button.textContent + ' ' + name.toLowerCase());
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
