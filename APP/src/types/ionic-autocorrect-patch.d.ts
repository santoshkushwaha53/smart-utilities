// src/types/ionic-autocorrect-patch.d.ts
// Fix TS2320 with IonInput/IonSearchbar vs HTMLStencilElement 'autocorrect'

declare global {
  // Ionic's generated Components namespace (from @ionic/core)
  namespace Components {
    // Widen the types so they are compatible with DOM/Stencil declarations.
    interface IonInput {
      autocorrect?: string | boolean;
    }
    interface IonSearchbar {
      autocorrect?: string | boolean;
    }
  }
}

export {};
