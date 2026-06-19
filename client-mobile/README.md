# AURAX Mobile

## Google Sign-In Setup

### How the tokens flow

1. Backend (`GOOGLE_CLIENT_ID`) - set to the Web Client ID from Google Cloud Console. The server uses this to verify ID tokens and to call Google userinfo for access tokens.

2. Expo app (`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`) - set to the same Web Client ID as the backend.

3. Android app (`EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`) - set to the Android OAuth Client ID for package `com.aurax.fit`.

4. iOS app (`EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID`) - set to the iOS OAuth Client ID for bundle identifier `com.aurax.fit`.

### Native Android Google Sign-In

`expo-auth-session` requires the native Android client id on Android. To create it:

1. Open Google Cloud Console > APIs & Services > Credentials.
2. Click Create credentials > OAuth client ID > Android.
3. Set package name to `com.aurax.fit`.
4. Get the SHA-1 fingerprint:
   ```sh
   eas credentials -p android
   ```
5. Paste the SHA-1 into the Android OAuth client form and save.
6. Put that Android client id in `EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID`.

### Expo Go

Expo Go still runs on Android/iOS, so the same platform client id variables must be present to avoid the provider render invariant.
