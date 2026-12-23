'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FiUpload, FiXCircle } from 'react-icons/fi';
import {
  isValidFeaturedImageUrl,
  resolveFeaturedImageUrlChange,
} from '@/lib/featuredImage';
import Toggle from './Toggle';

interface FeaturedImageUploadProps {
  value: string | null;
  onChange: (url: string | null, file?: File, isExternalUrl?: boolean) => void;
}

export default function FeaturedImageUpload({ value, onChange }: FeaturedImageUploadProps) {
  const [useUpload, setUseUpload] = useState(false);
  const [url, setUrl] = useState(value || '');
  const [file, setFile] = useState<File>();
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

  const previewObjectUrl = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    if (!previewObjectUrl) return;
    return () => {
      URL.revokeObjectURL(previewObjectUrl);
    };
  }, [previewObjectUrl]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    if (selectedFile.size > MAX_FILE_SIZE) {
      setError('File size exceeds 10MB. Please choose a smaller image.');
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    } else {
      setError('');
      setUrl('');
      setFile(selectedFile);
      onChange(null, selectedFile, false);
    }
  };

  const handleUrlChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const nextUrl = e.target.value;
    setUrl(nextUrl);
    setFile(undefined);
    setError('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    const resolved = resolveFeaturedImageUrlChange(nextUrl, value);
    onChange(resolved.url, undefined, resolved.isExternal);
  };

  const handleModeChange = (upload: boolean) => {
    setUseUpload(upload);
    if (!upload && file) {
      setFile(undefined);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
      const resolved = resolveFeaturedImageUrlChange(url, value);
      onChange(resolved.url, undefined, resolved.isExternal);
    }
  };

  const handleRemove = () => {
    setUrl('');
    setFile(undefined);
    setError('');
    if (inputRef.current) {
      inputRef.current.value = '';
    }
    onChange(null, undefined, false);
  };

  const hasValidUrl = isValidFeaturedImageUrl(url);
  const showPreview = ((url && hasValidUrl) || previewObjectUrl) && !error;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <label className="form-label mb-0">
          Featured Image <span className="font-normal text-copy-muted">(optional)</span>
        </label>
      </div>
      <Toggle
        leftChoice="Image URL"
        rightChoice="Upload File"
        checked={useUpload}
        onChange={handleModeChange}
      />
      {!useUpload ? (
        <div>
          <label htmlFor="featured-image-url" className="sr-only">
            Image URL
          </label>
          <input
            type="text"
            id="featured-image-url"
            className="form-input"
            value={url}
            onChange={handleUrlChange}
            placeholder="https://example.com/image.jpg or /images/cover.jpg"
          />
          <p className="admin-hint">
            Optional. Enter an image URL or site-relative path, or leave blank.
          </p>
          {url.trim() && !hasValidUrl && (
            <p className="admin-error mt-1">
              Please enter a valid http(s) URL or site-relative path starting with /
            </p>
          )}
        </div>
      ) : (
        <div>
          <button
            type="button"
            className="admin-btn admin-btn-secondary w-full"
            onClick={() => inputRef?.current?.click()}
          >
            <FiUpload size={16} aria-hidden="true" />
            {file ? file.name : 'Choose File'}
          </button>
          <input
            type="file"
            ref={inputRef}
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleFileChange}
            aria-label="Upload featured image file"
          />
          <p className="admin-hint">Optional. Maximum file size: 10MB</p>
        </div>
      )}

      {error && <p className="admin-error">{error}</p>}

      {showPreview && (
        <div className="relative inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={previewObjectUrl ?? url.trim()}
            alt="Featured image preview"
            className="max-h-48 max-w-full rounded-[var(--radius-control)] border border-rail object-cover"
          />
          <button
            type="button"
            onClick={handleRemove}
            className="absolute -top-2 -right-2 inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-rail bg-platform-raised p-1 shadow-sm"
            aria-label="Remove image"
          >
            <FiXCircle size={18} className="text-cancelled" />
          </button>
        </div>
      )}
    </div>
  );
}
