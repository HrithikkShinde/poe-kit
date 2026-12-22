// @vitest-environment jsdom
import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import TopBar from "../src/renderer/components/TopBar.jsx";

afterEach(() => {
  cleanup();
});

const baseProps = {
  activeGame: "poe2",
  onSelectGame: vi.fn(),
  activeView: "live",
  onSelectView: vi.fn(),
  onOpenTradeInChrome: vi.fn(),
  poe1LiveCount: 0,
  poe2LiveCount: 1,
  bookmarkCount: 0,
  isRateLimited: false,
  alwaysOnTop: false,
  onTogglePin: vi.fn(),
  soundEnabled: true,
  onToggleMute: vi.fn(),
  hasErrors: false,
  auth: { hasSession: true },
  onOpenDrawer: vi.fn(),
};

describe("TopBar update highlight", () => {
  it("shows prominent clickable Update pill when an update is available", () => {
    const onDownloadUpdate = vi.fn();
    render(
      React.createElement(TopBar, {
        ...baseProps,
        updateState: {
          status: "available",
          currentVersion: "2.0.7",
          latestVersion: "2.1.0",
        },
        onDownloadUpdate,
        onInstallUpdate: vi.fn(),
      })
    );

    const btn = screen.getByText(/Update v2\.1\.0/i).closest("button");
    expect(btn).toBeInTheDocument();
    btn.click();
    expect(onDownloadUpdate).toHaveBeenCalledTimes(1);
  });

  it("shows clickable Install pill when an update is downloaded", () => {
    const onInstallUpdate = vi.fn();
    render(
      React.createElement(TopBar, {
        ...baseProps,
        updateState: {
          status: "downloaded",
          currentVersion: "2.0.7",
          latestVersion: "2.1.0",
        },
        onDownloadUpdate: vi.fn(),
        onInstallUpdate,
      })
    );

    const btn = screen.getByText(/Install v2\.1\.0/i).closest("button");
    expect(btn).toBeInTheDocument();
    btn.click();
    expect(onInstallUpdate).toHaveBeenCalledTimes(1);
  });
});
