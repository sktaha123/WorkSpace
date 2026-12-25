// Google refuses to sign people in inside the browsers built into these apps, and most visitors from an
// Instagram ad arrive in one. Email sign-up works there.
export const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|Line\/|TikTok|musical_ly/i.test(navigator.userAgent);
