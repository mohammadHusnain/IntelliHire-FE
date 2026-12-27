// The code editor (CodeMirror 6): syntax highlighting, line numbers, bracket matching, auto-indent and completion per
// language. `mode` is the editor mode the server sends with each problem (python, javascript, typescript, java, cpp, sql).
import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { python } from "@codemirror/lang-python";
import { javascript } from "@codemirror/lang-javascript";
import { java } from "@codemirror/lang-java";
import { cpp } from "@codemirror/lang-cpp";
import { SQLite, sql } from "@codemirror/lang-sql";
import { indentUnit } from "@codemirror/language";
import { indentWithTab } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";

const LANGUAGE = {
  python: () => [python(), indentUnit.of("    "), EditorState.tabSize.of(4)],
  javascript: () => [javascript(), indentUnit.of("  "), EditorState.tabSize.of(2)],
  typescript: () => [javascript({ typescript: true }), indentUnit.of("  "), EditorState.tabSize.of(2)],
  java: () => [java(), indentUnit.of("    "), EditorState.tabSize.of(4)],
  cpp: () => [cpp(), indentUnit.of("    "), EditorState.tabSize.of(4)],
  sql: () => [sql({ dialect: SQLite, upperCaseKeywords: true }), indentUnit.of("  "), EditorState.tabSize.of(2)],
};

const FIXED_HEIGHT = EditorView.theme({
  "&": { fontSize: "13px", borderRadius: "8px", overflow: "hidden" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.55" },
  ".cm-gutters": { background: "#FAFAF9", color: "#78716C", border: "none" },
});

/** `height` "100%" fills the place it is given. */
export default function CodeEditor({ value, onChange, mode = "python", readOnly = false, height = "420px", label = "Code editor" }) {
  const extensions = useMemo(
    () => [...(LANGUAGE[mode] || LANGUAGE.python)(), FIXED_HEIGHT, EditorView.lineWrapping, keymap.of([indentWithTab]), EditorView.contentAttributes.of({ "aria-label": label })],
    [mode, label],
  );
  return (
    <div className={`overflow-hidden rounded-xl border border-[var(--line)] bg-white ${height === "100%" ? "h-full" : ""}`} data-testid="code-editor">
      <CodeMirror
        className={height === "100%" ? "h-full" : undefined}
        value={value}
        height={height}
        extensions={extensions}
        editable={!readOnly}
        readOnly={readOnly}
        onChange={(next) => onChange?.(next)}
        basicSetup={{ lineNumbers: true, foldGutter: false, highlightActiveLine: !readOnly, autocompletion: !readOnly, closeBrackets: !readOnly }}
      />
    </div>
  );
}
