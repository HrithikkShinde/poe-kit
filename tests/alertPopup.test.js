// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup } from "@testing-library/react";
import { createElement } from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import AlertPopup from "../src/renderer/components/AlertPopup.jsx";

const poeApi = {
  getCurrencies: vi.fn(async () => ({})),
  onAlertPopupShow: vi.fn(() => () => {}),
  alertPopupReady: vi.fn(async () => null),
  hideAlertPopup: vi.fn(),
  travelToHideout: vi.fn(),
  copyToClipboard: vi.fn(),
};

const ITEM = {
  id: 42,
  game: "poe2",
  itemTitle: "Mirror of Kalandra",
  searchName: "Mirror",
  frameType: 3,
  hideoutToken: "tok-123",
  whisperMessage: "@Player; hi",
};

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  vi.clearAllMocks();
  window.poeApi = poeApi;
  poeApi.onAlertPopupShow.mockImplementation(cb => {
    cb(ITEM);
    return () => {};
  });
});

describe("AlertPopup", () => {
  it("awaits travelToHideout then hides on success", async () => {
    poeApi.travelToHideout.mockResolvedValue(undefined);
    render(createElement(AlertPopup));
    fireEvent.click(screen.getByText("Hideout"));
    await vi.waitFor(() => expect(poeApi.hideAlertPopup).toHaveBeenCalledTimes(1));
    expect(poeApi.travelToHideout).toHaveBeenCalledWith({
      game: "poe2",
      token: "tok-123",
    });
  });

  it("keeps popup open and shows inline error when travel fails", async () => {
    poeApi.travelToHideout.mockRejectedValue(new Error("boom"));
    render(createElement(AlertPopup));
    fireEvent.click(screen.getByText("Hideout"));
    await vi.waitFor(() =>
      expect(screen.getByText(/Could not travel to hideout/i).textContent).not.toBe("")
    );
    expect(poeApi.hideAlertPopup).not.toHaveBeenCalled();
  });

  it("hides popup on X dismiss", async () => {
    render(createElement(AlertPopup));
    fireEvent.click(screen.getByTitle("Dismiss"));
    expect(poeApi.hideAlertPopup).toHaveBeenCalledTimes(1);
  });

  it("copies whisper message and hides popup", async () => {
    render(createElement(AlertPopup));
    fireEvent.click(screen.getByText("Whisper"));
    expect(poeApi.copyToClipboard).toHaveBeenCalledWith("@Player; hi");
    expect(poeApi.hideAlertPopup).toHaveBeenCalledTimes(1);
  });
});