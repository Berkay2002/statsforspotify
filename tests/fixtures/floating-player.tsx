import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import { FloatingPlayer } from "../../components/ui/floating-player";

function Fixture() {
  const [mounted, setMounted] = useState(true);
  return <React.StrictMode>
    <button onClick={() => setMounted(false)}>Unmount player</button>
    <main style={{ height: "calc(100vh - 11rem)" }} />
    <div className="dock">
      {mounted && <FloatingPlayer />}
      <nav id="bottom-nav" className="floating-bar md:hidden" style={{ height: "4.5rem" }} />
    </div>
  </React.StrictMode>;
}

createRoot(document.getElementById("root")!).render(<Fixture />);
