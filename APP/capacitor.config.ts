const config = {
  appId: 'com.sohumastroai.app',
  appName: 'SohumAstroAI',
  webDir: 'www',
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,         // let native show until webview paints
      launchAutoHide: false,         // we will hide manually in code
      showSpinner: false,
      backgroundColor: '#060f21',    // your cosmic background
      androidScaleType: 'CENTER_CROP',
      splashFullScreen: true,
      splashImmersive: true
    }
  }
};
export default config;
