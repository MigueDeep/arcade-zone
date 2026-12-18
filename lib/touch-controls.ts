export type TouchButton = "up" | "down" | "left" | "right" | "a" | "b";

export const TOUCH_KEY: Record<TouchButton, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
  a: "Space",
  b: "KeyX",
};

export const TOUCH_LAYOUTS: Record<string, readonly TouchButton[]> = {
  rocas: ["left", "right", "up", "a"],
  caida: ["left", "right", "down", "up", "a", "b"],
  serpentina: ["up", "down", "left", "right"],
  charca: ["up", "down", "left", "right"],
  "bloque-buster": ["left", "right"],
};
