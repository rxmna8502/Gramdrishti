import Link from 'next/link';
import { BrandLockup, PRODUCT_BRAND } from './components/brand';

export default function NotFound() {
  return (
    <main className="civicAccessPage">
      <section className="civicAccessState" aria-labelledby="not-found-title">
        <Link className="notFoundBrand" href="/" aria-label={`${PRODUCT_BRAND.name} home`}>
          <BrandLockup />
        </Link>
        <p className="eyebrow">Page not found</p>
        <h1 id="not-found-title">That page is outside this workspace.</h1>
        <p>Return to the public overview or sign in to open your authorized workspace.</p>
        <div className="actions">
          <Link className="buttonLink" href="/">
            Public overview
          </Link>
          <Link className="buttonLink secondary" href="/signin">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
