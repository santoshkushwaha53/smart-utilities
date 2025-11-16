declare global {
  interface Window {
    openSigninOverlay?: () => void;
    closeSigninOverlay?: () => void;
  }
}
export {};
