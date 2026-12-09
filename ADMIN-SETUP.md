# BGM staff dashboard

Staff sign in at [thebgm.vercel.app/admin](https://thebgm.vercel.app/admin) after the updated site is deployed. Staff use an email address and password. The owner creates accounts from the dashboard.

## Set up the database and image storage

1. In the BGM Vercel project's **Storage** section, connect a Neon PostgreSQL database. Use a separate database or branch for Preview so test edits stay away from restaurant data.
2. Add the pooled PostgreSQL connection string as `DATABASE_URL` under **Settings → Environment Variables**. Set the matching value separately for Production and Preview. Keep SSL enabled for hosted connections.
3. In the same project, create or connect a **public Vercel Blob** store for restaurant photos. Vercel adds `BLOB_READ_WRITE_TOKEN` for the environments selected when connecting the store. Give Preview its own store or token. The website serves photos publicly by URL. Hidden gallery photos are removed from the site's listings, and anyone who already has the image URL can still use it.
4. Add `BGM_ADMIN_ORIGINS` for each public admin hostname, such as `https://thebgm.vercel.app` for Production. Include the scheme and leave off the trailing slash. Use a comma between origins if you use a separate custom domain. Vercel's standard build and branch URLs are also accepted when it supplies them.
5. Use Node.js 22 or 24. Leave the existing Vercel production deployment in place until the preview checks are complete.

| Setting | Where to put it |
| --- | --- |
| `DATABASE_URL` | The matching Vercel environment and the terminal used for database setup |
| `BLOB_READ_WRITE_TOKEN` | The matching Vercel environment |
| `BGM_ADMIN_ORIGINS` | The matching Vercel environment |
| `BGM_OWNER_EMAIL` | The setup terminal for the owner command |
| `BGM_LEGACY_EXPORT` | The setup terminal if you are importing a legacy export |

Passwords are salted and hashed with scrypt. Sessions are stored in PostgreSQL and expire after eight hours. A staff member who is disabled or whose password is reset loses access with their existing session. Dashboard sign-in and writes use database-backed rate limits. Content changes record the staff member, action, record ID, and time in `bgm_audit`.

## Initialize the database and create the owner

1. Open a terminal in the repository and run `npm ci`. Load the matching database's direct connection string as `DATABASE_URL` in your setup terminal. In Neon, turn off connection pooling when copying this URL for migrations and backups. Keep credentials out of Git and team messages.
2. If there was data in the old Supabase dashboard, export the rows and copy any images hosted there to storage before switching. Follow the legacy export instructions below.
3. Run `npm run db:setup`. It creates the tables and imports the 26 current dishes, six categories, and the repository gallery. Run it again safely during another deployment. The seed keeps the existing database contents and does not overwrite staff edits.
4. Set the owner email in the terminal and start the interactive password prompt.

   ```bash
   BGM_OWNER_EMAIL='owner@example.com' npm run admin:owner
   ```

   Replace the example address with the owner's real email. Enter a unique password of at least 12 characters at the hidden prompt. Keep it in a password manager. If the owner loses it, use `npm run admin:reset-owner` with the correct database connection. That command ends the owner's old sessions.

5. Deploy the feature branch to Preview with the preview credentials. Open `/admin/login`, sign in as the preview owner, and check a stock change and an image upload on the public pages. Remove the test entries. Once approved, repeat initialization against the production database and verify the production environment variables before deploying the merged code.

For local testing, place development credentials in an ignored `.env.local` for Next.js and load them into your terminal before running the database commands. Start the app with `npm run dev`. Vercel Blob needs a valid store token for real uploads.

### Importing legacy Supabase content

The latest GitHub menu commit removed the December Grand Launch offer after it ended. The new dashboard starts from the current menu and does not revive the expired launch. If the old Supabase admin holds other offers, gallery photos, reviews, FAQs, or restaurant settings, include an export on the **first** database setup.

Export `promotions`, `gallery_images`, `testimonials`, `faqs`, and the `default` row from `restaurant_settings` as JSON from the old project's Table Editor or an authorized database connection. Combine them in a JSON file with the keys `promotions`, `gallery`, `testimonials`, `faqs`, and `settings`. Use arrays for the first four keys and one object for `settings`. The field names match the old tables. Keep this file private. Point `BGM_LEGACY_EXPORT` at it before running `npm run db:setup`. Leave empty tables out. Copy images to the new store and update exported image URLs if the old URLs will stop working. Keep the old database and export as a backup until the new deployment has been verified. If a database already has staff edits, prepare the import on a separate Neon branch and review the differences before copying them.

## Staff instructions

- **Add staff** under **Staff Account / Settings**. Use a temporary password of at least 12 characters and share it privately. Staff choose their own password at first sign-in. The same screen lets the owner reset temporary passwords or disable access.
- **Add or edit a dish** under **Menu Management**. Choose a category, enter the rupee price and optional description, and decide whether to feature it on the homepage. Click **Remove** and confirm to archive a dish.
- **Change stock** from the item list. Tap its **Available** or **Out of Stock** button. Customers see a badge for out-of-stock dishes. Checkout checks availability again and tells customers when it removes an unavailable dish from their cart.
- **Manage categories** under **Categories**. The owner can choose the shared photo, replace the name, set the display order, and show or hide the category. Reassign dishes before deleting a category. Smaller display-order values appear first.
- **Create an offer** under **Offers & Promotions**. Add the title, text, and optional poster. Pick where it appears and enter start or expiry times in India Standard Time. **Save Draft** keeps it hidden. **Publish Offer** follows the schedule. **Deactivate** takes it down early. To reuse an expired offer, give it a new expiry time first. Choose a fixed price or percentage per selected dish, or set one bundle price for all selected dishes. A bundle can be ordered only when all its dishes are available. If discounts overlap, checkout uses the lowest eligible price for each dish. Use an announcement when no online price change is intended.
- **Manage gallery photos** under **Gallery Management**. Select multiple files, review their previews and captions, and upload. Use **Edit / Replace** to change a picture or its order. Use **Hide**, **Publish**, or **Delete** to update the public gallery and homepage previews.
- **Replace a dish photo** under **Image Management**, including switching back to its shared category photo. Upload JPG, PNG, or WebP up to 4 MB per file. The server checks image data and makes a smaller web copy.

Saved changes are visible on a page reload. Open customer pages refresh on navigation, when brought to the foreground, and about every 20 seconds while visible. Cart and quick-order checks always read the server before opening WhatsApp. WhatsApp remains the channel where the customer sends the order and the restaurant confirms it.

## Backup and rollback

Use a Neon branch or a PostgreSQL backup before switching the production database. Back up the Blob store separately, including URLs used by the catalog and any archived records. Photo replacements create new URLs. Deleting a gallery entry removes it from the site while leaving the underlying file available for backups and shared references.

In a terminal where `DATABASE_URL` points to the correct database, make an encrypted or access-restricted copy of a PostgreSQL dump.

```bash
pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > bgm-backup.dump
```

Restore to a fresh database or use Neon restore. Confirm the restored site against a preview before switching the live connection. Existing assets must still be reachable by their saved URLs. If the application needs a rollback, redeploy the previous Vercel production release and keep the new database and Blob store so staff changes can be recovered.

Provider setup references
- [Vercel Blob server uploads](https://vercel.com/docs/vercel-blob/server-upload)
- [Connecting to Neon](https://neon.com/docs/get-started/connect-neon)
