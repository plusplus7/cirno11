import { useState, useEffect } from 'react';

import type { PhotoEntry } from '../../../shared/types';

import { data } from '../siteData';

import { PageHeader } from '../components/PageHeader';

import { formatDate } from '../formatDate';

import { PhotoImage } from '../components/PhotoImage';

import { EmptyState } from '../components/EmptyState';

import { focusedPhotoUrl } from '../../photoImage';

export function Photos() {
  const [selectedPhoto, setSelectedPhoto] = useState<PhotoEntry | undefined>();
  const grouped = data.photos.reduce<Record<string, PhotoEntry[]>>((groups, photo) => {
    groups[photo.date] = [...(groups[photo.date] ?? []), photo];
    return groups;
  }, {});
  const groups = Object.entries(grouped).sort(([a], [b]) => b.localeCompare(a));

  useEffect(() => {
    if (!selectedPhoto) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedPhoto(undefined);
      }
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [selectedPhoto]);

  return (
    <section className="page">
      <PageHeader
        eyebrow="Photography"
        title="摄影"
        description="按拍摄日期整理照片，保留地点和当时的片段。"
      />
      {groups.length > 0 ? (
        groups.map(([date, photos]) => (
          <section className="photo-group" key={date}>
            <div className="date-marker">
              <span>{formatDate(date)}</span>
              <small>
                {photos.length} photo{photos.length === 1 ? '' : 's'}
              </small>
            </div>
            <div className="photo-grid">
              {photos.map((photo) => (
                <figure className="photo-card" key={photo.id}>
                  <button
                    className="photo-card-button"
                    type="button"
                    onClick={() => setSelectedPhoto(photo)}
                    aria-label={`Open ${photo.title}`}
                  >
                    <PhotoImage photo={photo} alt={photo.title} />
                    <span className="photo-card-caption">
                      <strong>{photo.title}</strong>
                      <span>{photo.location || 'Unknown location'}</span>
                    </span>
                  </button>
                </figure>
              ))}
            </div>
          </section>
        ))
      ) : (
        <EmptyState title="摄影栏目已就绪" body="上传并发布照片后，这里会按日期展示照片和地点。" />
      )}
      {selectedPhoto && (
        <div
          className="photo-modal"
          role="dialog"
          aria-modal="true"
          aria-label={selectedPhoto.title}
          onClick={() => setSelectedPhoto(undefined)}
        >
          <div className="photo-modal-body" onClick={(event) => event.stopPropagation()}>
            <button
              className="photo-modal-close"
              type="button"
              onClick={() => setSelectedPhoto(undefined)}
              aria-label="Close photo"
            >
              Close
            </button>
            <img
              src={focusedPhotoUrl(selectedPhoto)}
              alt={selectedPhoto.title}
              referrerPolicy="no-referrer"
            />
            <div className="photo-modal-caption">
              <strong>{selectedPhoto.title}</strong>
              {selectedPhoto.exif && <span className="photo-modal-exif">{selectedPhoto.exif}</span>}
              <span>
                {selectedPhoto.location || 'Unknown location'} / {formatDate(selectedPhoto.date)}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
