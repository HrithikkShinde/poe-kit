import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import OverlayPriceCheck from "./components/OverlayPriceCheck.jsx";

const params = new URLSearchParams(window.location.search);
const isOverlay = params.get("mode") === "overlay";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {isOverlay ? <OverlayPriceCheck /> : <App />}
  </React.StrictMode>
);
