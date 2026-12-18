"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { TOUCH_KEY, type TouchButton } from "@/lib/touch-controls";

const DPAD: readonly TouchButton[] = ["up", "left", "right", "down"];
const ACTIONS: readonly TouchButton[] = ["b", "a"];

const LABELS: Record<TouchButton, string> = {
  up: "Arriba",
  down: "Abajo",
  left: "Izquierda",
  right: "Derecha",
  a: "Botón A",
  b: "Botón B",
};

function emit(type: "keydown" | "keyup", button: TouchButton) {
  const code = TOUCH_KEY[button];
  const key = code === "Space" ? " " : code === "KeyX" ? "x" : code;
  window.dispatchEvent(
    new KeyboardEvent(type, { code, key, bubbles: true, cancelable: true }),
  );
}

function releaseAll(pressed: Set<TouchButton>) {
  pressed.forEach((button) => emit("keyup", button));
  pressed.clear();
}

interface TouchControlsProps {
  buttons: readonly TouchButton[];
  running: boolean;
}

export function TouchControls({ buttons, running }: TouchControlsProps) {
  const pressed = useRef<Set<TouchButton>>(new Set());
  const runningRef = useRef(running);

  useEffect(() => {
    runningRef.current = running;
    if (!running) releaseAll(pressed.current);
  }, [running]);

  useEffect(() => {
    const held = pressed.current;
    const onBlur = () => releaseAll(held);
    const onVisibility = () => {
      if (document.hidden) releaseAll(held);
    };
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      releaseAll(held);
    };
  }, []);

  const press =
    (button: TouchButton) => (e: PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      if (!runningRef.current || pressed.current.has(button)) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      pressed.current.add(button);
      emit("keydown", button);
    };

  const release = (button: TouchButton) => () => {
    if (!pressed.current.delete(button)) return;
    emit("keyup", button);
  };

  const renderButton = (button: TouchButton) => {
    const enabled = buttons.includes(button);
    const isAction = button === "a" || button === "b";
    return (
      <button
        key={button}
        type="button"
        tabIndex={-1}
        className={`touch-btn touch-${button}`}
        aria-label={LABELS[button]}
        aria-disabled={!enabled}
        onPointerDown={enabled ? press(button) : undefined}
        onPointerUp={enabled ? release(button) : undefined}
        onPointerCancel={enabled ? release(button) : undefined}
        onLostPointerCapture={enabled ? release(button) : undefined}
        onContextMenu={(e) => e.preventDefault()}
      >
        {isAction ? (
          button.toUpperCase()
        ) : (
          <svg viewBox="0 0 10 10" aria-hidden="true">
            <path d="M5 1.5 9 8.5H1Z" />
          </svg>
        )}
      </button>
    );
  };

  return (
    <div className="touch-pad" role="group" aria-label="Controles táctiles">
      <div className="touch-dpad">{DPAD.map(renderButton)}</div>
      <div className="touch-actions">{ACTIONS.map(renderButton)}</div>
    </div>
  );
}
