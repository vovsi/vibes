import '@fontsource/ruslan-display/cyrillic-400.css';
import '@fontsource/russo-one/cyrillic-400.css';
import '@fontsource/russo-one/latin-400.css';
import './style.css';
import { Game } from './core/Game.js';
import { scenes } from './scenes/index.js';

const menu = document.querySelector('#menu');
const list = document.querySelector('#scenes');
const zone = document.querySelector('#zone');
const hint = document.querySelector('#hint');
const game = new Game(document.querySelector('#view'));

const requested = Number(new URLSearchParams(location.search).get('scene'));
let current = scenes.find((s) => s.id === requested) ?? scenes[0];

function showZone(title) {
  zone.textContent = title;
  zone.classList.remove('visible');
  void zone.offsetWidth; // restarts the CSS animation
  zone.classList.add('visible');
}

function showLockHint(reason) {
  hint.querySelector('small').textContent = reason;
  hint.hidden = false;
}
game.input.onLockRefused = showLockHint;

function pause() {
  if (!game.playing) return;
  game.setPlaying(false);
  menu.hidden = false;
  hint.hidden = true;
}

function play(scene) {
  const entering = scene !== current || !play.started;
  if (scene !== current) {
    current = scene;
    game.open(scene);
    history.replaceState(null, '', `?scene=${scene.id}`);
  }
  play.started = true;
  relocks = 0;
  menu.hidden = true;
  document.activeElement?.blur();
  game.setPlaying(true);
  if (entering) showZone(scene.title);
}

for (const scene of scenes) {
  const button = document.createElement('button');
  button.innerHTML = '<span></span><b></b>';
  button.querySelector('span').textContent = `Сцена ${scene.id}`;
  button.querySelector('b').textContent = scene.title;
  button.addEventListener('click', () => play(scene));
  list.append(button);
}

// Esc releases the pointer first; without pointer lock the key itself arrives here.
// A lock lost right after it was granted was dropped by the browser, not by the player:
// take it back a few times, then ask for a click.
const MIN_LOCK_MS = 1000;
const RELOCK_DELAYS = [100, 300, 700];
let lockedAt = null;
let relocks = 0;
let blurredAt = -Infinity;
window.addEventListener('blur', () => { blurredAt = performance.now(); });
document.querySelector('#view').addEventListener('mousedown', () => { relocks = 0; });
document.addEventListener('pointerlockchange', () => {
  if (game.input.locked) {
    lockedAt = performance.now();
    hint.hidden = true;
    return;
  }
  const now = performance.now();
  const heldFor = lockedAt === null ? 0 : now - lockedAt;
  const lostFocus = !document.hasFocus() || blurredAt >= lockedAt;
  lockedAt = null;
  if (!game.playing) return;
  if (heldFor >= MIN_LOCK_MS) {
    pause();
  } else if (relocks < RELOCK_DELAYS.length) {
    setTimeout(() => { if (game.playing) game.input.lockPointer(); }, RELOCK_DELAYS[relocks]);
    relocks += 1;
  } else {
    showLockHint(`Захват снят через ${Math.round(heldFor)} мс, фокус окна ${lostFocus ? 'потерян' : 'на месте'}, попыток: ${relocks + 1}`);
  }
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') pause();
});

game.open(current);
if (import.meta.env.DEV) window.game = game;
