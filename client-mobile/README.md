# AURAX Mobile

## Google Sign-In Setup

### How the tokens flow

1. **Backend (`GOOGLE_CLIENT_ID`)** — set to the **Web Client ID** from Google Cloud Console. The server uses this to verify ID tokens via `google-auth-library`, and to call the userinfo endpoint for access tokens.

2. **Expo app (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`)** — set to the **same Web Client ID**. Pass this to `expo-auth-session` or `@react-native-google-signin/google-signin` so Google knows which app is requesting auth.

### Expo Go (no native build required)

Use `expo-auth-session`. It returns an OAuth **access token** which the server accepts at `POST /auth/google` via the `accessToken` field.

### Native Android Google Sign-In (EAS build required)

For native sign-in (`@react-native-google-signin/google-signin`), Google requires an **Android OAuth client** registered in Google Cloud Console:

1. Open [Google Cloud Console → Credentials](https://console.cloud.google.com/apis/credentials).
2. Click **Create credentials → OAuth client ID → Android**.
3. Set package name to `com.aurax.fit`.
4. Get the SHA-1 fingerprint — run the command below and copy the value from the output:
   ```
   eas credentials -p android
   ```
   > This command only reads credentials — it does **not** start a build.
5. Paste the SHA-1 into the Android OAuth client form and save.
6. You do **not** need a separate Android client ID in your app code. The Web Client ID is sufficient for the server-side verification.

> **Note:** Native Google Sign-In (`@react-native-google-signin/google-signin`) does not work in Expo Go. You need an EAS development build or production build. Expo Go users must use `expo-auth-session` instead.
