import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import OverlayPriceCheck from "./components/OverlayPriceCheck.jsx";
import AlertPopup from "./components/AlertPopup.jsx";

const params = new URLSearchParams(window.location.search);
const mode = params.get("mode");

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {mode === "overlay" ? (
      <OverlayPriceCheck />
    ) : mode === "alert" ? (
      <AlertPopup />
    ) : (
      <App />
    )}
  </React.StrictMode>
);
