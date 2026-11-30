import { useState } from 'react';
import { codeLabel, normaliseCode, searchCodes } from '../lib/icd10';
import { Icon } from './Icon';

/** Pick ICD-10 codes from the common list, or type any correctly formed code. */
export function Icd10Picker({ id, value, onChange }: { id: string; value: string[]; onChange: (codes: string[]) => void }) {
  const [text, setText] = useState('');
  const suggestions = searchCodes(text).filter((c) => !value.includes(c.code));
  const typed = normaliseCode(text);
  const add = (code: string) => {
    if (!value.includes(code)) onChange([...value, code]);
    setText('');
  };

  return (
    <div className="icd">
      {value.length > 0 ? (
        <ul className="code-chips" aria-label="Chosen codes">
          {value.map((c) => (
            <li key={c} className="code-chip">
              <strong>{c}</strong>
              {codeLabel(c) ? <span className="small"> {codeLabel(c)}</span> : null}
              <button type="button" className="code-chip-x" aria-label={`Remove ${c}`} onClick={() => onChange(value.filter((v) => v !== c))}>
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <input
        id={id}
        className="input"
        placeholder="Search, e.g. hypertension or I10"
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const first = suggestions[0];
          if (typed && !value.includes(typed)) add(typed);
          else if (first) add(first.code);
        }}
      />
      {text.trim() ? (
        <ul className="code-suggestions card">
          {suggestions.map((c) => (
            <li key={c.code}>
              <button type="button" className="list-row" onClick={() => add(c.code)}>
                <strong className="code">{c.code}</strong>
                <span className="list-main wrap"><span>{c.label}</span></span>
              </button>
            </li>
          ))}
          {typed && !suggestions.some((c) => c.code === typed) && !value.includes(typed) ? (
            <li>
              <button type="button" className="list-row" onClick={() => add(typed)}>
                <strong className="code">{typed}</strong>
                <span className="list-main wrap"><span className="muted">Use this code (not in the common list: check it against the ICD-10 MIT)</span></span>
              </button>
            </li>
          ) : null}
          {suggestions.length === 0 && !typed ? <li className="list-row static muted small">No common code matches. Type the code itself, e.g. M25.56.</li> : null}
        </ul>
      ) : null}
    </div>
  );
}
