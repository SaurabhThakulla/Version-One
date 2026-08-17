// Web stub for @react-native-google-signin/google-signin.
// useGoogleAuth.ts require()s this lazily; on web the native sign-in flow is
// unavailable, so signIn rejects with the library's own SIGN_IN_CANCELLED shape.
const statusCodes = {
    SIGN_IN_CANCELLED: "-5",
    IN_PROGRESS: "-1",
    PLAY_SERVICES_NOT_AVAILABLE: "-2",
    SIGN_IN_REQUIRED: "-4",
};

const GoogleSignin = {
    configure() {},
    hasPlayServices() {
        return Promise.resolve(false);
    },
    signIn() {
        return Promise.reject(
            Object.assign(new Error("Google Sign-In is unavailable on web."), {
                code: statusCodes.SIGN_IN_CANCELLED,
            })
        );
    },
    signInSilently() {
        return Promise.reject(
            Object.assign(new Error("Google Sign-In is unavailable on web."), {
                code: statusCodes.SIGN_IN_REQUIRED,
            })
        );
    },
    signOut() {
        return Promise.resolve();
    },
    revokeAccess() {
        return Promise.resolve();
    },
    getCurrentUser() {
        return null;
    },
    getTokens() {
        return Promise.reject(new Error("Google Sign-In is unavailable on web."));
    },
};

module.exports = {
    __esModule: true,
    GoogleSignin,
    GoogleSigninButton: () => null,
    statusCodes,
    isSuccessResponse: () => false,
    isErrorWithCode: (error) => Boolean(error && typeof error.code === "string"),
};
