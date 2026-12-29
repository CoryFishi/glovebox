/** What IndexedDB needs to be read like the rest of the code. */

export async function openDatabase(name: string, stores: (database: IDBDatabase) => void, onClose: () => void): Promise<IDBDatabase> {
  const opening = indexedDB.open(name, 1);
  opening.onupgradeneeded = () => stores(opening.result);
  const database = await finished(opening);
  database.onclose = onClose;
  return database;
}

export const finished = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export const completed = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error);
    // At once, because the page may be about to close.
    transaction.commit();
  });
