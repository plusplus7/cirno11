export function ContentLoadStatus({
  label,
  error,
  retry,
}: {
  label: string;
  error: string;
  retry: () => void;
}) {
  if (!error) return <p role="status">正在读取{label}…</p>;
  return (
    <div role="alert">
      <p className="form-error">
        {label}加载失败。{error}
      </p>
      <button type="button" onClick={retry}>
        重试
      </button>
    </div>
  );
}
