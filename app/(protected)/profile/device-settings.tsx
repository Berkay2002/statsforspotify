"use client";

import { useTheme } from "next-themes";
import { useSyncExternalStore } from "react";
import { StatisticsChoice } from "@/components/ui/cookies";
import { Words } from "@/components/ui/words";
import { recall, remember } from "@/lib/remember";
import { Setting } from "./setting";

// The bar with what plays listens to this event and reads this key when it starts
const CHANGED = "player-visibility-change", KEY = "floating-player-visible";
const subscribe = (onChange: () => void) => { window.addEventListener(CHANGED, onChange); return () => window.removeEventListener(CHANGED, onChange); };
const never = () => () => {};

/** What this browser remembers by itself. Nothing here waits for the server. */
export function DeviceSettings() {
  const { theme, setTheme } = useTheme();
  const known = useSyncExternalStore(never, () => true, () => false); // the server cannot know what this browser has chosen
  const playing = useSyncExternalStore(subscribe, () => (recall(KEY) === "false" ? "hide" : "show"), () => null);

  return (
    <>
      <Setting id="playing" title="Show what’s playing">
        <Words
          labelledBy="playing" value={playing} answers={[["show", "On"], ["hide", "Off"]]}
          onChange={(value) => {
            remember(KEY, String(value === "show"));
            window.dispatchEvent(new CustomEvent(CHANGED, { detail: { visible: value === "show" } }));
          }}
        />
      </Setting>
      <Setting id="colours" title="Colours">
        <Words labelledBy="colours" value={known ? theme ?? null : null} onChange={setTheme} answers={[["dark", "Dark"], ["light", "Light"], ["system", "Automatic"]]} />
      </Setting>
      <Setting id="visits" title="Measure my visits"><StatisticsChoice labelledBy="visits" /></Setting>
    </>
  );
}
