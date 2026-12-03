// Helpers de almacenamiento para las funciones (solo servidor).

/**
 * Lee un registro, le aplica `change` y lo guarda solo si nadie lo modificó en el medio
 * (escritura condicional por etag). Si otro proceso lo cambió, vuelve a leer y reintenta.
 * `change` recibe el valor actual y devuelve el nuevo; si lanza un error, no se guarda nada.
 * Devuelve el valor guardado, o null si el registro no existe.
 */
export async function updateJSON(store, key, change, {attempts = 4} = {}) {
  for (let i = 0; i < attempts; i++) {
    const current = await store.getWithMetadata(key, {type: 'json'});
    if (!current || current.data == null) return null;
    const next = change(current.data);
    const result = await store.setJSON(key, next, {onlyIfMatch: current.etag});
    if (result?.modified !== false) return next;
  }
  throw new Error('No pudimos guardar el cambio porque el pedido se estaba modificando. Intentá de nuevo.');
}
