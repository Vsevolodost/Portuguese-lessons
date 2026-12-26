import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { Brand } from "../src/components.tsx";

afterEach(() => cleanup());

describe("Bora brand link", () => {
  it("is always a real link to the public home and works outside the app router", () => {
    render(<Brand />);
    const link = screen.getByRole("link", { name: "Bora — на главную" });
    expect(link.getAttribute("href")).toBe("/");
    expect(link.textContent).toContain("bora");
  });
});
