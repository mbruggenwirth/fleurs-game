// Kleine hulplaag rond de Rive-runtime, zodat de spelcode simpel blijft.
import { Rive, Layout, Fit, Alignment, EventType } from "@rive-app/canvas";

/**
 * Laadt een .riv-bestand op een canvas.
 *
 * @param {object} opts
 * @param {HTMLCanvasElement} opts.canvas
 * @param {string} opts.src            pad naar het .riv-bestand (bv. "/rive/fleur.riv")
 * @param {string} [opts.stateMachine] naam van de State Machine in Rive (standaard "State Machine 1")
 * @param {(name: string, data: object) => void} [opts.onEvent] wordt aangeroepen bij Rive Events
 * @returns {Promise<{rive: Rive, input: (name: string) => any}>}
 */
export function loadRive({ canvas, src, stateMachine = "State Machine 1", onEvent }) {
  return new Promise((resolve, reject) => {
    const rive = new Rive({
      src,
      canvas,
      autoplay: true,
      stateMachines: stateMachine,
      layout: new Layout({ fit: Fit.Contain, alignment: Alignment.Center }),
      onLoad: () => {
        rive.resizeDrawingSurfaceToCanvas();
        const inputs = rive.stateMachineInputs(stateMachine) ?? [];
        console.log(
          `[rive] geladen: ${src} — inputs:`,
          inputs.map((i) => i.name)
        );
        // input("springen").fire()  of  input("blij").value = true
        const input = (name) => inputs.find((i) => i.name === name);
        resolve({ rive, input });
      },
      onLoadError: (err) => reject(err),
    });

    // Rive Events (in de editor toe te voegen) komen hier binnen
    rive.on(EventType.RiveEvent, (event) => {
      const { name, properties } = event.data;
      console.log("[rive] event:", name, properties);
      onEvent?.(name, properties ?? {});
    });

    // Canvas scherp houden bij draaien/resizen van het scherm
    window.addEventListener("resize", () => rive.resizeDrawingSurfaceToCanvas());
  });
}
