"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ProductSummary } from "@/lib/api/types";
import { formatProductPrice } from "@/lib/format";
import { ProductImage } from "./product-image";
import { TagBadge } from "./tag-badge";

const ROTATION_MS = 6500;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function subscribeToMotionPreference(onChange: () => void) {
  const query = window.matchMedia(REDUCED_MOTION);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function scrollToSlide(track: HTMLDivElement | null, index: number) {
  if (track) track.scrollTo({ left: index * track.clientWidth });
}

export function FeaturedProducts({ products }: { products: ProductSummary[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const reduceMotion = useSyncExternalStore(
    subscribeToMotionPreference,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => true
  );
  const count = products.length;
  const hasSlides = count > 1;
  const active = Math.max(0, Math.min(index, count - 1));
  const autoRotate = hasSlides && !interacted && !hovered && !reduceMotion;

  useEffect(() => {
    if (!autoRotate) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) scrollToSlide(track.current, (active + 1) % count);
    }, ROTATION_MS);
    return () => window.clearInterval(timer);
  }, [active, autoRotate, count]);

  if (count === 0) return null;

  function showSlide(slide: number) {
    setInteracted(true);
    scrollToSlide(track.current, slide);
  }

  return (
    <section
      className="hero-featured"
      aria-label="Featured products"
      aria-roledescription={hasSlides ? "carousel" : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setInteracted(true)}
    >
      <div
        ref={track}
        className="hero-featured-track"
        onPointerDown={() => setInteracted(true)}
        onScroll={({ currentTarget }) => {
          if (currentTarget.clientWidth) {
            setIndex(Math.round(currentTarget.scrollLeft / currentTarget.clientWidth));
          }
        }}
      >
        {products.map((product, slide) => (
          <Link
            key={product.id}
            href={`/product/${product.slug}`}
            className="hero-product"
            aria-hidden={slide !== active || undefined}
            inert={slide !== active}
            prefetch={false}
          >
            <div className="hero-product-photo">
              <ProductImage src={product.image} alt="" priority={slide === 0} />
            </div>
            <div className="hero-product-panel">
              <div className="hero-product-info">
                <strong>{product.name}</strong>
                <small>{formatProductPrice(product)} - {product.stock} in stock</small>
              </div>
              {product.tag && <TagBadge tag={product.tag} />}
            </div>
          </Link>
        ))}
      </div>

      {hasSlides && (
        <div className="hero-featured-controls" role="group" aria-label="Choose a featured product">
          {products.map((product, slide) => (
            <button
              key={product.id}
              type="button"
              aria-label={`Show ${product.name}`}
              aria-current={slide === active ? "true" : undefined}
              onClick={() => showSlide(slide)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
