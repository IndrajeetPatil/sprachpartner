/**
 * A random id for stored records.
 * @returns A UUID.
 */
function newId(): string {
  return crypto.randomUUID();
}

export { newId };
