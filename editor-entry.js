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
