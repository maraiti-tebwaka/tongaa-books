# Tongaa Books

The private business app for **Tongaa Graphics** (Banraeaba, South Tarawa). Bookings, quotations, invoices, receipts, income, expenses, tithe and growth, for Maraiti and Baorina on their phones.

Version 2.3.1 · 9 December 2026

---

## 1. How it is built (two places, both on your own Tongaa Graphics Google account)

| Part | Where it lives | What it holds |
|---|---|---|
| **App (code)** | This GitHub repository, account **maraiti-tebwaka**, shown on **GitHub Pages** | The app's files only. No records, no keys, no bank details. |
| **Records (database)** | Your Google Sheet "Tongaa Books – Data" in **your Tongaa Graphics Gmail** | Every client, job, quote, invoice, payment, expense and tithe, plus your business details and bank details. |

Because the records are kept apart from the code, **an upgrade replaces only the code. Your records are never touched.**

Each phone also keeps its own copy, so the app works with no internet. Changes go to the Sheet when there is internet, and the other phone picks them up within about a minute.

### Why the repository is Public, and why that is safe

GitHub Pages on a free account only works from a **Public** repository. That is fine here, because the code holds nothing private:
- Your records, your TIN, email and bank details are typed into the app and saved in your **private** Google Sheet. None of them are in this repository.
- Without signing in with a Google account from your Users tab, the app is empty. Anyone else who opens it gets nothing from your Sheet.

### Safety rules

1. Never put records or bank details in this repository. (The Sheet link and Client ID in config.js are fine: they are useless without signing in with an allowed Google account.) They belong in the app and the Google Sheet only.
2. Turn on two-step login for Google (your Tongaa Graphics Gmail) and GitHub before you start.
3. Use your own GitHub account **maraiti-tebwaka**, never the MOE GitHub account. Never use the MOE Google account, MOE email or MOE Drive for this.
4. Only the emails in the Users tab can sign in. Type No in Active to stop someone.

---

## 2. Setting up (about 30 minutes, on a computer)

### Step A. Make the Google Sheet (your database)

1. On a computer, sign in to Google with **your Tongaa Graphics Gmail**. Check Google Drive has some free space (a full Drive stops Sheets from saving).
2. Go to **sheets.new**. Name the new sheet **Tongaa Books – Data**.
3. Menu **Extensions > Apps Script**. Delete the sample code. Paste all of `apps-script/Code.gs`. Press **Save**. Name the project **Tongaa Books**.
4. At the top, choose the function **setup** and press **Run**.
5. Google asks for permission: **Review permissions > choose your Tongaa Graphics Gmail > Advanced > Go to Tongaa Books (unsafe) > Allow**. ("unsafe" only means Google has not reviewed your own script.)
7. **Deploy > New deployment**. Click the gear and choose **Web app**.
   - Description: `Tongaa Books v1`
   - Execute as: **Me (your Tongaa Graphics Gmail)**
   - Who has access: **Anyone**
8. Press **Deploy** and copy the **Web app URL** (it ends with `/exec`).

Later, the Sheet's **Tongaa Books** menu can sign out every device or back up the Sheet.

### Step B. Put the app on GitHub Pages

1. Sign in to github.com as **maraiti-tebwaka**.
2. **New repository**. Name: `tongaa-books`. Choose **Public**. Create.
3. Click **uploading an existing file**. Unzip `tongaa-books.zip` and drag in **everything inside it** (`index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, `logo.jpg`, `.nojekyll`, `README.md` and the `icons` and `apps-script` folders). Press **Commit changes**.
4. **Settings > Pages**. Source: **Deploy from a branch**. Branch: **main**, folder **/ (root)**. Save.
5. Wait 1 to 2 minutes. Your app link is **https://maraiti-tebwaka.github.io/tongaa-books/**

### Step C. Google sign-in (once)

1. Go to **console.cloud.google.com** signed in with your Tongaa Graphics Gmail. Create a project named **Tongaa Books**.
2. **Google Auth Platform > Get started**: app name **Tongaa Books**, your email, Audience **External**, then Create.
3. **Audience > Test users > Add users**: add the two Google emails that may sign in.
4. **Clients > Create client**: type **Web application**, name **Tongaa Books web**. Under **Authorised JavaScript origins** add `https://maraiti-tebwaka.github.io`. Create, then copy the **Client ID** (ends with `.apps.googleusercontent.com`).
5. In Apps Script: paste the new `Code.gs`, put the Client ID on the `GOOGLE_CLIENT_ID` line, Save, run **setup** and allow it (it now also asks to "connect to an external service": that is how it checks Google sign-ins). Then **Deploy > Manage deployments > pencil > Version: New version > Deploy**.
6. In the Sheet's **Users** tab, one row per person: Google email, name shown in the app, Active (Yes).
7. On GitHub, edit `config.js`: paste the /exec link and the Client ID. Commit.

Every device then just opens the app and presses **Sign in with Google**.

### Step D. Before the first real invoice

1. **More > Business settings**: type your email, phone, TIN and up to 3 **bank accounts** (for example Tongaa Graphics and Baorina's). Choose which shows by default; each quote or invoice can pick one account or all. They are saved in your Google Sheet, not in GitHub. Check the deposit % (still your open decision).
2. To carry on from Zoho, set **Next invoice no.** to your last Zoho number plus one.

---

## 3. What the app does

- **Home**: this month in and out, tithe to give, money owed, bookings open or paused (paused when 5 or more projects are waiting for delivery), jobs coming up and waiting.
- **Jobs**: bookings from enquiry to delivery: Enquiry > Booked > Shot > Editing > Baorina review > Delivered > Closed. Makes the YouTube title "Event | Client | dd.mm.yy" from the birthday date.
- **Sales**: quotations (QT-YYMM###), invoices (TG-YYMM###) and receipts (RC-YYMM###). Price list from the Business Plan, Combo first. Discounts shown as their own line. Government jobs grossed up ÷ 0.95 for the 5% withholding, with no VAT line. Print / Save as PDF, or share a text summary on Messenger.
- **Money**: income, expenses by category, tithe, and a growth report by month and year with a CSV download.
- **Tithe**: 10% of every business payment received is set aside first (rounded up to the next dollar) and shown until you record it as given.
- **More**: clients, price list, settings, backup and restore, PIN lock.

---

## 4. Upgrading without losing anything

1. In the app: **More > Backup and export > Download full backup**. Keep the file.
2. **New app files**: on GitHub, open the repository, **Add file > Upload files**, drag in the new files (same names replace the old ones), **Commit changes**. Wait 1 to 2 minutes. The phones show "A new version is ready", then tap Update. GitHub Pages costs nothing per upload.
3. **New Code.gs** (only when a version says so): in Apps Script select all, paste, Save, then **Deploy > Manage deployments > pencil > Version: New version > Deploy**. Never "New deployment": that changes the link.

Code.gs only **adds** tabs and columns. It never deletes a row or column.

Rules for whoever writes the next version:
- Never rename or remove a saved field. Only add new fields, with a default when missing.
- Raise `APP_VERSION` in `app.js` and `CACHE` in `sw.js` together.
- If a field must change shape, raise `SCHEMA` and add a step in `migrate()`.
- New readable Sheet columns go at the end of a table's list in `Code.gs`. Never rename a column label.

## 5. If something goes wrong

- **Pill says "Sync problem"**: check internet, then tap the pill. Changes stay on the phone until they upload.
- **"Not allowed"**: that Google account is not in the Users tab.
- **A phone is lost**: in the Sheet, Tongaa Books > Sign out every device, and change that Google password.
- **Same number used twice**: both phones made one while offline. Edit one of them.
- **Forgot the PIN**: clear the site's data in the browser, open the app and sign in again. Everything comes back from the Sheet.

## Version history

- **2.2.0** (9 Dec 2026): no payment plan on documents; clients pay in full by bank transfer before the event. "Bank details" heading.

- **2.1.0** (9 Dec 2026): bigger, sharper logo in the app and on every document; up to 3 bank accounts, chosen per quote or invoice.

- **2.0.0** (9 Dec 2026): Google sign-in for the people in the Users tab; no more link and key on each device.
- **1.1.0** (9 Dec 2026): layouts for tablets, laptops and desktops.

- **1.0.0** (29 Nov 2026): first version, hosted on GitHub Pages with the Google Sheet as the database.
