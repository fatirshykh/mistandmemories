# Mist & Memories

Static, responsive HTML/CSS/JavaScript perfume website. Open locally with VS Code Live Server. The production domain is hosted on Vercel.

Pages: index.html (catalog, brand story, FAQ, WhatsApp contact form), individual fragrance pages (product galleries, fragrance profiles and ordering), cart.html (dedicated bag, delivery form, WhatsApp order).

WhatsApp number is configured in js/products.js: 923396600268.

Confirm product descriptions, ingredients, prices and photography with the client before taking orders. Checkout adds Rs. 200 delivery for one bottle and free delivery for two or more bottles, including two of the same fragrance; delivery coverage and payment instructions are confirmed on WhatsApp.

Cart persists in localStorage. Delivery form persists in sessionStorage for this browser tab only. Pressing checkout opens a prefilled WhatsApp message; customer must press Send there. The site cannot confirm payment, delivery or receipt of a WhatsApp message. Contact form similarly opens WhatsApp rather than claiming to send an email. Reviews use a Vercel Function and private Blob storage; they appear immediately after posting with the reviewer's first name and chosen fragrance.

## Review storage setup on Vercel

1. In the **Mist & Memories** Vercel project, open **Storage** → **Create Storage** → **Blob**. Choose **Private** and connect it to **Production**. Vercel supplies `BLOB_STORE_ID` and OIDC credentials (or `BLOB_READ_WRITE_TOKEN`) to its Function.
2. Redeploy the current production commit after connecting storage. Confirm `https://www.mistandmemories.com/api/reviews` responds with `{"ready":true,"reviews":[]}` and submit a real test review from the site. Delete that test file in the Blob dashboard if you do not want it to remain visible.
3. All customer reviews are published immediately. Inspect the Blob store for spam or abusive content; delete the matching `reviews/*.json` file to remove a review. This feature does not confirm purchases or prevent repeat submissions.

When storage is not connected, the page disables review submission and clearly says reviews are being set up. Local Live Server cannot run `/api/reviews`; test with Vercel deployment. Never put storage credentials in client-side JavaScript or Git.

For production: confirm policies and products with the client, use approved photography, test on mobile, and consider a privacy notice appropriate to the final business.

## Google Images

Product images are associated with their own product pages in `image-sitemap.xml`. Homepage campaign and editorial images are associated with the homepage. The sitemap is listed in `robots.txt` and can be submitted in Google Search Console.

After adding a new product photo, update that product page's Product JSON-LD `image` list and gallery. Then regenerate the image sitemap from PowerShell with `python scripts/build_image_sitemap.py` and commit the updated XML. Google decides which images to index and when to show them.
