// 端末内保存(IndexedDB)。docs=書き込みと構成, files=元PDF, kv=設定
let dbp;
const db = () => (dbp ||= new Promise((ok, ng) => {
  const r = indexedDB.open('zumen-markup', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('docs', { keyPath: 'id' }); r.result.createObjectStore('files'); r.result.createObjectStore('kv'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; ng(r.error); };
}));
async function run(stores, mode, fn) {
  const d = await db();
  return new Promise((ok, ng) => { const t = d.transaction(stores, mode); let v; const r = fn(t); if (r) r.onsuccess = () => { v = r.result; }; t.oncomplete = () => ok(v); t.onerror = t.onabort = () => ng(t.error || new Error('保存できませんでした')); });
}
export const getDoc = (id) => run(['docs'], 'readonly', (t) => t.objectStore('docs').get(id));
export const putDoc = (doc) => run(['docs'], 'readwrite', (t) => { t.objectStore('docs').put(doc); });
export const listDocs = async () => (await run(['docs'], 'readonly', (t) => t.objectStore('docs').getAll())).sort((a, b) => b.updated - a.updated);
export const getFile = (id) => run(['files'], 'readonly', (t) => t.objectStore('files').get(id));
export const putFile = (id, bytes) => run(['files'], 'readwrite', (t) => { t.objectStore('files').put(bytes, id); });
export const delFile = (id) => run(['files'], 'readwrite', (t) => { t.objectStore('files').delete(id); });
export const delDoc = (doc) => run(['docs', 'files', 'kv'], 'readwrite', (t) => { t.objectStore('docs').delete(doc.id); t.objectStore('kv').delete('hx:' + doc.id); t.objectStore('kv').delete(IDBKeyRange.bound(`h:${doc.id}:`, `h:${doc.id}:\uffff`)); for (const s of doc.sources) t.objectStore('files').delete(s); });
export const kvGet = (k) => run(['kv'], 'readonly', (t) => t.objectStore('kv').get(k));
export const kvSet = (k, v) => run(['kv'], 'readwrite', (t) => { t.objectStore('kv').put(v, k); });
export const kvDel = (k) => run(['kv'], 'readwrite', (t) => { t.objectStore('kv').delete(k); });
