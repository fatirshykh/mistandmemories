document.addEventListener('DOMContentLoaded', () => {
  const login = document.getElementById('adminLogin');
  const input = document.getElementById('adminKey');
  const dashboard = document.getElementById('adminDashboard');
  const status = document.getElementById('adminStatus');
  let key = '';
  const say = text => { status.textContent = text; };
  const auth = () => ({ Authorization: `Bearer ${key}` });

  async function request(method, body) {
    const response = await fetch('/api/review-moderation', {
      method, cache: 'no-store',
      headers: { ...auth(), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Request failed.');
    return data;
  }

  function card(item, state) {
    const article = document.createElement('article');
    article.className = 'card';
    const title = document.createElement('h3');
    title.textContent = `${item.name} · ${item.product}`;
    const stars = document.createElement('div');
    stars.className = 'stars';
    stars.textContent = '★'.repeat(item.rating) + '☆'.repeat(5 - item.rating);
    stars.setAttribute('aria-label', `${item.rating} out of 5 stars`);
    const date = document.createElement('p');
    date.className = 'meta';
    date.textContent = new Date(item.createdAt).toLocaleString();
    const quote = document.createElement('p');
    quote.textContent = item.review;
    const actions = document.createElement('div');
    actions.className = 'actions';
    const buttons = state === 'pending' ? [['Approve', 'approve'], ['Reject', 'reject']] : [['Remove', 'remove']];
    for (const [label, action] of buttons) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', async () => {
        if (action !== 'approve' && !window.confirm(`${label} this review?`)) return;
        for (const control of actions.querySelectorAll('button')) control.disabled = true;
        say(`${label} in progress…`);
        try {
          await request('POST', { action, pathname: item.pathname });
          say(`Review ${action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'removed'}.`);
          await load(false);
        } catch (error) {
          say(error.message);
          for (const control of actions.querySelectorAll('button')) control.disabled = false;
        }
      });
      actions.append(button);
    }
    article.append(title, stars, date, quote, actions);
    return article;
  }

  function render(items, id, count, state) {
    const target = document.getElementById(id);
    target.replaceChildren();
    document.getElementById(count).textContent = `(${items.length})`;
    if (!items.length) {
      const empty = document.createElement('p');
      empty.textContent = state === 'pending' ? 'No reviews waiting.' : 'No published reviews yet.';
      target.append(empty);
    } else for (const item of items) target.append(card(item, state));
  }

  async function load(announce = true) {
    if (announce) say('Loading reviews…');
    const data = await request('GET');
    render(data.pending, 'pendingReviews', 'pendingCount', 'pending');
    render(data.published, 'publishedReviews', 'publishedCount', 'published');
    dashboard.hidden = false;
    login.hidden = true;
    if (announce) say('Reviews loaded.');
  }

  login.addEventListener('submit', async event => {
    event.preventDefault();
    key = input.value.trim();
    input.value = '';
    try { await load(); }
    catch (error) { key = ''; say(error.message); }
  });
  document.getElementById('adminRefresh').addEventListener('click', async () => {
    try { await load(); } catch (error) { say(error.message); }
  });
  document.getElementById('adminLock').addEventListener('click', () => {
    key = '';
    dashboard.hidden = true;
    login.hidden = false;
    document.getElementById('pendingReviews').replaceChildren();
    document.getElementById('publishedReviews').replaceChildren();
    say('Locked.');
  });
});
