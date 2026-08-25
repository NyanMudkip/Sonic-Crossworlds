// 1. Go to https://console.firebase.google.com and create a free project.
// 2. Inside the project, click "Add app" > Web (</>), give it any nickname.
// 3. Firebase will show you a config object — copy its values into the one below.
// 4. In the Firebase console, go to Build > Firestore Database > Create database
//    (choose "test mode" to start, or use the rules in README.md).
// 5. Save this file, commit, and push. That's it — no other code changes needed.

// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAbzW9wSaOuFrxgBAZL9go4VXDIMhalFJE",
  authDomain: "sonic-crossworlds.firebaseapp.com",
  projectId: "sonic-crossworlds",
  storageBucket: "sonic-crossworlds.firebasestorage.app",
  messagingSenderId: "105673293738",
  appId: "1:105673293738:web:ca029d4fa4837a103ab5d3",
  measurementId: "G-47ZFPJJZTZ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
