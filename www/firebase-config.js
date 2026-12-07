// STEP: Firebase console → Project settings → Your apps → Web app → "SDK setup and configuration" → Config.
// Neeche ke "PASTE_..." values wahan se copy karke yahan daalein.
export const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_PROJECT_ID.firebaseapp.com",
  projectId: "PASTE_PROJECT_ID",
  storageBucket: "PASTE_PROJECT_ID.appspot.com",
  messagingSenderId: "PASTE_SENDER_ID",
  appId: "PASTE_APP_ID"
};

// Is email se register karne wala apne aap Admin banega (firestore.rules mein bhi yahi email hai).
export const ADMIN_EMAILS = ["atharvafinvisor@gmail.com"];

// Team leaders (case ko TL se jodne ke liye). Admin app ke Team screen se bhi TL bana sakta hai.
export const TEAM_LEADERS = ["Ajay Shukla", "Ankita Jain", "Deepanjali Mishra", "Shubham Tiwari", "Deepnarayan Tiwari"];
