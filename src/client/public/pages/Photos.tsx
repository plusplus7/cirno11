import { useLayoutEffect, useRef } from 'react';
import type { PhotoEntry } from '../../../shared/types';
import { focusedPhotoUrl } from '../../photoImage';
import { photoHref } from '../../publicRouting';
import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { PhotoImage } from '../components/PhotoImage';
import { formatDate, photoCaptureDay } from '../formatDate';
import { SiteLink, type Navigate } from '../navigation';
import { data } from '../siteData';
import '../../styles/photos.css';

export function Photos({
  selectedId,
  navigate,
}: {
  selectedId: string | null;
  navigate: Navigate;
}) {
  const photos = data.photos.filter((photo) => photo.published);
  const selected = selectedId ? photos.find((photo) => photo.id === selectedId) : undefined;
  const grouped = new Map<string, PhotoEntry[]>();
  for (const photo of photos) {
    const day = photoCaptureDay(photo.date);
    const siblings = grouped.get(day);
    if (siblings) siblings.push(photo);
    else grouped.set(day, [photo]);
  }
  const groups = [...grouped].sort(([a], [b]) => b.localeCompare(a));
  const dialog = useRef<HTMLDialogElement>(null);
  const previous = useRef<{ id: string; listScroll?: number }>(undefined);

  useLayoutEffect(() => {
    const node = dialog.current;
    if (selected && node) {
      previous.current = { id: selected.id, listScroll: history.state?.photoListScroll };
      node.showModal();
      return () => node.close();
    }
    if (!previous.current) return;
    const { id, listScroll } = previous.current;
    previous.current = undefined;
    const link = document.getElementById(`photo-${id}`);
    link?.focus({ preventScroll: true });
    if (typeof listScroll === 'number') window.scrollTo({ top: listScroll, behavior: 'instant' });
    else link?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [selected]);

  function close() {
    if (typeof history.state?.photoListScroll === 'number') history.back();
    else navigate('/photos', { replace: true });
  }

  return (
    <section className="page page-photos">
      <PageHeader
        eyebrow="Photography"
        title="摄影"
        description="按拍摄日期整理照片，保留地点和当时的片段。"
      />
      {groups.length > 0 ? (
        groups.map(([date, entries]) => {
          const commonLocation = entries.every((photo) => photo.location === entries[0].location)
            ? entries[0].location
            : '';
          return (
            <section className="photo-group" key={date}>
              <header className="photo-group-heading">
                <h2>
                  <time dateTime={date}>{formatDate(date)}</time>
                </h2>
                {commonLocation && <span>{commonLocation}</span>}
              </header>
              <div className="photo-grid">
                {entries.map((photo) => (
                  <figure className="photo-card" key={photo.id}>
                    <SiteLink
                      id={`photo-${photo.id}`}
                      className="photo-card-button"
                      href={photoHref(photo.id)}
                      navigate={(href) =>
                        navigate(href, { state: { photoListScroll: window.scrollY } })
                      }
                    >
                      <PhotoImage photo={photo} alt="" />
                      <span className="photo-card-caption">
                        <strong>{photo.title}</strong>
                        {!commonLocation && photo.location && <span>{photo.location}</span>}
                      </span>
                    </SiteLink>
                  </figure>
                ))}
              </div>
            </section>
          );
        })
      ) : (
        <EmptyState title="摄影栏目已就绪" body="上传并发布照片后，这里会按日期展示照片和地点。" />
      )}
      {selected && (
        <dialog
          ref={dialog}
          className="photo-modal"
          aria-labelledby="photo-modal-title"
          onCancel={(event) => {
            event.preventDefault();
            close();
          }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <div className="photo-modal-body">
            <button
              className="photo-modal-close"
              type="button"
              onClick={close}
              onKeyDown={(event) => {
                if (event.key === 'Tab') event.preventDefault();
              }}
            >
              关闭照片
            </button>
            <img
              src={focusedPhotoUrl(selected)}
              alt={selected.title}
              referrerPolicy="no-referrer"
            />
            <div className="photo-modal-caption">
              <strong id="photo-modal-title">{selected.title}</strong>
              {selected.exif && <span className="photo-modal-exif">{selected.exif}</span>}
              <span>
                {[selected.location, formatDate(photoCaptureDay(selected.date))]
                  .filter(Boolean)
                  .join(' / ')}
              </span>
            </div>
          </div>
        </dialog>
      )}
    </section>
  );
}
