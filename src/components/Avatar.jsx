import { useEffect, useState } from 'react';
import { getUserAvatar } from '../lib/firebaseSync';

export function Avatar({ name = '', photoUrl = '', uid = '', className = 'banner-avatar' }) {
  const [fetchedUrl, setFetchedUrl] = useState('');

  useEffect(() => {
    if (photoUrl || !uid) {
      setFetchedUrl('');
      return undefined;
    }
    let active = true;
    getUserAvatar(uid)
      .then((url) => {
        if (active && url) setFetchedUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [photoUrl, uid]);

  const src = photoUrl || fetchedUrl;
  const initial = name ? name.slice(0, 1).toUpperCase() : '?';

  return (
    <span className={className} aria-hidden="true">
      {src ? (
        <img src={src} alt="" className="avatar-img" loading="lazy" />
      ) : (
        initial
      )}
    </span>
  );
}

export function compressAvatarFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const size = 256;
        const side = Math.min(img.width, img.height);
        const sx = Math.floor((img.width - side) / 2);
        const sy = Math.floor((img.height - side) / 2);

        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

        let dataUrl = '';
        for (const q of [0.82, 0.68, 0.52, 0.38]) {
          dataUrl = canvas.toDataURL('image/jpeg', q);
          if (dataUrl.length <= 150000) break;
        }
        if (dataUrl.length > 175000) {
          reject(new Error('Image is too large even after compression.'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read that image.'));
    };
    img.src = url;
  });
}
