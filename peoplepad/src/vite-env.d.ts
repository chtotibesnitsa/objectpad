/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "1" builds a preview whose backend runs inside the browser: no server, nothing on-chain, data stays in the tab. */
  readonly VITE_PP_LOCAL?: string;
  /** "1" builds for an embedded frame: relative asset paths and an in-memory router. */
  readonly VITE_PP_FRAME?: string;
}
