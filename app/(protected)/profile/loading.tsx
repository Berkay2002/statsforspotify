import "./settings.css";
import { PageHeading } from "@/components/page-heading";
import { DeviceSettings } from "./device-settings";
import { Setting } from "./setting";

/** The page as it will stand, with everything that this browser knows by itself. */
export default function Loading() {
  return (
    <div className="settings bleed">
      <PageHeading title="Settings" />
      <noscript><div className="settings-list setting"><h2>The settings need JavaScript. Turn it on and reload the page.</h2></div></noscript>
      <div className="settings-list" aria-busy="true">
        <Setting id="who" title="Who sees your lists"><div className="words"><span className="word">&nbsp;</span></div></Setting>
        <DeviceSettings />
      </div>
    </div>
  );
}
