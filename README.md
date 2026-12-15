# PinaXOM

PinaXOM is a photo-sharing app with profile-picture uploads, image and video posts, editable post and reel captions, 24-hour stories with editing, deletion, follower-specific visibility, comments, likes, saved posts, sharing, reporting, and a personalized feed that boosts recent posts matching interests inferred from likes, saves, and comments. Direct messages support real-time text, image and voice messages, message deletion, reporting, and account blocking. The web app can be installed from supported browsers.

## Requirements

- Node.js 20.19+ or 22.12+
- MongoDB running locally, or a MongoDB connection URI

Cloudinary credentials are required for profile pictures, posts, and story uploads in every environment. Uploaded media is stored in the `chalchitra` Cloudinary folder; local disk uploads are not used.

## Run Locally

1. Install backend dependencies with `cd backend && npm install`.
2. Copy `backend/.env.example` to `backend/.env`, set the Cloudinary credentials from your Cloudinary dashboard, and set `MONGO_URI`. The default is `mongodb://127.0.0.1:27017/chalchitra`.
3. Start the API with `npm run dev` from `backend/`.
4. In another terminal, install frontend dependencies with `cd UI && npm install`.
5. Optionally copy `UI/.env.example` to `UI/.env` and set `VITE_API_URL` if the API is not at `http://localhost:5000/api`.
6. To enable GIF search, create an API key in the [GIPHY developer dashboard](https://developers.giphy.com/), then set `VITE_GIPHY_API_KEY` in `UI/.env` and restart Vite. This key is used by the browser and is public in the built app; do not use a private backend secret here.
7. Start the web app with `npm run dev` from `UI/` and open the URL Vite prints.

### Admin access and moderation

Set `SUPER_ADMIN_EMAIL` in `backend/.env` to the account that should have super-admin access. Optionally set `ADMIN_EMAILS` to a comma-separated allowlist of additional admins. Admin roles are not displayed on public profiles. Restart the backend and sign in again after changing the settings. Admins can view user totals, review and resolve reports, manage account access, review product-promotion inquiries, and update the Terms of Service. Publishing changed terms requires every account to accept the new version before using protected features.

Signed-in users can submit product-promotion inquiries from their profile menu or Settings. Requests appear in the admin dashboard for manual follow-up; submitting a request does not publish an ad or product in feeds.

### Follows

Following creators is free. Public profiles can be followed immediately; private profiles require the creator to accept a follow request from Notifications. Stories expire after 24 hours. Story backgrounds can use one of the app's original synthesized music loops; viewers tap the music control to play it. Video posts and Pills are limited to one minute, and longer uploads are trimmed to the selected one-minute segment.

New registrations must accept the current Terms of Service. The included terms are a project starter and should receive qualified legal review before public launch.

### Use on another device on your Wi-Fi

Open `http://<computer-LAN-IP>:5173` on the other device while both devices are on the same network. Keep the backend and Vite running, and allow ports `5000` and `5173` through the computer's firewall. Development API and Socket.IO requests use the same hostname as the web app. If `UI/.env` sets `VITE_API_URL`, set it to `http://<computer-LAN-IP>:5000/api` for LAN testing.

For production, configure a strong `JWT_SECRET`, `MONGO_URI`, and the Cloudinary credentials in `backend/.env`. Set `VITE_API_URL` to the deployed API's `/api` URL before building the frontend.

### Search engine visibility

The public landing page is available at `/`; authenticated app areas are excluded from crawling. The home page provides the PinaXOM site name, description, canonical URL, app icon, and structured data for search engines. After deploying to `https://pinaxom.vercel.app`, add that URL as a property in Google Search Console, complete Google's ownership verification, submit `https://pinaxom.vercel.app/sitemap.xml`, and request indexing for the home page. Google chooses when to show the site and may rewrite titles, descriptions, or sitelinks; these cannot be guaranteed by metadata.
"# mandalam"
