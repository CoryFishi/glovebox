/** How long to wait before the next try to load the core, unless the connection comes back or somebody asks for it before. */
const AGAIN = 5000;

/** Says that the page can't be there yet, and waits until it is worth another try. Without the core there is nothing else that could say it. */
export function missing(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, AGAIN);
    addEventListener('online', () => resolve(), { once: true });
    const root = globalThis.document?.getElementById('root');
    if (!root) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button';
    button.textContent = 'Try again';
    button.addEventListener('click', () => resolve());
    if (root.firstChild) return root.querySelector('button')?.replaceWith(button);
    const about = document.createElement('p');
    about.setAttribute('role', 'alert');
    about.textContent = 'Glovebox couldn’t load. Check your connection. It keeps trying by itself.';
    const said = document.createElement('main');
    said.className = 'missing';
    said.append(about, button);
    // The page takes its place once it is there.
    root.append(said);
  });
}
