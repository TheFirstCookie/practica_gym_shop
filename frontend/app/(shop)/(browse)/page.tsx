import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Zap } from "lucide-react";
import { getCategories, listProducts } from "@/lib/api/catalog";
import {
  PAGE_SIZE,
  hasActiveFilters,
  parseFilters,
  parsePage,
  type SearchParams
} from "@/lib/filters";
import { SiteHeader } from "@/app/components/site-header";
import { FilterBar } from "@/app/components/filter-bar";
import { ProductGrid } from "@/app/components/product-grid";
import { Pagination } from "@/app/components/pagination";
import { FaqSection } from "@/app/components/faq-section";
import { MarqueeStrip } from "@/app/components/marquee-strip";
import { PerksBand } from "@/app/components/perks-band";
import { FeaturedProducts } from "@/app/components/featured-products";

const FEATURED_COUNT = 6;

export const metadata: Metadata = {
  // Filters and pages (?brand=, ?sort=, ?page=) are variants of the home page.
  alternates: { canonical: "/" }
};

type HomeProps = {
  searchParams: Promise<SearchParams>;
};

export default async function Home({ searchParams }: HomeProps) {
  const params = await searchParams;
  const filters = parseFilters(params);
  const page = parsePage(params);

  // Reuse the default catalog for the hero when it is already in featured order.
  const featureFirst = !hasActiveFilters(filters) && page === 1;
  const [categories, featured, catalog] = await Promise.all([
    getCategories(),
    featureFirst ? null : listProducts({ pageSize: FEATURED_COUNT }),
    listProducts({ brands: filters.brands, sort: filters.sort, page, pageSize: PAGE_SIZE })
  ]);

  const heroCatalog = featured ?? catalog;
  const totalProducts = heroCatalog.meta.pagination.total;
  const brandCount = heroCatalog.meta.facets.brands.filter((brand) => brand.count > 0).length;

  return (
    <main>
      <div className="home-opening">
        <SiteHeader />

        <section className="hero-grid" aria-labelledby="home-title">
          <div className="hero-copy">
            <p className="eyebrow">Training gear for serious daily use</p>
            <h1 id="home-title">
              <span>Build the</span>{" "}
              <span>room</span>{" "}
              <span>before the</span>{" "}
              <span>routine</span>{" "}
              <span>breaks.</span>
            </h1>
            <div className="hero-actions">
              <Link href="#catalog" className="button primary">
                <span>Shop catalog</span>
                <ArrowRight size={18} />
              </Link>
              <Link href="/category/strength" className="button secondary">
                <Zap size={18} />
                <span>Strength picks</span>
              </Link>
            </div>
            <dl className="hero-stats">
              <div>
                <dt>Products</dt>
                <dd>{totalProducts}</dd>
              </div>
              <div>
                <dt>Brands</dt>
                <dd>{brandCount}</dd>
              </div>
              <div>
                <dt>Categories</dt>
                <dd>{categories.length}</dd>
              </div>
            </dl>
          </div>

          <FeaturedProducts products={heroCatalog.data.slice(0, FEATURED_COUNT)} />
        </section>
      </div>

      <MarqueeStrip categories={categories} />

      <section className="category-strip" aria-label="Featured categories">
        {categories.map((category) => (
          <Link
            href={`/category/${category.slug}`}
            className="category-tile"
            key={category.slug}
            style={{ "--accent": category.accent } as React.CSSProperties}
          >
            <span>{category.name}</span>
            <strong>{category.count}</strong>
            <small>items</small>
          </Link>
        ))}
      </section>

      <section className="catalog-section" id="catalog">
        <div className="section-heading">
          <div>
            <p className="eyebrow">First drop</p>
            <h2>Equipment that earns floor space</h2>
          </div>
        </div>

        <FilterBar
          brands={catalog.meta.facets.brands}
          filters={filters}
          resultCount={catalog.meta.pagination.total}
        />
        <ProductGrid products={catalog.data} featureFirst={featureFirst} clearHref="/#catalog" />
        <Pagination
          pagination={catalog.meta.pagination}
          pathname="/"
          searchParams={params}
          hash="#catalog"
        />
      </section>

      <PerksBand />

      <FaqSection />
    </main>
  );
}
