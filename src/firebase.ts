import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyAGT6s0utyNPw71G1X-n4wO0ZsVQMvlRqE",
  authDomain: "employeeatt-9e49f.firebaseapp.com",
  projectId: "employeeatt-9e49f",
  storageBucket: "employeeatt-9e49f.firebasestorage.app",
  messagingSenderId: "1000905344327",
  appId: "1000905344327"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);