# Mist & Memories

Static, responsive HTML/CSS/JavaScript perfume website. Open locally with VS Code Live Server. The production domain is hosted on Vercel.

Pages: index.html (catalog, brand story, FAQ, WhatsApp contact form), individual fragrance pages (product galleries, fragrance profiles and ordering), cart.html (dedicated bag, delivery form, WhatsApp order).

WhatsApp number is configured in js/products.js: 923396600268.

Confirm product descriptions, ingredients, prices and photography with the client before taking orders. Checkout adds Rs. 200 delivery for one bottle and free delivery for two or more bottles, including two of the same fragrance; delivery coverage and payment instructions are confirmed on WhatsApp.

Cart persists in localStorage. Delivery form persists in sessionStorage for this browser tab only. Pressing checkout opens a prefilled WhatsApp message; customer must press Send there. The site cannot confirm payment, delivery or receipt of a WhatsApp message. Contact form similarly opens WhatsApp rather than claiming to send an email. Reviews use a Vercel Function and private Blob storage. New reviews wait for approval before appearing publicly.

## Review storage setup on Vercel

The **Mist & Memories** Vercel project has a private Blob store connected. Set a long, random `REVIEW_ADMIN_KEY` as a sensitive Production environment variable and redeploy after setting it. Never commit or send this key to the public site.

Open `https://www.mistandmemories.com/review-admin.html` and paste the key. Approve or reject pending reviews, or remove a published review. The page keeps the key only in memory; reenter it after a refresh or using Lock. Customer submissions are stored in private `pending-reviews/`; approved reviews are moved to `reviews/`. Previously published reviews in `reviews/` stay public. Losing the key requires replacing the environment variable and redeploying.

The approval page is unlisted and excluded from search, but its address is not the security boundary. The API requires the secret key for every action. This feature does not confirm purchases or prevent repeat submissions.

When storage is not connected, the page disables review submission and clearly says reviews are being set up. Local Live Server cannot run `/api/reviews`; test with Vercel deployment. Never put storage credentials in client-side JavaScript or Git.

For production: confirm policies and products with the client, use approved photography, test on mobile, and consider a privacy notice appropriate to the final business.

## Google Images

Product images are associated with their own product pages in `image-sitemap.xml`. Homepage campaign and editorial images are associated with the homepage. The sitemap is listed in `robots.txt` and can be submitted in Google Search Console.

After adding a new product photo, update that product page's Product JSON-LD `image` list and gallery. Then regenerate the image sitemap from PowerShell with `python scripts/build_image_sitemap.py` and commit the updated XML. Google decides which images to index and when to show them.
