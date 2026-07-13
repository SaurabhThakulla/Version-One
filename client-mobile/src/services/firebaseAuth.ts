import { GoogleAuthProvider, signInWithCredential, signOut } from "firebase/auth";
import { auth } from "../config/firebase";

/** Completes Firebase Authentication with the id token returned by Google Sign-In. */
export async function signInToFirebaseWithGoogle(idToken: string) {
    if (!idToken) throw new Error("Google did not return an ID token.");
    return signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
}

export function signOutOfFirebase() {
    return signOut(auth);
}
