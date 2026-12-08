import './style.css';
import { SledRushEngine } from './game/engine';
import { loadSave } from './game/storage';
import { AppUI } from './ui/AppUI';

const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
const shell = document.getElementById('game-shell') as HTMLElement;
const speedLines = document.getElementById('speed-lines') as HTMLElement;
const uiRoot = document.getElementById('ui-root') as HTMLElement;

const save = loadSave();

let ui: AppUI;

const engine = new SledRushEngine(canvas, shell, speedLines, save, {
  onPhaseChange: (phase) => ui?.onPhaseChange(phase),
  onTelemetry: (t) => ui?.onTelemetry(t),
  onCallout: (c) => ui?.onCallout(c),
  onFinishRun: (finishedLevel) => ui?.onFinishRun(finishedLevel),
});

ui = new AppUI(uiRoot, engine, save);
engine.showMenuPreview();
