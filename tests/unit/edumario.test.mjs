import assert from 'node:assert/strict';
import test from 'node:test';
import { createStorage, runScript } from './load.mjs';

// Carga la escena con un Phaser mínimo: aquí se prueba la lógica, no el dibujo.
function load(globals = {}) {
  return runScript('minijocs/EduMario/game.js', {
    Phaser: {
      Scene: class {},
      Game: class {},
      Scale: {},
      Math: { Between: (min) => min, Clamp: (v, min, max) => Math.min(max, Math.max(min, v)) },
    },
    location: { search: '' },
    navigator: { language: 'es-ES' },
    ...globals,
  }, 'window.api = { EduMarioScene, TRANSLATIONS, NOTE_LABELS };').api;
}

function createScene(globals) {
  const { EduMarioScene } = load(globals);
  const scene = new EduMarioScene();
  scene.resetRunState();
  scene.t = scene.createTranslator('ca');
  scene.time = { now: 0, delayedCall() {} };
  return scene;
}

const leaves = (node, prefix = '') => Object.entries(node).flatMap(([key, value]) => (
  typeof value === 'object' ? leaves(value, `${prefix}${key}.`) : [`${prefix}${key}`]
)).sort();

test('los tres idiomas tienen los mismos textos', () => {
  const { TRANSLATIONS, NOTE_LABELS } = load();
  for (const lang of ['ca', 'en']) {
    assert.deepEqual(leaves(TRANSLATIONS[lang]), leaves(TRANSLATIONS.es));
    assert.equal(NOTE_LABELS[lang].length, NOTE_LABELS.es.length);
  }
});

test('usa el idioma elegido en EduMúsic aunque antes se jugara en otro', () => {
  const scene = createScene({ localStorage: createStorage({ lang: 'val', 'edu-mario-lang': 'es' }) });
  assert.equal(scene.getInitialLocale(), 'ca');
});

test('el multiplicador sube con la racha y tiene tope', () => {
  const scene = createScene();
  const seen = Array.from({ length: 10 }, () => { scene.bumpComboOnCorrect(); return scene.comboMultiplier; });
  assert.deepEqual(seen, [1, 1, 2, 2, 3, 3, 4, 4, 4, 4]);
  scene.resetCombo();
  assert.equal(scene.comboMultiplier, 1);
});

test('la dificultad ayuda a quien falla y reta a quien acierta', () => {
  const scene = createScene();
  for (let i = 0; i < 6; i += 1) scene.recordAdaptiveEvent(false);
  scene.updateAdaptiveDifficulty();
  assert.equal(scene.adaptiveMode, 'assist');
  for (let i = 0; i < 12; i += 1) { scene.recordAdaptiveEvent(true); scene.bumpComboOnCorrect(); }
  scene.updateAdaptiveDifficulty();
  assert.equal(scene.adaptiveMode, 'challenge');
});

test('las notas se desbloquean por puntos y nunca se pierden', () => {
  const scene = createScene();
  let previous = [];
  for (let score = 0; score <= 120; score += 1) {
    scene.score = score;
    const allowed = Array.from(scene.getAllowedNoteIndices());
    assert.ok(previous.every((note) => allowed.includes(note)), `se pierde una nota con ${score} puntos`);
    previous = allowed;
  }
  assert.equal(previous.length, 11);
});

test('escuchar el objetivo suena sin coste y con espera entre pulsaciones', () => {
  const scene = createScene();
  const played = [];
  scene.sound = { play: (key) => played.push(key) };
  scene.time = { now: 5000, delayedCall() {} };
  scene.targetIndex = 4; // Sol
  assert.equal(scene.playTargetNote(), true);
  assert.equal(scene.playTargetNote(), false);
  scene.time.now += 1500;
  assert.equal(scene.playTargetNote(), true);
  assert.deepEqual(played, ['piano-key12', 'piano-key12']);
  assert.equal(scene.score, 0);
});

test('las misiones cuentan lo suyo, premian con escudo y no dan puntos', () => {
  const scene = createScene();
  assert.match(scene.getMissionLabel(), /encerta Sol \(0\/3\)/);
  scene.recordMissionEvent('correct', 2); // Mi no cuenta
  scene.recordMissionEvent('correct', 4);
  scene.recordMissionEvent('correct', 4);
  assert.equal(scene.shieldCharges, 0);
  assert.equal(scene.recordMissionEvent('correct', 4), true);
  assert.equal(scene.shieldCharges, 1);
  assert.equal(scene.score, 0);

  for (let i = 0; i < 4; i += 1) scene.recordMissionEvent('correct', 2);
  scene.recordMissionEvent('wrong');
  assert.match(scene.getMissionLabel(), /5 encerts seguits \(0\/5\)/);
  for (let i = 0; i < 5; i += 1) scene.recordMissionEvent('correct', 2);
  assert.match(scene.getMissionLabel(), /xafa enemics \(0\/3\)/);
});

test('las misiones se repiten sin acabarse y se reinician con la partida', () => {
  const scene = createScene();
  for (let i = 0; i < 200; i += 1) {
    scene.recordMissionEvent('correct', 4);
    scene.recordMissionEvent('correct', 5);
    scene.recordMissionEvent('stomp');
  }
  assert.doesNotMatch(scene.getMissionLabel(), /undefined|\{/);
  scene.resetRunState();
  assert.match(scene.getMissionLabel(), /encerta Sol \(0\/3\)/);
});

test('cada contacto con una tecla cuenta una vez, también si empieza tras otro acierto', () => {
  const scene = createScene();
  const noop = () => {};
  const text = { setText: noop };
  Object.assign(scene, {
    scoreText: text, attemptsText: text, feedbackText: text,
    playPianoKeyForSprite: noop, playSuccessSound: noop, playErrorSound: noop,
    maybeUpdateBackgroundByScore: noop, spawnEnemy: noop,
  });
  scene.pickNewTarget = () => { scene.targetIndex = scene.targetIndex === 4 ? 2 : 4; };
  const createKey = (noteIndex) => {
    const data = { noteIndex };
    return {
      body: { top: 299, bottom: 321 },
      getData: (name) => data[name],
      setData: (name, value) => { data[name] = value; },
      setTint: noop, clearTint: noop,
    };
  };
  const player = { body: { touching: { down: true }, top: 271, bottom: 299 } };
  const stand = (key, from, to) => {
    scene.physicsSteps += Math.round((from - scene.time.now) / 16); // en el aire desde el contacto anterior
    for (scene.time.now = from; scene.time.now <= to; scene.time.now += 16) {
      scene.handleKeyHit(player, key);
      scene.physicsSteps += 1;
    }
  };
  const [mi, sol] = [createKey(2), createKey(4)];
  scene.targetIndex = 4;

  stand(sol, 1000, 1100);
  assert.equal(scene.score, 1);
  stand(mi, 1160, 2000); // llega con el bloqueo de 220 ms aún activo
  assert.equal(scene.score, 2);
  assert.equal(scene.attempts, 0); // seguir de pie no es un fallo
  scene.time.now += 1000; // el navegador se para, pero las físicas también
  scene.handleKeyHit(player, mi);
  assert.equal(scene.attempts, 0);
  stand(mi, 4000, 4500);
  assert.equal(scene.attempts, 1);
});
