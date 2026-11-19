import React from 'react';
import { X, ExternalLink } from 'lucide-react';

export default function ImageModal({ imageUrl, onClose }) {
  if (!imageUrl) return null;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.88)',
        backdropFilter: 'blur(8px)',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        animation: 'fadeIn 0.2s ease',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          position: 'relative',
          maxWidth: '90vw',
          maxHeight: '85vh',
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.8)',
          background: '#0B1120',
          border: '1px solid rgba(255, 255, 255, 0.2)',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: '12px',
            right: '12px',
            display: 'flex',
            gap: '8px',
            zIndex: 10,
          }}
        >
          <a
            href={imageUrl}
            target="_blank"
            rel="noreferrer"
            style={{
              background: 'rgba(0, 0, 0, 0.6)',
              backdropFilter: 'blur(6px)',
              border: 'none',
              borderRadius: '8px',
              padding: '8px',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textDecoration: 'none',
            }}
            title="Buka File Gambar Asli"
          >
            <ExternalLink size={18} />
          </a>

          <button
            onClick={onClose}
            style={{
              background: 'rgba(0, 0, 0, 0.6)',
              backdropFilter: 'blur(6px)',
              border: 'none',
              borderRadius: '8px',
              padding: '8px',
              color: 'white',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={18} />
          </button>
        </div>

        <img
          src={imageUrl}
          alt="Foto Kerusakan Jalan Resolusi Penuh"
          style={{
            maxWidth: '100%',
            maxHeight: '85vh',
            display: 'block',
            objectFit: 'contain',
          }}
        />
      </div>
    </div>
  );
}
