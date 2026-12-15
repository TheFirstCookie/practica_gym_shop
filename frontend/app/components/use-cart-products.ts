"use client";

import { useCallback, useEffect, useState } from "react";
import { getProduct } from "@/lib/api/catalog";
import type { Product } from "@/lib/api/types";

/** Missing entries are still loading. null means unavailable, undefined means the fetch failed. */
type ProductsBySlug = ReadonlyMap<string, Product | null | undefined>;

export type CartProducts = {
  products: ProductsBySlug;
  loading: boolean;
  failed: boolean;
  retry: () => void;
};

/**
 * Fetches current details (price, stock, photo, variants) for every product in the cart.
 * Only slugs not fetched yet are requested, so changing a quantity doesn't refetch anything.
 * Pass each slug once, even when several variants of it are in the cart.
 */
export function useCartProducts(slugs: string[]): CartProducts {
  const [products, setProducts] = useState<ProductsBySlug>(() => new Map());
  const [attempt, setAttempt] = useState(0);

  const missing = slugs.filter((slug) => !products.has(slug));
  const missingKey = missing.join(",");

  useEffect(() => {
    if (!missingKey) {
      return;
    }

    const controller = new AbortController();
    const toFetch = missingKey.split(",");

    Promise.allSettled(toFetch.map((slug) => getProduct(slug, controller.signal))).then((results) => {
      if (controller.signal.aborted) return;

      setProducts((current) => {
        const loaded = new Map(current);
        results.forEach((result, index) => {
          loaded.set(toFetch[index], result.status === "fulfilled" ? result.value : undefined);
        });
        return loaded;
      });
    });

    return () => controller.abort();
  }, [missingKey, attempt]);

  const failed = slugs.some((slug) => products.has(slug) && products.get(slug) === undefined);
  const retry = useCallback(() => {
    setProducts(new Map());
    setAttempt((value) => value + 1);
  }, []);

  return {
    products,
    loading: missing.length > 0,
    failed,
    retry
  };
}
