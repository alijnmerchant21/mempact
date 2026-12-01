/**
 * Static-site mode, used for the GitHub Pages build of the landing page.
 * There is no backend there, so sign-in links point to the walkthrough and
 * the waitlist opens an email instead of calling the API.
 */
export const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === "1";
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const WAITLIST_EMAIL = process.env.NEXT_PUBLIC_WAITLIST_EMAIL ?? "";
export const WALKTHROUGH_URL = `${BASE_PATH}/how-it-works/`;
