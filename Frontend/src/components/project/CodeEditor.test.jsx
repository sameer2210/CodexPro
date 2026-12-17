import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const mockDispatch = vi.fn();
const mockSaveProjectCode = vi.fn(() => Promise.resolve());

vi.mock("@monaco-editor/react", () => ({
  default: ({ value, onChange, options }) => (
    <textarea
      data-testid="mock-monaco"
      value={value}
      readOnly={Boolean(options?.readOnly)}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
}));

vi.mock("../../utils/project.api", () => ({
  saveProjectCode: (...args) => mockSaveProjectCode(...args),
}));

vi.mock("../../context/ThemeContext", () => ({
  useTheme: () => ({ isDarkMode: true }),
}));

vi.mock("../../lib/notify", () => ({
  notify: vi.fn(),
}));

vi.mock("../../store/hooks", () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (sel) =>
    sel({
      projects: {
        currentProject: { _id: "proj-1" },
        projectData: {
          "proj-1": { code: "// project code", language: "javascript" },
        },
        execution: { isExecuting: false },
      },
      socket: { connected: false },
    }),
}));

import CodeEditor from "./CodeEditor";

describe("CodeEditor Shared Reuse & Side-Effect Isolation", () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockSaveProjectCode.mockClear();
  });

  it("does not dispatch Redux project actions or socket events in contestMode", () => {
    const onChange = vi.fn();
    const onRun = vi.fn();
    render(
      <MemoryRouter>
        <CodeEditor
          contestMode={true}
          title="Code"
          value=""
          onChange={onChange}
          language="javascript"
          onRun={onRun}
        />
      </MemoryRouter>,
    );

    expect(mockDispatch).not.toHaveBeenCalled();

    fireEvent.change(screen.getByTestId("mock-monaco"), {
      target: { value: "function solve() { return 1; }" },
    });
    expect(onChange).toHaveBeenCalledWith("function solve() { return 1; }");
    expect(mockDispatch).not.toHaveBeenCalled();
    expect(mockSaveProjectCode).not.toHaveBeenCalled();
  });

  it("dispatches Project Redux actions in default project mode (/project/:id)", () => {
    render(
      <MemoryRouter>
        <CodeEditor projectId="proj-1" title="main.js" />
      </MemoryRouter>,
    );

    expect(mockDispatch).toHaveBeenCalled();
  });
});
