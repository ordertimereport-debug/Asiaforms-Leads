# Asiaforms - Get Your Offer Price

Customer product inquiry web app with WhatsApp-style mobile-first UI and Google Sheets integration.

## Free Deployment on GitHub Pages

1. Push this repository to GitHub (`main` or `master` branch).
2. In your GitHub repository, open **Settings -> Pages**.
3. Under **Build and deployment -> Source**, select **GitHub Actions**.
4. GitHub will automatically build and publish your live site for free using `.github/workflows/deploy.yml`.

## Saving Customer Submissions to Google Sheets

1. Open your Google Sheet -> **Extensions -> Apps Script**.
2. Paste the `Code.gs` script from `/#admin` (or use your existing deployed Web App URL).
3. Click **Deploy -> New deployment -> Web app** with:
   - **Execute as**: `Me`
   - **Who has access**: `Anyone`
4. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`) and save it in `/#admin` (or set `VITE_APPS_SCRIPT_URL` before building).

> **Note for `/#admin` Google Sign-In on GitHub Pages:** To sign into `/#admin` on your `*.github.io` URL, add `your-username.github.io` under **Firebase Console -> Authentication -> Settings -> Authorized domains**. Customer submissions on the main page work immediately without any login.
