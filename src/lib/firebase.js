import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  projectId: 'same-moon-2044f',
  appId: '1:1023778220347:web:0a81571b9eb94c3aca6f1e',
  storageBucket: 'same-moon-2044f.firebasestorage.app',
  apiKey: 'AIzaSyCTOosgp3mCAky_ooe8x1s3gKeAFX-wpW8',
  authDomain: 'same-moon-2044f.firebaseapp.com',
  messagingSenderId: '1023778220347',
  measurementId: 'G-6PHKCKHCFW',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp);
