import { GameState } from './core/GameState.js';
import { EventBus } from './core/EventBus.js';
import { TimeSystem } from './core/TimeSystem.js';
import { SaveManager } from './core/SaveManager.js';
import { SceneManager } from './world/SceneManager.js';
import { CityBuilder } from './world/CityBuilder.js';
import { Interactables } from './world/Interactables.js';
import { PlayerController } from './world/PlayerController.js';
import { NPCManager } from './world/NPCManager.js';
import { SkillSystem } from './gameplay/SkillSystem.js';
import { ProjectEngine } from './gameplay/ProjectEngine.js';
import { MaintenanceSys } from './gameplay/MaintenanceSys.js';
import { AgencySystem } from './gameplay/AgencySystem.js';
import { MissionManager } from './gameplay/MissionManager.js';
import { CodingMinigame } from './ui/CodingMinigame.js';
import { LaptopUI } from './ui/LaptopUI.js';
import { HUDManager } from './ui/HUDManager.js';

async function bootstrap() {
  const canvas = document.getElementById('game-canvas');

  // 1. Core Persistence & Clock
  const saveManager = new SaveManager();
  saveManager.load();
  const timeSystem = new TimeSystem();

  // 2. 3D World & Controllers
  const sceneManager = new SceneManager(canvas);
  const cityBuilder = new CityBuilder(sceneManager.scene);
  const interactables = new Interactables(sceneManager.scene, sceneManager.camera, canvas, cityBuilder);
  const playerController = new PlayerController(sceneManager.scene, sceneManager.camera, canvas, cityBuilder, interactables);
  const npcManager = new NPCManager(sceneManager.scene, cityBuilder, interactables);

  // 3. Gameplay Systems
  const skillSystem = new SkillSystem();
  const projectEngine = new ProjectEngine(timeSystem);
  const maintenanceSys = new MaintenanceSys();
  const agencySystem = new AgencySystem();
  const missionManager = new MissionManager();

  await Promise.all([
    skillSystem.init(),
    projectEngine.init(),
    missionManager.init()
  ]);

  // 4. UI Layers
  const codingMinigame = new CodingMinigame(projectEngine, maintenanceSys);
  const laptopUI = new LaptopUI(skillSystem, projectEngine, maintenanceSys, agencySystem, codingMinigame);
  const hudManager = new HUDManager({
    timeSystem,
    saveManager,
    skillSystem,
    projectEngine,
    agencySystem,
    missionManager,
    laptopUI
  });

  // Sync lighting and HUD on initial load
  sceneManager.updateDayNightLighting(timeSystem.getHourFloat());
  hudManager.render();

  // 5. Fixed-Timestep Simulation + Render Loop
  let lastTime = performance.now();
  let accumulator = 0;
  const FIXED_DT = 1 / 60;
  let elapsedSec = 0;
  let fpsFrames = 0;
  let fpsTimer = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const frameDt = Math.min(0.1, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += frameDt;
    elapsedSec += frameDt;
    fpsFrames += 1;
    fpsTimer += frameDt;
    if (fpsTimer >= 0.5) {
      EventBus.emit('render:fps', { fps: Math.round(fpsFrames / fpsTimer) });
      fpsFrames = 0;
      fpsTimer = 0;
    }

    while (accumulator >= FIXED_DT) {
      timeSystem.update(FIXED_DT);
      playerController.update(FIXED_DT);
      npcManager.update(FIXED_DT, elapsedSec);
      maintenanceSys.update(FIXED_DT);
      saveManager.update(FIXED_DT);
      accumulator -= FIXED_DT;
    }

    const playerPos = playerController.getPosition();
    interactables.update(playerPos, elapsedSec);
    sceneManager.updateEnvironmentEffects(frameDt, elapsedSec);
    sceneManager.followTarget(playerPos, frameDt, playerController.cameraMode, playerController.fpsLook);
    sceneManager.render();
  }

  requestAnimationFrame(frame);
}

bootstrap().catch((err) => {
  console.error('[CodeEmpire 3D] Failed to initialize:', err);
});
