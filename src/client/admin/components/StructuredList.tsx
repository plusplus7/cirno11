export function StructuredListPanel({
  title,
  eyebrow,
  count,
  emptyText,
  children,
}: {
  title: string;
  eyebrow: string;
  count: number;
  emptyText: string;
  children: React.ReactNode;
}) {
  return (
    <div className="structured-list-panel">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
        </div>
        <span>{count}</span>
      </div>
      <div className="metadata-list">
        {count > 0 ? children : <p className="muted">{emptyText}</p>}
      </div>
    </div>
  );
}

export function MetadataRow({
  imageUrl,
  title,
  meta,
  detail,
  onEdit,
  onDelete,
}: {
  imageUrl: string;
  title: string;
  meta: string;
  detail: string;
  onEdit?: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="metadata-row">
      <img src={imageUrl} alt="" />
      <div>
        <strong>{title}</strong>
        <span>{meta}</span>
        <small>{detail}</small>
      </div>
      <div className="metadata-row-actions">
        {onEdit && (
          <button type="button" onClick={onEdit}>
            编辑
          </button>
        )}
        <button className="danger-action" type="button" onClick={onDelete}>
          删除
        </button>
      </div>
    </div>
  );
}
