'use client';
import { useState } from 'react';
import { productImages } from '@/lib/product-image';
import '@/styles/gallery.css';

type Props = {
  imagens: string[];
  nome: string;
};

export default function ProductImageGallery({ imagens, nome }: Props) {
  const [selectedImage, setSelectedImage] = useState(0);
  const fotos = productImages(imagens);

  return (
    <div className="gallery-wrapper">
      <div className="thumbnails-vertical">
        {fotos.map((img, index) => (
          <button
            key={index}
            type="button"
            className="thumbnail-button"
            onClick={() => setSelectedImage(index)}
            aria-label={`Ver foto ${index + 1} de ${nome}`}
            aria-pressed={selectedImage === index}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={img} alt="" className={`thumbnail ${selectedImage === index ? 'active' : ''}`} />
          </button>
        ))}
      </div>

      <div className="main-image-container">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={fotos[selectedImage]}
          alt={nome}
          className="main-image"
        />
      </div>
    </div>
  );
}
