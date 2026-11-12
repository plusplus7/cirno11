import { useState, useEffect } from 'react';

export function JsonManager<T>({
  title,
  value,
  onSave,
  onSuccess,
}: {
  title: string;
  value: T;
  onSave: (value: T) => Promise<unknown>;
  onSuccess?: () => void;
}) {
  const [text, setText] = useState(JSON.stringify(value, null, 2));
  const [error, setError] = useState('');

  useEffect(() => {
    setText(JSON.stringify(value, null, 2));
    setError('');
  }, [value]);

  function parseText(): T | undefined {
    try {
      setError('');
      return JSON.parse(text) as T;
    } catch (parseError) {
      setError(
        parseError instanceof Error ? `JSON 格式有误：${parseError.message}` : 'JSON 格式有误',
      );
      return undefined;
    }
  }

  function formatJson() {
    const parsed = parseText();
    if (parsed === undefined) return;
    setText(JSON.stringify(parsed, null, 2));
  }

  async function saveJson() {
    const parsed = parseText();
    if (parsed === undefined) return;
    try {
      await onSave(parsed);
      onSuccess?.();
    } catch (saveError) {
      setError(saveError instanceof Error ? `保存失败：${saveError.message}` : '保存失败');
    }
  }

  return (
    <section className="admin-panel json-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">结构化数据</p>
          <h2>{title}</h2>
        </div>
      </div>
      <textarea
        className="json-input"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (error) setError('');
        }}
        aria-invalid={Boolean(error)}
      />
      {error && (
        <p className="json-error" role="alert">
          {error}
        </p>
      )}
      <div className="json-actions">
        <button type="button" onClick={formatJson}>
          格式化 JSON
        </button>
        <button type="button" onClick={() => void saveJson()}>
          保存
        </button>
      </div>
    </section>
  );
}
