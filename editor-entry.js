import { basicSetup } from 'codemirror';
import { EditorState, Compartment } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { cpp } from '@codemirror/lang-cpp';
import { indentWithTab } from '@codemirror/commands';
import { oneDark } from '@codemirror/theme-one-dark';
export function mount(textarea, changed) {
  const parent = textarea.parentElement,
    mode = new Compartment();
  const readOnly = (locked) => [
    EditorState.readOnly.of(locked),
    EditorView.editable.of(!locked)
  ];
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: textarea.value,
      extensions: [
        basicSetup,
        cpp(),
        oneDark,
        EditorView.theme({
          '&': { backgroundColor: '#111827', color: '#e5edf9' },
          '.cm-gutters': { backgroundColor: '#111827', color: '#899bb5', border: 'none' },
          '.cm-activeLine': { backgroundColor: '#1e2b40' },
          '.cm-activeLineGutter': { backgroundColor: '#1e2b40', color: '#c4d2ec' },
          '.cm-matchingBracket': { backgroundColor: '#40567a', outline: '1px solid #8ca3ff' },
          '.cm-selectionBackground': { backgroundColor: '#34466d !important' },
          '.cm-cursor': { borderLeftColor: '#c4d5ff' }
        }, { dark: true }),
        keymap.of([indentWithTab]),
        EditorState.tabSize.of(4),
        mode.of(readOnly(textarea.readOnly)),
        EditorView.contentAttributes.of({
          'aria-label': 'Редактор исходного кода C++',
          spellcheck: 'false',
          autocapitalize: 'off',
          autocomplete: 'off'
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            textarea.value = u.state.doc.toString();
            changed();
          }
        }),
        EditorState.changeFilter.of((tr) => !tr.docChanged || tr.newDoc.length <= 30000)
      ]
    })
  });
  parent.classList.add('enhanced');
  return {
    setReadOnly(locked) {
      view.dispatch({ effects: mode.reconfigure(readOnly(locked)) });
    },
    destroy() {
      view.destroy();
    }
  };
}
