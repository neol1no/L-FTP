import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { applyAppearance, readCachedAppearance } from "./lib/appearance";
import "./styles/global.css";

// Paint with the last chosen theme straight away, before the settings load.
applyAppearance(
  document.documentElement,
  readCachedAppearance(localStorage),
  window.matchMedia("(prefers-color-scheme: light)").matches,
);

const container = document.getElementById("root");
if (!container) {
  throw new Error("Missing #root element in index.html");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
