// Runs the scene on its own thread, so building and drawing it can never hold up the page.
import { createScene } from './scene.js';

let scene;
onmessage = async ({ data }) => {
  if (!data.canvas) {
    const result = scene[data.call](data.value, data.more);
    if (data.call === 'go') postMessage({ seconds: result, turn: data.turn });
    return;
  }
  try {
    scene = await createScene(data.canvas, { view: data.view, onFrame: (frame) => postMessage({ frame }) });
    postMessage({ ready: true });
    await scene.addCity();
    postMessage({ city: true });
  } catch (error) {
    postMessage({ failed: String(error) });
  }
};
