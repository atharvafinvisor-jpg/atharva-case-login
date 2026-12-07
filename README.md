# Atharva Case Login — Team App (Android APK + Web)

Ek hi app do jagah chalta hai — **Android APK** aur **web browser** (laptop / desktop / kisi bhi phone par link se). Dono mein same login aur same data.

Team ke liye login wala app: har telecaller / TL / admin apni ID-password se login karta hai, saare cases Firebase mein ek jagah sync hote hain, aur Eligibility tool app ke andar hai.

## Kaun kya dekh sakta hai

| Role | Cases | Team screen |
|---|---|---|
| Telecaller / Sub-DSA | Sirf apne cases | Nahi |
| Team leader | Apni team ke cases (jinka TL wo hai) | Team dekh sakta hai |
| Admin | Saare cases, delete bhi | Naye account approve, role / TL badalna, inactive karna, MIS export |

- Naya account banane par wo **Pending** rehta hai; Admin approve kare tabhi app khulta hai.
- `atharvafinvisor@gmail.com` se account banane wala apne aap **Admin** banta hai.
- Case mein customer ka mobile number nahi rakha jaata.

---

## Setup (ek baar, ~20 minute)

### 1. Firebase project
1. https://console.firebase.google.com → **Add project** → naam: `atharva-case-login` → Create.
2. Left menu **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save**.
3. **Build → Firestore Database → Create database** → location `asia-south1 (Mumbai)` → **Production mode** → Create.
4. Firestore → **Rules** tab → is folder ki `firestore.rules` file ka poora text paste karein → **Publish**.
5. **Project settings (⚙️) → Your apps → Web (</>)** → naam `case-login` → Register. Jo `firebaseConfig` dikhe, uski values copy karein.

### 2. Config file
`www/firebase-config.js` kholein aur `PASTE_...` ki jagah Firebase ki values daalein. Admin email badalna ho to yahan **aur** `firestore.rules` dono mein badlein.

### 3. GitHub par daalein (APK apne aap banega)
1. github.com par login (`atharvafinvisor-jpg`) → **New repository** → naam `atharva-case-login` → **Private** → Create.
2. **uploading an existing file** link → is zip ke andar ki saari files/folders drag karein (`.github` folder bhi — laptop par "hidden files" dikhayein) → **Commit changes**.
3. Repo ke **Actions** tab mein "Build APK" chalega (~6–8 minute). Hara tick aane par us run ko kholein → neeche **Artifacts → Atharva-Case-Login-APK** download karein (zip ke andar `.apk`).

> `.github` folder upload na ho paye to: repo mein **Add file → Create new file** → naam `.github/workflows/build-apk.yml` → is zip ki usi file ka text paste → Commit.

### 4. Phone mein install
APK phone par bhejein (WhatsApp / Drive) → kholein → "Unknown apps install" allow karein → Install.
Pehle admin email se **Naya account** banayein, phir team ko APK bhejein; unke account Team screen se approve karein.

### 5. Web version (laptop / browser) — Firebase Hosting
1. Firebase console → **Project settings → Service accounts → Generate new private key** → ek `.json` file download hogi.
2. GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
   - Naam `FIREBASE_SERVICE_ACCOUNT` → value: us `.json` file ka poora text paste.
   - Naam `FIREBASE_PROJECT_ID` → value: aapka project ID (jaise `atharva-case-login`).
3. Repo ke **Actions → Deploy Web App → Run workflow**. 1–2 minute mein web app live:
   **https://PROJECT_ID.web.app** (jaise `https://atharva-case-login.web.app`)
4. Laptop par ye link Chrome/Edge mein kholein → address bar ke **Install** icon se desktop app ki tarah install ho sakta hai. Phone par bhi link khol kar "Add to Home screen".

> Ye `.json` key kisi ko na bhejein — sirf GitHub Secrets mein rakhein.

### Update kaise karein
`www` folder ki koi file GitHub par badlein → Actions naya APK bhi banayega aur web version bhi apne aap update kar dega. Web wale sabko naya version turant milta hai; APK wale naya APK install karein (data Firebase mein safe rehta hai).

---

## Dhyan dein
- App ko internet chahiye (login, sync, PDF reader). Thodi der net jaane par pichhle cases dikhte rahenge aur net aate hi save sync ho jayega.
- Ye **debug APK** hai — team mein baantne ke liye theek hai. Play Store ke liye signed build alag se banana hoga.
- Firebase ka free (Spark) plan chhoti team ke liye kaafi hai.
- Eligibility tool ke customer files phone mein hi save hote hain; case banane par uski summary Firebase case mein chali jaati hai.
