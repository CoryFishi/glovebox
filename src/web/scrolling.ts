/** Marks whatever is being scrolled, also with the keyboard, so its scrollbar shows for that moment. */
export function markScrolling(): void {
  const timers = new Map<Element, ReturnType<typeof setTimeout>>();
  const mark = ({ target }: Event) => {
    const element = target instanceof Element ? target : document.documentElement;
    clearTimeout(timers.get(element));
    element.setAttribute('data-scrolling', '');
    const rest = () => {
      element.removeAttribute('data-scrolling');
      timers.delete(element);
    };
    timers.set(element, setTimeout(rest, 800));
  };
  addEventListener('scroll', mark, { capture: true, passive: true });
}
