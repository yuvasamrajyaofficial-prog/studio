# Privacy Policy — MALOLA

**Effective Date:** December 3, 2026  
**Owner / Data Controller:** Prashant B Hiremath (`ph293815@gmail.com`)

MALOLA respects your privacy and is committed to protecting your personal and spiritual profile data across our Web application, Cloudflare edge APIs, and Android mobile application.

---

## 1. Information We Collect

1. **Authentication Data (Firebase Authentication):**
   - Email address, display name, profile photo URL, and Firebase UID when you sign in with Email/Password or Google Sign-In.
2. **Optional Personalization & Soul ID Data:**
   - Date, time, and place of birth (only if you choose to generate a Vedic Soul ID or Astrology profile).
   - Cultural background, preferred languages, spiritual interests, and quiz responses (Guna/Dosha preferences).
3. **User-Generated Content & Activity:**
   - Community posts, comments, likes, moderation reports, reading progress, Karma points, and AI Guide conversation history.
4. **AI Settings (Optional):**
   - Any user-supplied AI provider keys are encrypted client-side with AES-GCM before storage in Cloudflare D1.

---

## 2. How We Store & Process Data

- **Authentication:** Managed by Google Firebase Authentication (`studio-2676120085-8f624`).
- **Application Data & Caching:** Stored in **Cloudflare D1** and **Cloudflare KV** via our edge Worker (`malola-api`), with Firebase Auth RS256 ID token verification on every authenticated request.
- **Media Assets:** Served via Cloudflare / Firebase Storage.

We do **not** sell your personal data or birth details to third parties.

---

## 3. Your Rights & Account Deletion

You can update your profile, preferences, or Soul ID settings at any time inside the app (`/settings` and `/profile`).

To request full deletion of your account and all associated data from Firebase Auth and Cloudflare D1, email **ph293815@gmail.com** from your registered email address with the subject **"MALOLA Account Deletion Request"**. Requests are processed within 7 business days.

---

## 4. Children's Privacy

MALOLA is not directed to children under 13 (or the applicable digital age of consent in your jurisdiction). We do not knowingly collect personal information from children under 13.

---

## 5. Contact

For privacy questions, DMCA notices, or data requests:  
**Email:** ph293815@gmail.com  
**Repository:** https://github.com/yuvasamrajyaofficial-prog/studio
