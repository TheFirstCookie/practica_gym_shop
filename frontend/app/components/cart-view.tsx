"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Minus, Plus, RotateCcw, Trash2 } from "lucide-react";
import { abandonCheckoutSession } from "@/lib/api/checkout";
import type { Product } from "@/lib/api/types";
import { itemLabel, resolveLine, type LinePurchase } from "@/lib/cart-lines";
import { MAX_LINE_QUANTITY, lineKey, type CartLine } from "@/lib/cart-store";
import { formatPrice } from "@/lib/format";
import { takePendingCheckout } from "@/lib/pending-checkout";
import { useCart } from "./cart-provider";
import { CheckoutPanel } from "./checkout-panel";
import { ProductImage } from "./product-image";
import { useCartProducts } from "./use-cart-products";

type CartItem = CartLine & {
  /** undefined while loading, null when the product was removed from the shop. */
  product: Product | null | undefined;
  /** Price and stock of what this line buys; null when the saved option isn't sold anymore. */
  purchase: LinePurchase | null;
};

type PurchasableItem = CartItem & { product: Product; purchase: LinePurchase };

type CartViewProps = {
  /** Set when Stripe sends the shopper back without paying. */
  checkoutCancelled?: boolean;
};

export function CartView({ checkoutCancelled = false }: CartViewProps) {
  const { lines, count, ready, setQuantity, remove } = useCart();
  // Two sizes of one product are two lines but one product to fetch.
  const { products, loading, failed, retry } = useCartProducts([...new Set(lines.map((line) => line.slug))]);
  // What checkout changed in the cart (e.g. a product sold out), kept here so it still
  // shows if that change emptied the cart.
  const [adjustment, setAdjustment] = useState<string | null>(null);

  // Back from Stripe without paying: release the stock that checkout was holding.
  useEffect(() => {
    if (!checkoutCancelled) return;
    const sessionId = takePendingCheckout();
    if (sessionId) {
      abandonCheckoutSession(sessionId).then(() => retry()).catch((error: unknown) => {
        // Stripe will release the reservation when the session expires.
        console.warn("Couldn't release the abandoned checkout", error);
      });
    }
  }, [checkoutCancelled, retry]);

  const items: CartItem[] = lines.map((line) => {
    const product = products.get(line.slug);
    return { ...line, product, purchase: product ? resolveLine(product, line) : null };
  });
  const purchasable = items.filter((item): item is PurchasableItem =>
    Boolean(item.product && item.purchase && item.purchase.stock > 0)
  );
  const subtotal = purchasable.reduce((total, item) => total + item.purchase.priceCents * item.quantity, 0);
  const currency = purchasable[0]?.product.currency ?? "usd";

  // Stock may have dropped since the item was added: trim the saved quantity to what's left.
  useEffect(() => {
    for (const line of lines) {
      const product = products.get(line.slug);
      const purchase = product ? resolveLine(product, line) : null;
      if (purchase && purchase.stock > 0 && line.quantity > purchase.stock) {
        setQuantity(line, purchase.stock);
      }
    }
  }, [lines, products, setQuantity]);

  if (!ready) {
    return (
      <section className="cart-layout" aria-busy="true">
        <div>
          <p className="eyebrow">Cart</p>
          <h1>Your cart</h1>
        </div>
      </section>
    );
  }

  if (lines.length === 0) {
    return (
      <section className="empty-page">
        <p className="eyebrow">Cart</p>
        <h1>Your cart is empty</h1>
        {adjustment ? (
          <p role="status">{adjustment}</p>
        ) : (
          <p>Nothing here yet. Find something that earns its floor space.</p>
        )}
        <Link href="/#catalog" className="button primary">
          <span>Shop equipment</span>
          <ArrowRight size={18} />
        </Link>
      </section>
    );
  }

  return (
    <section className="cart-layout">
      <div>
        <p className="eyebrow">
          {count} {count === 1 ? "item" : "items"}
        </p>
        <h1>Your cart</h1>

        {checkoutCancelled && !adjustment && (
          <p className="checkout-note" role="status">
            Payment cancelled. Nothing was charged and your cart is as you left it.
          </p>
        )}
        {adjustment && (
          <p className="checkout-note checkout-note-error" role="alert">
            {adjustment}
          </p>
        )}

        {failed && (
          <div className="inline-alert" role="alert">
            <p>Some prices couldn&apos;t be loaded. The shop may be waking up.</p>
            <button type="button" className="button secondary" onClick={retry}>
              <RotateCcw size={16} />
              <span>Try again</span>
            </button>
          </div>
        )}

        <div className="cart-list" aria-busy={loading}>
          {items.map((item) => (
            <CartRow
              key={lineKey(item)}
              item={item}
              onQuantity={(quantity) => setQuantity(item, quantity)}
              onRemove={() => remove(item)}
            />
          ))}
        </div>
      </div>

      <CheckoutPanel
        lines={purchasable.map((item) => ({
          slug: item.slug,
          variant: item.variant,
          name: itemLabel(item.product.name, item.purchase.variantName),
          quantity: item.quantity
        }))}
        subtotalCents={subtotal}
        currency={currency}
        loading={loading || failed}
        onCartAdjusted={setAdjustment}
      />
    </section>
  );
}

type CartRowProps = {
  item: CartItem;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
};

function CartRow({ item, onQuantity, onRemove }: CartRowProps) {
  const { product, purchase, quantity, slug } = item;

  if (product === undefined) {
    return <article className="cart-item cart-item-loading" aria-label="Loading item" />;
  }

  if (product === null) {
    return (
      <article className="cart-item cart-item-unavailable">
        <span className="cart-item-image">
          <ProductImage src={null} alt="" />
        </span>
        <div>
          <h2>No longer available</h2>
          <span className="cart-unit">This product was removed from the shop.</span>
        </div>
        <div className="quantity-tools">
          <button type="button" aria-label={`Remove unavailable item ${slug}`} onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        </div>
      </article>
    );
  }

  const href = `/product/${product.slug}`;

  // The size or colour saved with this line isn't sold anymore (or the product now comes
  // in options and none was picked): send them back to choose.
  if (!purchase) {
    return (
      <article className="cart-item cart-item-unavailable">
        <Link href={href} className="cart-item-image" tabIndex={-1}>
          <ProductImage src={product.image} alt="" />
        </Link>
        <div>
          <small>{product.brand.name}</small>
          <h2>
            <Link href={href}>{product.name}</Link>
          </h2>
          <span className="cart-unit">
            {!item.variant
              ? "This now comes in several options."
              : product.hasVariants
                ? "The option you picked isn't sold anymore."
                : "This no longer comes in options."}{" "}
            <Link href={href}>Choose again</Link>
          </span>
        </div>
        <div className="quantity-tools">
          <button type="button" aria-label={`Remove ${product.name}`} onClick={onRemove}>
            <Trash2 size={16} />
          </button>
        </div>
      </article>
    );
  }

  const label = itemLabel(product.name, purchase.variantName);
  const soldOut = purchase.stock === 0;
  const price = (cents: number) => formatPrice(cents, product.currency);

  return (
    <article className="cart-item">
      <Link href={href} className="cart-item-image" tabIndex={-1}>
        <ProductImage src={product.image} alt="" />
      </Link>
      <div>
        <small>{product.brand.name}</small>
        <h2>
          <Link href={href}>{product.name}</Link>
        </h2>
        {purchase.variantName && <span className="cart-variant">{purchase.variantName}</span>}
        {soldOut ? (
          <strong className="out-of-stock">Sold out</strong>
        ) : (
          <>
            <strong>{price(purchase.priceCents * quantity)}</strong>
            {quantity > 1 && <span className="cart-unit">{price(purchase.priceCents)} each</span>}
          </>
        )}
      </div>
      <div className="quantity-tools">
        {!soldOut && (
          <>
            <button
              type="button"
              aria-label={`Decrease ${label} quantity`}
              disabled={quantity <= 1}
              onClick={() => onQuantity(quantity - 1)}
            >
              <Minus size={16} />
            </button>
            <span aria-live="polite">{quantity}</span>
            <button
              type="button"
              aria-label={`Increase ${label} quantity`}
              title={quantity >= Math.min(purchase.stock, MAX_LINE_QUANTITY) ? `Only ${purchase.stock} in stock` : undefined}
              disabled={quantity >= Math.min(purchase.stock, MAX_LINE_QUANTITY)}
              onClick={() => onQuantity(quantity + 1)}
            >
              <Plus size={16} />
            </button>
          </>
        )}
        <button type="button" aria-label={`Remove ${label}`} onClick={onRemove}>
          <Trash2 size={16} />
        </button>
      </div>
    </article>
  );
}
