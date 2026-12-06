declare module 'node:test' {
  function test(name: string, fn: () => void): void;
  export default test;
}

declare module 'node:assert/strict' {
  function equal(actual: unknown, expected: unknown, message?: string): void;
  function ok(value: unknown, message?: string): void;
  const assert: { equal: typeof equal; ok: typeof ok };
  export { equal, ok };
  export default assert;
}
