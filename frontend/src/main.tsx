import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const rootEl = document.getElementById("root") ?? (() => {
  const el = document.createElement("div");
  el.id = "root";
  document.body.prepend(el);
  return el;
})();

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
