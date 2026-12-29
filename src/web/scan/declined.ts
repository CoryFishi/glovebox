/** Names of cars that Glovebox added by itself and the owner took back. Otherwise the next start would add them again. */
export const recallDeclined = (): string[] => {
  try {
    const names: unknown = JSON.parse(localStorage.getItem('declined-cars') ?? '[]');
    return Array.isArray(names) ? names.map(String) : [];
  } catch {
    return [];
  }
};

export const rememberDeclined = (names: readonly string[]): void => {
  try {
    localStorage.setItem('declined-cars', JSON.stringify(names));
  } catch {}
};
