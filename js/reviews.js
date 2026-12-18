document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('reviewForm');
  const list = document.getElementById('reviewList');
  const status = document.getElementById('reviewStatus');
  if (!form || !list) return;
  const button = form.querySelector('button[type="submit"]');
  const showStatus = message => { status.textContent = message; };
  const render = reviews => {
    list.replaceChildren();
    if (!reviews.length) { const p = document.createElement('p'); p.textContent = 'Be the first to share your experience.'; list.append(p); return; }
    for (const item of reviews) {
      const card = document.createElement('article');
      card.className = 'customer-review';
      const stars = document.createElement('span');
      stars.className = 'review-stars';
      stars.setAttribute('aria-label', `${item.rating} out of 5 stars`);
      stars.textContent = '★'.repeat(item.rating) + '☆'.repeat(5 - item.rating);
      const quote = document.createElement('p'); quote.textContent = item.review;
      const author = document.createElement('small'); author.textContent = `${item.name} · ${item.product}`;
      card.append(stars, quote, author);
      list.append(card);
    }
  };
  const load = async () => {
    try {
      const response = await fetch('/api/reviews', { cache: 'no-store' });
      const data = await response.json();
      if (!response.ok || !data.ready) throw new Error(data.error || 'Reviews are unavailable.');
      button.disabled = false;
      render(data.reviews);
      return true;
    } catch {
      button.disabled = true;
      list.replaceChildren();
      showStatus('Reviews are being set up. Please check back soon.');
      return false;
    }
  };
  button.disabled = true;
  await load();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity() || button.disabled) return;
    const data = new FormData(form);
    const payload = { name: data.get('name'), product: data.get('product'), rating: data.get('rating'),
      review: data.get('review'), publish: data.get('publish') === 'yes', website: data.get('website') };
    button.disabled = true;
    showStatus('Sending your review…');
    try {
      const response = await fetch('/api/reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || 'Could not save your review.');
      form.reset();
      showStatus('Thank you. Your review has been sent for approval.');
      if (!await load()) return;
    } catch (error) { showStatus(error.message || 'Could not save your review.'); }
    button.disabled = false;
  });
});
