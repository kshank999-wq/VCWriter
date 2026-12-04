import { resolve } from 'node:path';
import { defineConfig, externalizeDepsPlugin } from 'electron-vite';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Supabase's URL and anon key are public values, but they still have to be
  // baked in at build time rather than read from the machine the app runs on.
  // A build without them produces an application that works completely on
  // local files and simply has sync switched off.
  const env = loadEnv(mode, __dirname, 'MAIN_VITE_');
  /**
   * **VC Writer's own project, unless told otherwise** (from Ken, 4 December:
   * the Mobile App tab said *Sync is not configured in this build*). The
   * release workflow never set these, so every installer shipped with sync,
   * sign-in, phone notes and the account's updates switched off. They are the
   * public URL and anon key — the same pair the phone's build carries in
   * eas.json and the website serves to every browser — so a release build
   * takes them by default; a `.env` with others still wins, and
   * `MAIN_VITE_NO_CLOUD=1` builds one with sync off.
   */
  const OWN_URL = 'https://kpviyoqhmzignjyvixws.supabase.co';
  const OWN_ANON_KEY =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtwdml5b3FobXppZ25qeXZpeHdzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg1NjgzODIsImV4cCI6MjEwNDE0NDM4Mn0.vkpTQu0GuLxqyfsOa1SnprE6vOqWnvb5svrtfnk-KmQ';
  const noCloud = env['MAIN_VITE_NO_CLOUD'] === '1';
  const cloudEnv = {
    'process.env.MAIN_VITE_SUPABASE_URL': JSON.stringify(noCloud ? '' : env['MAIN_VITE_SUPABASE_URL'] || OWN_URL),
    'process.env.MAIN_VITE_SUPABASE_ANON_KEY': JSON.stringify(noCloud ? '' : env['MAIN_VITE_SUPABASE_ANON_KEY'] || OWN_ANON_KEY),
  };

  return {
    main: {
      plugins: [externalizeDepsPlugin({ exclude: ['@vcwriter/domain'] })],
      define: cloudEnv,
      build: {
        rollupOptions: {
          input: {
            index: resolve(__dirname, 'src/main/index.ts'),
            // The natural voices run in a utility process of their own (addendum 45).
            'natural-voices-worker': resolve(__dirname, 'src/main/natural-voices-worker.ts'),
            // So is dictation (addendum 05).
            'speech-worker': resolve(__dirname, 'src/main/speech-worker.ts'),
          },
        },
      },
    },
    preload: {
      plugins: [externalizeDepsPlugin()],
      build: {
        rollupOptions: { input: { index: resolve(__dirname, 'src/preload/index.ts') } },
      },
    },
    renderer: {
      root: resolve(__dirname, 'src/renderer'),
      plugins: [react()],
      resolve: {
        alias: { '@renderer': resolve(__dirname, 'src/renderer') },
      },
      build: {
        rollupOptions: { input: { index: resolve(__dirname, 'src/renderer/index.html') } },
      },
    },
  };
});
