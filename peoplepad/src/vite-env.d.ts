/// <reference types="vite/client" />
interface ImportMetaEnv {
  /** "1" builds a preview whose backend runs inside the browser: no server, nothing on-chain, data stays in the tab. */
  readonly VITE_PP_LOCAL?: string;
  /** "1" builds for an embedded frame: relative asset paths and an in-memory router. */
  readonly VITE_PP_FRAME?: string;
  /** '0' leaves the sample people out of a no-backend preview build. */
  readonly VITE_PP_SEED?: string;
  /** Handles featured on the call-out board of a no-backend preview build. */
  readonly VITE_PP_CALLOUTS?: string;
  /** 'local' reads call-out pictures from files in the build instead of the network. */
  readonly VITE_PP_AVATARS?: string;
}
