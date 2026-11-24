/// <reference types="@capacitor-firebase/authentication" />

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.anafernandez.cenit',
  appName: 'CENIT',
  webDir: 'dist',
  /* Necesario para que el acceso web de Firebase pueda abrir Google dentro de
   * la WebView y volver después a https://localhost. */
  server: {
    allowNavigation: [
      'google.com',
      '*.google.com',
      'googleusercontent.com',
      '*.googleusercontent.com',
      'cenit-a95e4.firebaseapp.com',
    ],
  },
  plugins: {
    FirebaseAuthentication: {
      skipNativeAuth: false,
      providers: ['google.com'],
    },
  },
};

export default config;
