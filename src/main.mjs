import { GameApp } from './ui/app.mjs';

const root = document.getElementById('app');
if (root) {
  window.__resonanceApp = new GameApp(root);
}
