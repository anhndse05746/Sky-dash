// vite.config.ts copies GLBs at build time. The app target has no @types/node.
declare module 'node:fs' {
  export function mkdirSync(
    path: string,
    options?: { recursive?: boolean },
  ): void;
  export function cpSync(source: string, dest: string): void;
}

declare module 'node:path' {
  export function resolve(...paths: string[]): string;
}
