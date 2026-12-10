import type { RouterState } from "../router/rules.ts";

export function changeMode(state: RouterState, command: string): boolean {
  if (command === "off") {
    if (state.mode !== "off") state.previousMode = state.mode;
    state.mode = "off";
  } else if (command === "on") state.mode = state.previousMode;
  else if (["observe", "auto", "lock"].includes(command)) {
    state.mode = command === "lock" ? "locked" : command as "observe" | "auto";
    state.previousMode = state.mode;
  } else return false;
  return true;
}
