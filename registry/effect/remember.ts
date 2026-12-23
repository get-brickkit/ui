/**
 * Keeps the last result for each first argument, so drawing again costs nothing
 * while the list it is made from is the same one.
 */
export function remember<K extends object, A extends unknown[], R>(
  make: (key: K, ...rest: A) => R,
): (key: K, ...rest: A) => R {
  const last = new WeakMap<K, { rest: A; result: R }>();
  return (key, ...rest) => {
    const known = last.get(key);
    if (known && rest.every((each, index) => each === known.rest[index])) {
      return known.result;
    }
    const result = make(key, ...rest);
    last.set(key, { rest, result });
    return result;
  };
}
