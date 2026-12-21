// Minimal types for gifsicle-wasm-browser 1.5.19, which ships none. Only what gif-engine.ts uses.
declare module 'gifsicle-wasm-browser' {
  const gifsicle: {
    tool: {
      /** Blob URL of the package's worker script, which runs gifsicle in WebAssembly. */
      worker(): string;
    };
  };
  export default gifsicle;
}
